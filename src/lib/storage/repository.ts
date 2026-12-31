import type {
  ActiveAlert,
  AppSettings,
  DeviceProfile,
  EventLogEntry,
  TelemetryReading,
} from '../../types/power';

/**
 * Storage abstraction so IndexedDB can be swapped for a future cloud database
 * (e.g., Supabase, Firebase, InfluxDB, or REST API) without changing UI or engine code.
 */
export interface StorageRepository {
  init(): Promise<void>;
  getDevices(): Promise<DeviceProfile[]>;
  saveDevice(device: DeviceProfile): Promise<void>;
  saveDevices(devices: DeviceProfile[]): Promise<void>;
  deleteDevice(deviceId: string): Promise<void>;

  getSettings(): Promise<AppSettings | null>;
  saveSettings(settings: AppSettings): Promise<void>;

  appendReading(reading: TelemetryReading, maxPerDevice?: number): Promise<void>;
  appendReadings(readings: TelemetryReading[]): Promise<void>;
  getReadings(deviceId?: string, sinceTs?: number): Promise<TelemetryReading[]>;
  clearReadings(): Promise<void>;

  getAlerts(): Promise<ActiveAlert[]>;
  saveAlert(alert: ActiveAlert): Promise<void>;
  saveAlerts(alerts: ActiveAlert[]): Promise<void>;
  clearResolvedAlerts(): Promise<void>;

  getEvents(limit?: number): Promise<EventLogEntry[]>;
  appendEvent(event: EventLogEntry): Promise<void>;
  appendEvents(events: EventLogEntry[]): Promise<void>;
  clearEvents(): Promise<void>;

  getCounts(): Promise<{
    devices: number;
    readings: number;
    alerts: number;
    events: number;
  }>;

  resetAll(): Promise<void>;
}
