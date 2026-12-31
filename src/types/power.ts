export type Severity = 'normal' | 'warning' | 'critical' | 'offline';

export type SimulationMode =
  | 'normal'
  | 'overvoltage'
  | 'undervoltage'
  | 'overload'
  | 'freq_drift'
  | 'outage'
  | 'abnormal_usage'
  | 'sensor_offline';

export type AlertType =
  | 'overvoltage_warning'
  | 'overvoltage_critical'
  | 'undervoltage_warning'
  | 'undervoltage_critical'
  | 'frequency_high_warning'
  | 'frequency_high_critical'
  | 'frequency_low_warning'
  | 'frequency_low_critical'
  | 'current_warning'
  | 'current_critical'
  | 'outage'
  | 'sensor_offline'
  | 'abnormal_consumption';

export type PageRoute =
  | 'dashboard'
  | 'power-quality'
  | 'alerts'
  | 'history'
  | 'event-log'
  | 'settings';

export type DataSourceMode = 'simulator' | 'mqtt_ws';

export interface DeviceProfile {
  id: string;
  name: string;
  location: string;
  sensorModel: string;
  phaseLabel: string;
  ratedCurrentA: number;
  nominalVoltageV: number;
  nominalPowerW: number;
  dataSource: DataSourceMode;
  mqttTopic: string;
  enabled: boolean;
  createdAt: number;
}

/** Raw sample emitted by a telemetry source (Simulator or ESP32 PZEM-004T MQTT) */
export interface RawTelemetrySample {
  deviceId: string;
  timestamp: number;
  voltageV: number;
  currentA: number;
  powerFactor: number;
  frequencyHz: number;
  latencyMs?: number;
  simulated: boolean;
  sourceLabel: string;
}

/** Enriched reading stored in IndexedDB and displayed across all pages */
export interface TelemetryReading extends RawTelemetrySample {
  id: string;
  powerW: number; // Always computed: V × I × PF
  energyKwhDelta: number; // Incremental energy over this tick interval
  energyKwhCumulative: number; // Cumulative energy for device
  pqiScore: number; // 0-100 Power Quality Index
  status: Severity;
}

export interface ThresholdLimits {
  voltageWarnLow: number;
  voltageWarnHigh: number;
  voltageCritLow: number;
  voltageCritHigh: number;
  frequencyWarnLow: number;
  frequencyWarnHigh: number;
  frequencyCritLow: number;
  frequencyCritHigh: number;
  currentWarnPct: number; // % of ratedCurrentA
  currentCritPct: number; // % of ratedCurrentA
  outageVoltageThreshold: number; // near 0 V
  offlineTimeoutSec: number; // seconds with no telemetry -> "Sensor offline"
  abnormalConsumptionPct: number; // % above recent rolling average
  abnormalWindowSamples: number; // rolling window size for average power
  debounceSamples: number; // consecutive ticks required to confirm an alert
  recoverySamples: number; // consecutive normal ticks required to resolve an alert
}

export interface MqttConfig {
  brokerUrl: string;
  username: string;
  password: string;
  clientId: string;
  topicPrefix: string;
  autoReconnect: boolean;
}

export interface AppSettings {
  id: 'default';
  limits: ThresholdLimits;
  currencySymbol: string;
  tariffPerKwh: number;
  soundMuted: boolean;
  soundVolume: number;
  mqtt: MqttConfig;
  cloudSyncEnabled: boolean;
  cloudEndpoint: string;
  maxStoredReadingsPerDevice: number;
  showIgnoredNoiseInLog: boolean;
}

export interface ActiveAlert {
  id: string;
  deviceId: string;
  deviceName: string;
  type: AlertType;
  category: 'voltage' | 'frequency' | 'current' | 'outage' | 'offline' | 'consumption';
  severity: Exclude<Severity, 'normal'>;
  parameter: string;
  title: string;
  likelyCause: string;
  recommendedAction: string;
  startTime: number;
  endTime: number | null;
  durationSec: number;
  triggerValue: number;
  latestValue: number;
  peakValue: number;
  unit: string;
  thresholdLabel: string;
  acknowledged: boolean;
  resolved: boolean;
  occurrences: number;
  simulated: boolean;
}

export type EventCategory = 'telemetry' | 'alert' | 'filtered_noise' | 'simulation' | 'system' | 'device' | 'settings';

export interface EventLogEntry {
  id: string;
  timestamp: number;
  deviceId: string;
  deviceName: string;
  severity: Severity;
  category: EventCategory;
  parameter: string;
  message: string;
  simulated: boolean;
  metadata?: string;
}

export interface PqiBreakdown {
  total: number;
  voltageScore: number;
  frequencyScore: number;
  powerFactorScore: number;
  loadScore: number;
  continuityScore: number;
  label: string;
  patternNote: string;
}
