import type { DeviceProfile, RawTelemetrySample, SimulationMode } from '../../types/power';

export type TelemetryListener = (sample: RawTelemetrySample) => void;
export type ConnectionState = 'connected' | 'connecting' | 'disconnected' | 'error';

export interface TelemetryDataSource {
  readonly kind: 'simulator' | 'mqtt_ws';
  readonly label: string;
  readonly isSimulated: boolean;
  start(devices: DeviceProfile[], onSample: TelemetryListener): void;
  updateDevices(devices: DeviceProfile[]): void;
  stop(): void;
  getConnectionState(): ConnectionState;
  setSimulationMode?(deviceId: string, mode: SimulationMode): void;
  injectNoiseSpike?(deviceId: string): void;
}
