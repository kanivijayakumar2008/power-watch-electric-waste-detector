import type {
  AppSettings,
  DeviceProfile,
  EventLogEntry,
  TelemetryReading,
  ThresholdLimits,
} from '../../types/power';
import { computePowerW, computePqi } from '../engine/detection';

export const DEFAULT_LIMITS: ThresholdLimits = {
  voltageWarnLow: 216,
  voltageWarnHigh: 244,
  voltageCritLow: 207,
  voltageCritHigh: 253,
  frequencyWarnLow: 49.9,
  frequencyWarnHigh: 50.05,
  frequencyCritLow: 49.5,
  frequencyCritHigh: 50.5,
  currentWarnPct: 80,
  currentCritPct: 100,
  outageVoltageThreshold: 10,
  offlineTimeoutSec: 5,
  abnormalConsumptionPct: 30,
  abnormalWindowSamples: 20,
  debounceSamples: 2,
  recoverySamples: 2,
};

export const DEFAULT_SETTINGS: AppSettings = {
  id: 'default',
  limits: { ...DEFAULT_LIMITS },
  currencySymbol: '₹',
  tariffPerKwh: 8.0,
  soundMuted: false,
  soundVolume: 0.35,
  mqtt: {
    brokerUrl: 'ws://localhost:9001/mqtt',
    username: '',
    password: '',
    clientId: 'powerwatch-web-client',
    topicPrefix: 'powerwatch',
    autoReconnect: true,
  },
  cloudSyncEnabled: false,
  cloudEndpoint: '',
  maxStoredReadingsPerDevice: 1200,
  showIgnoredNoiseInLog: true,
};

export const DEFAULT_DEVICES: DeviceProfile[] = [
  {
    id: 'ESP32-PW01',
    name: 'Main Panel',
    location: 'Distribution Board A',
    sensorModel: 'PZEM-004T v3',
    phaseLabel: '1-Phase 230V',
    ratedCurrentA: 20,
    nominalVoltageV: 230.4,
    nominalPowerW: 3200,
    dataSource: 'simulator',
    mqttTopic: 'powerwatch/ESP32-PW01/telemetry',
    enabled: true,
    createdAt: Date.now() - 86400000 * 7,
  },
  {
    id: 'ESP32-PW02',
    name: 'Server Rack',
    location: 'Equipment Room',
    sensorModel: 'PZEM-004T v3',
    phaseLabel: '1-Phase UPS',
    ratedCurrentA: 16,
    nominalVoltageV: 229.8,
    nominalPowerW: 1950,
    dataSource: 'simulator',
    mqttTopic: 'powerwatch/ESP32-PW02/telemetry',
    enabled: true,
    createdAt: Date.now() - 86400000 * 7,
  },
  {
    id: 'ESP32-PW03',
    name: 'HVAC Unit',
    location: 'Rooftop Circuit 2',
    sensorModel: 'PZEM-004T v3',
    phaseLabel: '1-Phase Heavy Load',
    ratedCurrentA: 25,
    nominalVoltageV: 231.1,
    nominalPowerW: 4100,
    dataSource: 'simulator',
    mqttTopic: 'powerwatch/ESP32-PW03/telemetry',
    enabled: true,
    createdAt: Date.now() - 86400000 * 7,
  },
];

/**
 * Generates realistic historical simulated data across the past 7 days + 24 hours
 * so History & Analysis, 24h History, and 7d Trend charts have meaningful baseline data
 * right from first load (all clearly tagged simulated: true).
 */
export function generateSeedReadings(
  devices: DeviceProfile[],
  limits: ThresholdLimits = DEFAULT_LIMITS
): TelemetryReading[] {
  const now = Date.now();
  const readings: TelemetryReading[] = [];

  for (const device of devices) {
    let cumulative = 0;
    const baseCurrent = device.nominalPowerW / (device.nominalVoltageV * 0.96);

    // 7 days of 2-hour points excluding the last 24h (so no double-counted energy!)
    for (let i = 72; i >= 13; i--) {
      const ts = now - i * 2 * 3600 * 1000;
      const hour = new Date(ts).getHours();
      const loadFactor = hour >= 8 && hour <= 20 ? 1.05 : 0.72;
      const wave = Math.sin(i * 0.55) * 0.08 + Math.cos(i * 0.27) * 0.05;
      const voltageV = Number((device.nominalVoltageV + Math.sin(i * 0.4) * 3.1).toFixed(2));
      const currentA = Number(Math.max(1.2, baseCurrent * (loadFactor + wave)).toFixed(2));
      const powerFactor = Number((0.94 + Math.sin(i * 0.3) * 0.03).toFixed(3));
      const frequencyHz = Number((50.0 + Math.sin(i * 0.6) * 0.03).toFixed(3));
      const powerW = computePowerW(voltageV, currentA, powerFactor);
      const energyKwhDelta = Number(((powerW / 1000) * 2).toFixed(4));
      cumulative += energyKwhDelta;
      const pqi = computePqi(voltageV, currentA, powerFactor, frequencyHz, device.ratedCurrentA, limits);

      readings.push({
        id: `seed7d_${device.id}_${ts}`,
        deviceId: device.id,
        timestamp: ts,
        voltageV,
        currentA,
        powerFactor,
        frequencyHz,
        powerW,
        energyKwhDelta,
        energyKwhCumulative: Number(cumulative.toFixed(4)),
        pqiScore: pqi.total,
        status: 'normal',
        latencyMs: 12 + (i % 6),
        simulated: true,
        sourceLabel: 'Simulator (Seeded History)',
      });
    }

    // Last 24 hours of 30-minute points (48 points)
    for (let i = 48; i >= 1; i--) {
      const ts = now - i * 1800 * 1000;
      const hour = new Date(ts).getHours();
      const loadFactor = hour >= 9 && hour <= 19 ? 1.08 : 0.78;
      const jitter = Math.sin(i * 1.1) * 0.06;
      const voltageV = Number((device.nominalVoltageV + Math.cos(i * 0.45) * 2.4).toFixed(2));
      const currentA = Number(Math.max(1.5, baseCurrent * (loadFactor + jitter)).toFixed(2));
      const powerFactor = Number((0.96 + Math.sin(i * 0.35) * 0.02).toFixed(3));
      const frequencyHz = Number((50.01 + Math.sin(i * 0.7) * 0.025).toFixed(3));
      const powerW = computePowerW(voltageV, currentA, powerFactor);
      const energyKwhDelta = Number(((powerW / 1000) * 0.5).toFixed(4));
      cumulative += energyKwhDelta;
      const pqi = computePqi(voltageV, currentA, powerFactor, frequencyHz, device.ratedCurrentA, limits);

      readings.push({
        id: `seed24h_${device.id}_${ts}`,
        deviceId: device.id,
        timestamp: ts,
        voltageV,
        currentA,
        powerFactor,
        frequencyHz,
        powerW,
        energyKwhDelta,
        energyKwhCumulative: Number(cumulative.toFixed(4)),
        pqiScore: pqi.total,
        status: 'normal',
        latencyMs: 10 + (i % 5),
        simulated: true,
        sourceLabel: 'Simulator (Seeded History)',
      });
    }

    // Last 30 seconds of 1s live samples for instant chart continuity
    for (let i = 30; i >= 1; i--) {
      const ts = now - i * 1000;
      const voltageV = Number((device.nominalVoltageV + Math.sin(i * 0.5) * 1.2).toFixed(2));
      const currentA = Number((baseCurrent + Math.cos(i * 0.6) * 0.35).toFixed(2));
      const powerFactor = Number((0.97 + Math.sin(i * 0.3) * 0.01).toFixed(3));
      const frequencyHz = Number((50.0 + Math.sin(i * 0.4) * 0.02).toFixed(3));
      const powerW = computePowerW(voltageV, currentA, powerFactor);
      const energyKwhDelta = Number(((powerW / 1000) * (1 / 3600)).toFixed(6));
      cumulative += energyKwhDelta;
      const pqi = computePqi(voltageV, currentA, powerFactor, frequencyHz, device.ratedCurrentA, limits);

      readings.push({
        id: `seed1s_${device.id}_${ts}`,
        deviceId: device.id,
        timestamp: ts,
        voltageV,
        currentA,
        powerFactor,
        frequencyHz,
        powerW,
        energyKwhDelta,
        energyKwhCumulative: Number(cumulative.toFixed(4)),
        pqiScore: pqi.total,
        status: 'normal',
        latencyMs: 11 + (i % 4),
        simulated: true,
        sourceLabel: 'Simulator (PZEM-004T Emulation)',
      });
    }
  }

  return readings.sort((a, b) => a.timestamp - b.timestamp);
}

export function generateSeedEvents(devices: DeviceProfile[]): EventLogEntry[] {
  const now = Date.now();
  const primary = devices[0];
  return [
    {
      id: `evt_seed_1`,
      timestamp: now - 8 * 60 * 1000,
      deviceId: primary.id,
      deviceName: primary.name,
      severity: 'warning',
      category: 'filtered_noise',
      parameter: 'Voltage (V)',
      message: 'Brief single-sample sag 213.6V ignored by noise filter (1/2 confirmations)',
      simulated: true,
    },
    {
      id: `evt_seed_2`,
      timestamp: now - 2 * 60 * 1000,
      deviceId: primary.id,
      deviceName: primary.name,
      severity: 'normal',
      category: 'telemetry',
      parameter: 'Frequency (Hz)',
      message: 'Grid frequency stabilized at 50.02 Hz within normal operating band',
      simulated: true,
    },
    {
      id: `evt_seed_3`,
      timestamp: now - 25 * 1000,
      deviceId: primary.id,
      deviceName: primary.name,
      severity: 'normal',
      category: 'system',
      parameter: 'Telemetry Engine',
      message: `${primary.id} simulator stream active (IndexedDB persistence enabled)`,
      simulated: true,
    },
  ];
}
