import { describe, expect, it } from 'vitest';
import {
  checkDeviceOffline,
  computeEnergyKwhDelta,
  computePowerW,
  computePqi,
  createDeviceDetectionState,
  evaluateSampleViolations,
  getMostSevereStatus,
  processTelemetryDetection,
} from './detection';
import { DEFAULT_LIMITS } from '../utils/seed';
import type { ActiveAlert, DeviceProfile, RawTelemetrySample } from '../../types/power';

const testDevice: DeviceProfile = {
  id: 'ESP32-TEST',
  name: 'Test Panel',
  location: 'Lab',
  sensorModel: 'PZEM-004T',
  phaseLabel: '1-Phase 230V',
  ratedCurrentA: 20,
  nominalVoltageV: 230,
  nominalPowerW: 2500,
  dataSource: 'simulator',
  mqttTopic: 'powerwatch/ESP32-TEST/telemetry',
  enabled: true,
  createdAt: 0,
};

function makeSample(overrides: Partial<RawTelemetrySample> = {}): RawTelemetrySample {
  return {
    deviceId: testDevice.id,
    timestamp: 1_000_000,
    voltageV: 230,
    currentA: 10,
    powerFactor: 0.98,
    frequencyHz: 50.0,
    simulated: true,
    sourceLabel: 'Unit Test',
    ...overrides,
  };
}

describe('Power calculations', () => {
  it('computes real power as V x I x PF', () => {
    expect(computePowerW(230, 10, 0.98)).toBe(2254);
    expect(computePowerW(240, 15.5, 0.9)).toBe(3348);
    expect(computePowerW(0, 10, 0.95)).toBe(0);
  });

  it('computes kWh delta from watts and elapsed time', () => {
    // 1000 W for 1 hour = 1 kWh
    expect(computeEnergyKwhDelta(1000, 3_600_000)).toBeCloseTo(1, 5);
    // 3600 W for 1 second = 0.001 kWh
    expect(computeEnergyKwhDelta(3600, 1000)).toBeCloseTo(0.001, 6);
  });
});

describe('Threshold detection rules', () => {
  it('passes normal readings with zero violations', () => {
    const v = evaluateSampleViolations(makeSample(), testDevice, DEFAULT_LIMITS, 2250);
    expect(v).toHaveLength(0);
  });

  it('detects overvoltage warning (>244 V) and critical (>253 V)', () => {
    const warn = evaluateSampleViolations(makeSample({ voltageV: 246 }), testDevice, DEFAULT_LIMITS, null);
    expect(warn.some((x) => x.type === 'overvoltage_warning' && x.severity === 'warning')).toBe(true);

    const crit = evaluateSampleViolations(makeSample({ voltageV: 258 }), testDevice, DEFAULT_LIMITS, null);
    expect(crit.some((x) => x.type === 'overvoltage_critical' && x.severity === 'critical')).toBe(true);
  });

  it('detects undervoltage warning (<216 V) and critical (<207 V)', () => {
    const warn = evaluateSampleViolations(makeSample({ voltageV: 212 }), testDevice, DEFAULT_LIMITS, null);
    expect(warn.some((x) => x.type === 'undervoltage_warning' && x.severity === 'warning')).toBe(true);

    const crit = evaluateSampleViolations(makeSample({ voltageV: 201 }), testDevice, DEFAULT_LIMITS, null);
    expect(crit.some((x) => x.type === 'undervoltage_critical' && x.severity === 'critical')).toBe(true);
  });

  it('detects frequency warning (outside 49.9-50.05) and critical (outside 49.5-50.5)', () => {
    const warnLow = evaluateSampleViolations(makeSample({ frequencyHz: 49.82 }), testDevice, DEFAULT_LIMITS, null);
    expect(warnLow.some((x) => x.type === 'frequency_low_warning')).toBe(true);

    const warnHigh = evaluateSampleViolations(makeSample({ frequencyHz: 50.12 }), testDevice, DEFAULT_LIMITS, null);
    expect(warnHigh.some((x) => x.type === 'frequency_high_warning')).toBe(true);

    const critLow = evaluateSampleViolations(makeSample({ frequencyHz: 49.35 }), testDevice, DEFAULT_LIMITS, null);
    expect(critLow.some((x) => x.type === 'frequency_low_critical' && x.severity === 'critical')).toBe(true);

    const critHigh = evaluateSampleViolations(makeSample({ frequencyHz: 50.65 }), testDevice, DEFAULT_LIMITS, null);
    expect(critHigh.some((x) => x.type === 'frequency_high_critical' && x.severity === 'critical')).toBe(true);
  });

  it('detects current warning (>80% rated) and critical (>100% rated)', () => {
    const warn = evaluateSampleViolations(makeSample({ currentA: 17.5 }), testDevice, DEFAULT_LIMITS, null);
    expect(warn.some((x) => x.type === 'current_warning' && x.severity === 'warning')).toBe(true);

    const crit = evaluateSampleViolations(makeSample({ currentA: 22.4 }), testDevice, DEFAULT_LIMITS, null);
    expect(crit.some((x) => x.type === 'current_critical' && x.severity === 'critical')).toBe(true);
  });

  it('detects outage when voltage is near 0 V', () => {
    const outage = evaluateSampleViolations(makeSample({ voltageV: 0.5, currentA: 0 }), testDevice, DEFAULT_LIMITS, 2000);
    expect(outage).toHaveLength(1);
    expect(outage[0].type).toBe('outage');
    expect(outage[0].severity).toBe('critical');
  });

  it('detects abnormal consumption (>=30% above recent average)', () => {
    // Baseline 2000 W, current reading 230 * 12 * 0.98 = 2704.8 W (+35.2%)
    const res = evaluateSampleViolations(makeSample({ currentA: 12 }), testDevice, DEFAULT_LIMITS, 2000);
    expect(res.some((x) => x.type === 'abnormal_consumption' && x.severity === 'warning')).toBe(true);
  });
});

describe('Smart alerts: debounce, deduplication, duration & recovery', () => {
  it('ignores one-off noisy readings when debounceSamples = 2', () => {
    let state = createDeviceDetectionState();
    let alerts: ActiveAlert[] = [];

    // Single spike
    const step1 = processTelemetryDetection(
      makeSample({ timestamp: 1000, voltageV: 256 }),
      testDevice,
      DEFAULT_LIMITS,
      state,
      alerts
    );
    expect(step1.newlyTriggeredAlerts).toHaveLength(0);
    expect(step1.nextActiveAlerts).toHaveLength(0);

    // Next sample is normal -> spike ignored
    const step2 = processTelemetryDetection(
      makeSample({ timestamp: 2000, voltageV: 230 }),
      testDevice,
      DEFAULT_LIMITS,
      step1.nextState,
      step1.nextActiveAlerts
    );
    expect(step2.newlyTriggeredAlerts).toHaveLength(0);
    expect(step2.newEvents.some((e) => e.category === 'filtered_noise')).toBe(true);
  });

  it('confirms persistent alert, deduplicates repeats, tracks duration and resolves on recovery', () => {
    let state = createDeviceDetectionState();
    let alerts: ActiveAlert[] = [];

    // Sample 1 (pending 1/2)
    let res = processTelemetryDetection(
      makeSample({ timestamp: 1000, voltageV: 255 }),
      testDevice,
      DEFAULT_LIMITS,
      state,
      alerts
    );
    state = res.nextState;
    alerts = res.nextActiveAlerts;
    expect(res.newlyTriggeredAlerts).toHaveLength(0);

    // Sample 2 (confirmed 2/2)
    res = processTelemetryDetection(
      makeSample({ timestamp: 2000, voltageV: 257 }),
      testDevice,
      DEFAULT_LIMITS,
      state,
      alerts
    );
    state = res.nextState;
    alerts = res.nextActiveAlerts;
    expect(res.newlyTriggeredAlerts).toHaveLength(1);
    expect(res.overallStatus).toBe('critical');
    expect(res.newlyTriggeredAlerts[0].startTime).toBe(2000);

    // Sample 3 (same fault continues — NO duplicate!)
    res = processTelemetryDetection(
      makeSample({ timestamp: 7000, voltageV: 260 }),
      testDevice,
      DEFAULT_LIMITS,
      state,
      alerts
    );
    state = res.nextState;
    alerts = res.nextActiveAlerts;
    expect(res.newlyTriggeredAlerts).toHaveLength(0);
    const activeOnly = alerts.filter((a) => !a.resolved);
    expect(activeOnly).toHaveLength(1);
    expect(activeOnly[0].peakValue).toBe(260);
    expect(activeOnly[0].durationSec).toBe(5);

    // Recovery sample 1/2
    res = processTelemetryDetection(
      makeSample({ timestamp: 8000, voltageV: 230 }),
      testDevice,
      DEFAULT_LIMITS,
      state,
      alerts
    );
    state = res.nextState;
    alerts = res.nextActiveAlerts;
    expect(res.resolvedAlerts).toHaveLength(0);

    // Recovery sample 2/2 -> resolved with endTime & duration
    res = processTelemetryDetection(
      makeSample({ timestamp: 12000, voltageV: 230 }),
      testDevice,
      DEFAULT_LIMITS,
      state,
      alerts
    );
    expect(res.resolvedAlerts).toHaveLength(1);
    expect(res.resolvedAlerts[0].endTime).toBe(12000);
    expect(res.resolvedAlerts[0].durationSec).toBe(10);
    expect(res.overallStatus).toBe('normal');
  });

  it('triggers sensor offline alert after timeout and picks most severe status', () => {
    const offlineCheck = checkDeviceOffline(
      testDevice,
      1000,
      9000, // 8s elapsed > 5s default timeout
      DEFAULT_LIMITS,
      [],
      true
    );
    expect(offlineCheck.isOffline).toBe(true);
    expect(offlineCheck.newlyTriggered?.type).toBe('sensor_offline');
    expect(getMostSevereStatus(offlineCheck.nextAlerts, true)).toBe('offline');

    const critAlert: ActiveAlert = {
      ...offlineCheck.newlyTriggered!,
      id: 'alt_crit',
      type: 'outage',
      severity: 'critical',
    };
    expect(getMostSevereStatus([offlineCheck.newlyTriggered!, critAlert], true)).toBe('critical');
  });

  it('calculates Power Quality Index accurately for normal and outage states', () => {
    const normalPqi = computePqi(230, 10, 0.98, 50.0, 20, DEFAULT_LIMITS, false);
    expect(normalPqi.total).toBeGreaterThanOrEqual(90);
    expect(normalPqi.label).toBe('NORMAL');

    const outagePqi = computePqi(0, 0, 0, 0, 20, DEFAULT_LIMITS, false);
    expect(outagePqi.total).toBe(0);
    expect(outagePqi.label).toBe('OUTAGE');

    const offlinePqi = computePqi(0, 0, 0, 0, 20, DEFAULT_LIMITS, true);
    expect(offlinePqi.total).toBe(0);
    expect(offlinePqi.label).toBe('OFFLINE');
  });
});
