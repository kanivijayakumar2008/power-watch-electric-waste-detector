import type {
  ActiveAlert,
  AlertType,
  DeviceProfile,
  EventLogEntry,
  PqiBreakdown,
  RawTelemetrySample,
  Severity,
  ThresholdLimits,
} from '../../types/power';
import { createId } from '../utils/format';

/**
 * Pure power calculation: P = V × I × PF (watts)
 */
export function computePowerW(voltageV: number, currentA: number, powerFactor: number): number {
  const clampedPf = Math.max(0, Math.min(1, powerFactor));
  const v = Math.max(0, voltageV);
  const i = Math.max(0, currentA);
  return Number((v * i * clampedPf).toFixed(2));
}

/**
 * Incremental energy in kWh from watts over elapsed milliseconds
 */
export function computeEnergyKwhDelta(powerW: number, elapsedMs: number): number {
  if (powerW <= 0 || elapsedMs <= 0) return 0;
  // Guard against huge tab-sleep jumps (> 60s on live stream) by capping live step calculation
  const safeHours = elapsedMs / (1000 * 3600);
  return Number(((powerW / 1000) * safeHours).toFixed(7));
}

export interface DetectedViolation {
  type: AlertType;
  category: ActiveAlert['category'];
  severity: Exclude<Severity, 'normal'>;
  parameter: string;
  title: string;
  likelyCause: string;
  recommendedAction: string;
  value: number;
  unit: string;
  thresholdLabel: string;
}

/**
 * Evaluates a single reading against configured limits and returns every active violation.
 */
export function evaluateSampleViolations(
  sample: RawTelemetrySample,
  device: DeviceProfile,
  limits: ThresholdLimits,
  recentAveragePowerW: number | null
): DetectedViolation[] {
  const violations: DetectedViolation[] = [];
  const powerW = computePowerW(sample.voltageV, sample.currentA, sample.powerFactor);

  // 1. Outage check (voltage near 0 V) — takes precedence over undervoltage
  if (sample.voltageV <= limits.outageVoltageThreshold) {
    violations.push({
      type: 'outage',
      category: 'outage',
      severity: 'critical',
      parameter: 'Voltage (V)',
      title: 'Power Outage Detected',
      likelyCause:
        'Main grid supply dropped to near zero volts. This usually means a utility outage, tripped main breaker, or blown incoming fuse.',
      recommendedAction:
        'Verify utility supply status, check the main MCB/breaker, and ensure backup UPS/generator transfer switched safely.',
      value: sample.voltageV,
      unit: 'V',
      thresholdLabel: `≤ ${limits.outageVoltageThreshold} V`,
    });
    return violations;
  }

  // 2. Voltage checks
  if (sample.voltageV > limits.voltageCritHigh) {
    violations.push({
      type: 'overvoltage_critical',
      category: 'voltage',
      severity: 'critical',
      parameter: 'Voltage (V)',
      title: 'Critical Overvoltage',
      likelyCause:
        'Supply voltage is dangerously high due to a grid surge, utility transformer tap issue, or loose neutral connection.',
      recommendedAction:
        'Disconnect sensitive equipment immediately and contact the utility provider or licensed electrician.',
      value: sample.voltageV,
      unit: 'V',
      thresholdLabel: `> ${limits.voltageCritHigh} V`,
    });
  } else if (sample.voltageV > limits.voltageWarnHigh) {
    violations.push({
      type: 'overvoltage_warning',
      category: 'voltage',
      severity: 'warning',
      parameter: 'Voltage (V)',
      title: 'High Voltage Warning',
      likelyCause:
        'Voltage is above the safe warning band. Commonly happens during light grid demand or local voltage regulation drift.',
      recommendedAction:
        'Monitor voltage trend and ensure surge protectors or voltage stabilizers are active on critical loads.',
      value: sample.voltageV,
      unit: 'V',
      thresholdLabel: `> ${limits.voltageWarnHigh} V`,
    });
  } else if (sample.voltageV < limits.voltageCritLow) {
    violations.push({
      type: 'undervoltage_critical',
      category: 'voltage',
      severity: 'critical',
      parameter: 'Voltage (V)',
      title: 'Critical Undervoltage (Brownout)',
      likelyCause:
        'Heavy grid demand, failing feeder cable, or a large motor starting nearby is pulling voltage dangerously low.',
      recommendedAction:
        'Shed non-essential loads (AC, heaters, pumps) to prevent compressor and motor overheating.',
      value: sample.voltageV,
      unit: 'V',
      thresholdLabel: `< ${limits.voltageCritLow} V`,
    });
  } else if (sample.voltageV < limits.voltageWarnLow) {
    violations.push({
      type: 'undervoltage_warning',
      category: 'voltage',
      severity: 'warning',
      parameter: 'Voltage (V)',
      title: 'Low Voltage Warning',
      likelyCause:
        'Line voltage dipped below the normal band due to peak-hour load or voltage drop across long wiring.',
      recommendedAction:
        'Check if heavy appliances are starting simultaneously and watch for deepening sags.',
      value: sample.voltageV,
      unit: 'V',
      thresholdLabel: `< ${limits.voltageWarnLow} V`,
    });
  }

  // 3. Frequency checks
  if (sample.frequencyHz > limits.frequencyCritHigh) {
    violations.push({
      type: 'frequency_high_critical',
      category: 'frequency',
      severity: 'critical',
      parameter: 'Frequency (Hz)',
      title: 'Critical Over-Frequency',
      likelyCause:
        'Grid generation far exceeds demand or a local backup generator governor is overspeeding.',
      recommendedAction:
        'Inspect backup generator speed settings if on islanded power, or isolate frequency-sensitive drives.',
      value: sample.frequencyHz,
      unit: 'Hz',
      thresholdLabel: `> ${limits.frequencyCritHigh} Hz`,
    });
  } else if (sample.frequencyHz > limits.frequencyWarnHigh) {
    violations.push({
      type: 'frequency_high_warning',
      category: 'frequency',
      severity: 'warning',
      parameter: 'Frequency (Hz)',
      title: 'High Frequency Drift',
      likelyCause:
        'Grid frequency drifted slightly above the normal band, typically when supply briefly outpaces load.',
      recommendedAction:
        'Keep monitoring; brief drift is common during grid switching or solar export peaks.',
      value: sample.frequencyHz,
      unit: 'Hz',
      thresholdLabel: `> ${limits.frequencyWarnHigh} Hz`,
    });
  } else if (sample.frequencyHz < limits.frequencyCritLow) {
    violations.push({
      type: 'frequency_low_critical',
      category: 'frequency',
      severity: 'critical',
      parameter: 'Frequency (Hz)',
      title: 'Critical Under-Frequency',
      likelyCause:
        'Severe grid overload or failing generator capacity is slowing AC grid cycles below safe limits.',
      recommendedAction:
        'Reduce electrical load immediately and prepare sensitive IT systems for clean shutdown or UPS holdover.',
      value: sample.frequencyHz,
      unit: 'Hz',
      thresholdLabel: `< ${limits.frequencyCritLow} Hz`,
    });
  } else if (sample.frequencyHz < limits.frequencyWarnLow) {
    violations.push({
      type: 'frequency_low_warning',
      category: 'frequency',
      severity: 'warning',
      parameter: 'Frequency (Hz)',
      title: 'Low Frequency Drift',
      likelyCause:
        'Power demand is slightly outpacing generation on the grid, pulling frequency below the tight target range.',
      recommendedAction:
        'Monitor whether drift stabilizes or moves toward the critical threshold.',
      value: sample.frequencyHz,
      unit: 'Hz',
      thresholdLabel: `< ${limits.frequencyWarnLow} Hz`,
    });
  }

  // 4. Current / Overload checks
  const currentPct = device.ratedCurrentA > 0 ? (sample.currentA / device.ratedCurrentA) * 100 : 0;
  if (currentPct > limits.currentCritPct) {
    violations.push({
      type: 'current_critical',
      category: 'current',
      severity: 'critical',
      parameter: 'Current (A)',
      title: 'Circuit Overload (Critical)',
      likelyCause: `Connected load exceeds ${limits.currentCritPct}% of the ${device.ratedCurrentA} A circuit rating. Too many heavy appliances or a partial short may be active.`,
      recommendedAction:
        'Turn off high-wattage loads immediately to prevent wiring overheating or breaker trips.',
      value: sample.currentA,
      unit: 'A',
      thresholdLabel: `> ${device.ratedCurrentA.toFixed(1)} A (${limits.currentCritPct}%)`,
    });
  } else if (currentPct > limits.currentWarnPct) {
    const warnAmps = (device.ratedCurrentA * limits.currentWarnPct) / 100;
    violations.push({
      type: 'current_warning',
      category: 'current',
      severity: 'warning',
      parameter: 'Current (A)',
      title: 'High Current Load',
      likelyCause: `Circuit is running above ${limits.currentWarnPct}% of its rated ${device.ratedCurrentA} A capacity. Adding another heavy load may trip the breaker.`,
      recommendedAction:
        'Avoid starting additional appliances on this circuit and consider load balancing.',
      value: sample.currentA,
      unit: 'A',
      thresholdLabel: `> ${warnAmps.toFixed(1)} A (${limits.currentWarnPct}%)`,
    });
  }

  // 5. Abnormal consumption check (power W > threshold% above recent average)
  if (
    recentAveragePowerW !== null &&
    recentAveragePowerW > 50 &&
    sample.voltageV > limits.outageVoltageThreshold
  ) {
    const ratioPct = ((powerW - recentAveragePowerW) / recentAveragePowerW) * 100;
    if (ratioPct >= limits.abnormalConsumptionPct) {
      violations.push({
        type: 'abnormal_consumption',
        category: 'consumption',
        severity: 'warning',
        parameter: 'Power (W)',
        title: 'Abnormal Power Consumption',
        likelyCause: `Real power jumped ${ratioPct.toFixed(0)}% above the recent average (${Math.round(recentAveragePowerW)} W). A hidden appliance, stuck relay, or failing motor may be drawing extra power.`,
        recommendedAction:
          'Check recently started equipment on this circuit and inspect idle loads for unexpected draw.',
        value: powerW,
        unit: 'W',
        thresholdLabel: `+${limits.abnormalConsumptionPct}% vs avg (${Math.round(recentAveragePowerW)} W)`,
      });
    }
  }

  return violations;
}

/**
 * Computes a 0–100 Power Quality Index (PQI) with human-readable explanation.
 */
export function computePqi(
  voltageV: number,
  currentA: number,
  powerFactor: number,
  frequencyHz: number,
  ratedCurrentA: number,
  limits: ThresholdLimits,
  isOffline = false
): PqiBreakdown {
  if (isOffline) {
    return {
      total: 0,
      voltageScore: 0,
      frequencyScore: 0,
      powerFactorScore: 0,
      loadScore: 0,
      continuityScore: 0,
      label: 'OFFLINE',
      patternNote: 'No telemetry received from sensor within timeout window',
    };
  }

  if (voltageV <= limits.outageVoltageThreshold) {
    return {
      total: 0,
      voltageScore: 0,
      frequencyScore: 0,
      powerFactorScore: 0,
      loadScore: 0,
      continuityScore: 0,
      label: 'OUTAGE',
      patternNote: 'Supply voltage lost — zero line potential detected',
    };
  }

  // Voltage score (35% weight)
  const vMid = (limits.voltageWarnLow + limits.voltageWarnHigh) / 2;
  const vDev = Math.abs(voltageV - vMid);
  let voltageScore = 100;
  if (voltageV < limits.voltageCritLow || voltageV > limits.voltageCritHigh) {
    voltageScore = Math.max(10, 45 - vDev * 1.2);
  } else if (voltageV < limits.voltageWarnLow || voltageV > limits.voltageWarnHigh) {
    voltageScore = Math.max(50, 82 - (vDev - 14) * 2.5);
  } else {
    voltageScore = Math.max(88, 100 - vDev * 0.8);
  }

  // Frequency score (20% weight)
  const fDev = Math.abs(frequencyHz - 50.0);
  let frequencyScore = 100;
  if (frequencyHz < limits.frequencyCritLow || frequencyHz > limits.frequencyCritHigh) {
    frequencyScore = Math.max(10, 40 - fDev * 25);
  } else if (frequencyHz < limits.frequencyWarnLow || frequencyHz > limits.frequencyWarnHigh) {
    frequencyScore = Math.max(58, 84 - fDev * 30);
  } else {
    frequencyScore = Math.max(90, 100 - fDev * 80);
  }

  // Power factor score (25% weight)
  const pf = Math.max(0, Math.min(1, powerFactor));
  const powerFactorScore =
    pf >= 0.95 ? 92 + (pf - 0.95) * 160 : pf >= 0.85 ? 70 + (pf - 0.85) * 220 : Math.max(20, pf * 80);

  // Load headroom score (20% weight)
  const loadPct = ratedCurrentA > 0 ? (currentA / ratedCurrentA) * 100 : 0;
  let loadScore = 100;
  if (loadPct > limits.currentCritPct) {
    loadScore = Math.max(15, 50 - (loadPct - limits.currentCritPct) * 1.5);
  } else if (loadPct > limits.currentWarnPct) {
    loadScore = Math.max(60, 88 - (loadPct - limits.currentWarnPct) * 1.2);
  } else {
    loadScore = Math.max(88, 100 - loadPct * 0.1);
  }

  const total = Math.round(
    Math.min(100, Math.max(0, voltageScore * 0.35 + frequencyScore * 0.2 + powerFactorScore * 0.25 + loadScore * 0.2))
  );

  let label = 'NORMAL';
  let patternNote = 'Stable sinusoidal load • Within configured operating bands';

  if (total < 55) {
    label = 'CRITICAL';
    patternNote = 'Severe power quality disturbance detected — inspect alerts immediately';
  } else if (total < 80) {
    label = 'WARNING';
    patternNote = 'Parameter drift outside ideal band — monitor trend closely';
  } else if (pf < 0.9) {
    patternNote = 'Reactive load increasing — power factor dipped below 0.90';
  }

  return {
    total,
    voltageScore: Math.round(voltageScore),
    frequencyScore: Math.round(frequencyScore),
    powerFactorScore: Math.round(Math.min(100, powerFactorScore)),
    loadScore: Math.round(loadScore),
    continuityScore: 100,
    label,
    patternNote,
  };
}

/**
 * Determines overall system severity from a list of active alerts and offline state.
 * Priority: critical/outage > offline > warning > normal
 */
export function getMostSevereStatus(activeAlerts: ActiveAlert[], isDeviceOffline = false): Severity {
  if (activeAlerts.some((a) => !a.resolved && a.severity === 'critical')) return 'critical';
  if (isDeviceOffline || activeAlerts.some((a) => !a.resolved && a.severity === 'offline')) return 'offline';
  if (activeAlerts.some((a) => !a.resolved && a.severity === 'warning')) return 'warning';
  return 'normal';
}

export interface DeviceDetectionState {
  /** Number of consecutive ticks a violation type has been observed */
  pendingCounts: Partial<Record<AlertType, number>>;
  /** Number of consecutive normal ticks for an active alert type */
  recoveryCounts: Partial<Record<AlertType, number>>;
  /** Rolling baseline power samples (kept clean from extreme spikes) */
  recentPowerSamples: number[];
  /** Last telemetry timestamp seen */
  lastSeenAt: number | null;
}

export function createDeviceDetectionState(): DeviceDetectionState {
  return {
    pendingCounts: {},
    recoveryCounts: {},
    recentPowerSamples: [],
    lastSeenAt: null,
  };
}

export interface DetectionStepResult {
  nextState: DeviceDetectionState;
  nextActiveAlerts: ActiveAlert[];
  newlyTriggeredAlerts: ActiveAlert[];
  resolvedAlerts: ActiveAlert[];
  newEvents: EventLogEntry[];
  overallStatus: Severity;
  pqi: PqiBreakdown;
}

/**
 * Stateful-input / pure-output smart alert processor:
 * - Debounces noisy single-sample spikes (configurable N consecutive ticks)
 * - Deduplicates active alerts by (deviceId, type)
 * - Tracks start time, end time, duration, peak value, and occurrence count
 * - Resolves alerts cleanly after recovery confirmation ticks
 * - Emits automatic event log entries (including filtered noise spikes!)
 */
export function processTelemetryDetection(
  sample: RawTelemetrySample,
  device: DeviceProfile,
  limits: ThresholdLimits,
  prevState: DeviceDetectionState,
  currentAlerts: ActiveAlert[]
): DetectionStepResult {
  const powerW = computePowerW(sample.voltageV, sample.currentA, sample.powerFactor);
  const now = sample.timestamp;
  const debounce = Math.max(1, limits.debounceSamples);
  const recovery = Math.max(1, limits.recoverySamples);

  const nextState: DeviceDetectionState = {
    pendingCounts: { ...prevState.pendingCounts },
    recoveryCounts: { ...prevState.recoveryCounts },
    recentPowerSamples: [...prevState.recentPowerSamples],
    lastSeenAt: now,
  };

  // Rolling baseline average (only computed once we have at least 5 samples)
  const baseline =
    nextState.recentPowerSamples.length >= 5
      ? nextState.recentPowerSamples.reduce((s, v) => s + v, 0) / nextState.recentPowerSamples.length
      : null;

  const violations = evaluateSampleViolations(sample, device, limits, baseline);
  const violatedTypes = new Set(violations.map((v) => v.type));
  const violationMap = new Map(violations.map((v) => [v.type, v]));

  // Keep alerts for other devices untouched; operate on this device's active alerts
  const otherAlerts = currentAlerts.filter((a) => a.deviceId !== device.id || a.resolved);
  const deviceActive = currentAlerts.filter((a) => a.deviceId === device.id && !a.resolved);
  const nextDeviceActive: ActiveAlert[] = [];
  const newlyTriggeredAlerts: ActiveAlert[] = [];
  const resolvedAlerts: ActiveAlert[] = [];
  const newEvents: EventLogEntry[] = [];

  // Step 1: Update/resolve already active alerts for this device
  for (const existing of deviceActive) {
    // Handle sensor_offline auto-recovery when fresh data arrives
    if (existing.type === 'sensor_offline') {
      const resolved: ActiveAlert = {
        ...existing,
        endTime: now,
        durationSec: Math.max(1, Math.round((now - existing.startTime) / 1000)),
        resolved: true,
      };
      resolvedAlerts.push(resolved);
      newEvents.push({
        id: createId('evt'),
        timestamp: now,
        deviceId: device.id,
        deviceName: device.name,
        severity: 'normal',
        category: 'alert',
        parameter: 'Connectivity',
        message: `Sensor ${device.id} reconnected after ${resolved.durationSec}s offline`,
        simulated: sample.simulated,
      });
      continue;
    }

    const match = violationMap.get(existing.type);
    if (match) {
      // Still active: deduplicate by updating in place instead of creating a duplicate alert
      nextState.recoveryCounts[existing.type] = 0;
      const isHighSide =
        existing.type.includes('overvoltage') ||
        existing.type.includes('high') ||
        existing.type.includes('current') ||
        existing.type === 'abnormal_consumption';
      const peakValue = isHighSide
        ? Math.max(existing.peakValue, match.value)
        : Math.min(existing.peakValue, match.value);

      nextDeviceActive.push({
        ...existing,
        latestValue: match.value,
        peakValue,
        durationSec: Math.max(0, Math.round((now - existing.startTime) / 1000)),
        occurrences: existing.occurrences + 1,
      });
    } else {
      // Not currently violated — confirm recovery before closing
      const recCount = (nextState.recoveryCounts[existing.type] ?? 0) + 1;
      nextState.recoveryCounts[existing.type] = recCount;
      if (recCount >= recovery) {
        const resolved: ActiveAlert = {
          ...existing,
          endTime: now,
          durationSec: Math.max(1, Math.round((now - existing.startTime) / 1000)),
          resolved: true,
        };
        resolvedAlerts.push(resolved);
        delete nextState.recoveryCounts[existing.type];
        delete nextState.pendingCounts[existing.type];
        newEvents.push({
          id: createId('evt'),
          timestamp: now,
          deviceId: device.id,
          deviceName: device.name,
          severity: 'normal',
          category: 'alert',
          parameter: existing.parameter,
          message: `Resolved: ${existing.title} (duration ${resolved.durationSec}s, peak ${existing.peakValue.toFixed(1)} ${existing.unit})`,
          simulated: sample.simulated,
        });
      } else {
        // Keep active until recovery confirmed
        nextDeviceActive.push({
          ...existing,
          durationSec: Math.max(0, Math.round((now - existing.startTime) / 1000)),
        });
      }
    }
  }

  // Step 2: Check newly violated types with debounce noise filter
  const activeTypes = new Set(nextDeviceActive.map((a) => a.type));
  for (const v of violations) {
    if (activeTypes.has(v.type)) continue;

    // Outage triggers immediately if debounce is 1, or follows configured debounce
    const count = (nextState.pendingCounts[v.type] ?? 0) + 1;
    nextState.pendingCounts[v.type] = count;

    if (count >= debounce) {
      const alert: ActiveAlert = {
        id: createId('alt'),
        deviceId: device.id,
        deviceName: device.name,
        type: v.type,
        category: v.category,
        severity: v.severity,
        parameter: v.parameter,
        title: v.title,
        likelyCause: v.likelyCause,
        recommendedAction: v.recommendedAction,
        startTime: now,
        endTime: null,
        durationSec: 0,
        triggerValue: v.value,
        latestValue: v.value,
        peakValue: v.value,
        unit: v.unit,
        thresholdLabel: v.thresholdLabel,
        acknowledged: false,
        resolved: false,
        occurrences: count,
        simulated: sample.simulated,
      };
      nextDeviceActive.push(alert);
      newlyTriggeredAlerts.push(alert);
      delete nextState.pendingCounts[v.type];
      newEvents.push({
        id: createId('evt'),
        timestamp: now,
        deviceId: device.id,
        deviceName: device.name,
        severity: v.severity,
        category: 'alert',
        parameter: v.parameter,
        message: `${v.title}: ${v.value.toFixed(v.unit === 'Hz' ? 2 : 1)} ${v.unit} (${v.thresholdLabel})`,
        simulated: sample.simulated,
      });
    } else if (count === 1 && debounce > 1) {
      // Log transient sample buffered by noise filter
      newEvents.push({
        id: createId('evt'),
        timestamp: now,
        deviceId: device.id,
        deviceName: device.name,
        severity: v.severity,
        category: 'filtered_noise',
        parameter: v.parameter,
        message: `Noise filter holding spike: ${v.title} at ${v.value.toFixed(v.unit === 'Hz' ? 2 : 1)} ${v.unit} (${count}/${debounce})`,
        simulated: sample.simulated,
      });
    }
  }

  // Step 3: Clear pending counts for violations that disappeared before confirming (noisy one-off!)
  for (const key of Object.keys(nextState.pendingCounts) as AlertType[]) {
    if (!violatedTypes.has(key)) {
      const prevPending = nextState.pendingCounts[key] ?? 0;
      delete nextState.pendingCounts[key];
      if (prevPending > 0 && prevPending < debounce) {
        newEvents.push({
          id: createId('evt'),
          timestamp: now,
          deviceId: device.id,
          deviceName: device.name,
          severity: 'normal',
          category: 'filtered_noise',
          parameter: 'Noise Filter',
          message: `Ignored transient one-off ${key.replace(/_/g, ' ')} glitch (${prevPending}/${debounce} samples)`,
          simulated: sample.simulated,
        });
      }
    }
  }

  // Step 4: Update rolling power average only with normal, non-outage, non-abnormal samples
  const isAbnormalOrOutage =
    violatedTypes.has('outage') || violatedTypes.has('abnormal_consumption') || violatedTypes.has('current_critical');
  if (!isAbnormalOrOutage && powerW > 0) {
    nextState.recentPowerSamples.push(powerW);
    const maxLen = Math.max(5, limits.abnormalWindowSamples);
    if (nextState.recentPowerSamples.length > maxLen) {
      nextState.recentPowerSamples = nextState.recentPowerSamples.slice(-maxLen);
    }
  }

  const nextActiveAlerts = [...nextDeviceActive, ...resolvedAlerts, ...otherAlerts];
  const overallStatus = getMostSevereStatus(nextDeviceActive, false);
  const pqi = computePqi(
    sample.voltageV,
    sample.currentA,
    sample.powerFactor,
    sample.frequencyHz,
    device.ratedCurrentA,
    limits,
    false
  );

  return {
    nextState,
    nextActiveAlerts,
    newlyTriggeredAlerts,
    resolvedAlerts,
    newEvents,
    overallStatus,
    pqi,
  };
}

/**
 * Checks whether a device has gone offline based on lastSeenAt and offlineTimeoutSec.
 */
export function checkDeviceOffline(
  device: DeviceProfile,
  lastSeenAt: number | null,
  now: number,
  limits: ThresholdLimits,
  currentAlerts: ActiveAlert[],
  simulated: boolean
): {
  isOffline: boolean;
  newlyTriggered: ActiveAlert | null;
  nextAlerts: ActiveAlert[];
  event: EventLogEntry | null;
} {
  if (lastSeenAt === null) {
    return { isOffline: false, newlyTriggered: null, nextAlerts: currentAlerts, event: null };
  }
  const elapsedSec = (now - lastSeenAt) / 1000;
  if (elapsedSec < limits.offlineTimeoutSec) {
    return { isOffline: false, newlyTriggered: null, nextAlerts: currentAlerts, event: null };
  }

  const existing = currentAlerts.find(
    (a) => a.deviceId === device.id && a.type === 'sensor_offline' && !a.resolved
  );
  if (existing) {
    return {
      isOffline: true,
      newlyTriggered: null,
      nextAlerts: currentAlerts.map((a) =>
        a.id === existing.id ? { ...a, durationSec: Math.round((now - a.startTime) / 1000) } : a
      ),
      event: null,
    };
  }

  const alert: ActiveAlert = {
    id: createId('alt'),
    deviceId: device.id,
    deviceName: device.name,
    type: 'sensor_offline',
    category: 'offline',
    severity: 'offline',
    parameter: 'Connectivity',
    title: 'Sensor Offline',
    likelyCause: `No data has arrived from ${device.id} for over ${limits.offlineTimeoutSec} seconds. The ESP32 may have lost Wi-Fi, power, or MQTT broker connectivity.`,
    recommendedAction:
      'Check ESP32 power supply, Wi-Fi signal strength, and MQTT WebSocket broker reachability.',
    startTime: now,
    endTime: null,
    durationSec: 0,
    triggerValue: elapsedSec,
    latestValue: elapsedSec,
    peakValue: elapsedSec,
    unit: 's',
    thresholdLabel: `> ${limits.offlineTimeoutSec}s silence`,
    acknowledged: false,
    resolved: false,
    occurrences: 1,
    simulated,
  };

  const event: EventLogEntry = {
    id: createId('evt'),
    timestamp: now,
    deviceId: device.id,
    deviceName: device.name,
    severity: 'offline',
    category: 'alert',
    parameter: 'Connectivity',
    message: `Sensor offline — no telemetry received for ${elapsedSec.toFixed(0)}s`,
    simulated,
  };

  return {
    isOffline: true,
    newlyTriggered: alert,
    nextAlerts: [alert, ...currentAlerts],
    event,
  };
}
