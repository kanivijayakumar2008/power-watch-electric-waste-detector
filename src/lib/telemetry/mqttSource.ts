import type { DeviceProfile, MqttConfig, RawTelemetrySample } from '../../types/power';
import type { ConnectionState, TelemetryDataSource, TelemetryListener } from './types';

/**
 * Expected JSON payload from an ESP32 + PZEM-004T publishing over MQTT WebSocket:
 * {
 *   "deviceId": "ESP32-PW01",
 *   "voltage": 230.4,
 *   "current": 14.2,
 *   "powerFactor": 0.98,
 *   "frequency": 50.02,
 *   "timestamp": 1735689600000 // optional
 * }
 *
 * This adapter speaks WebSocket directly to a JSON bridge / MQTT-WS gateway, keeping the
 * rest of PowerWatch Detector completely decoupled from the hardware transport layer.
 * To connect a raw MQTT broker (Mosquitto/EMQX/HiveMQ), plug in `mqtt.js` here.
 */
export function parseEsp32Payload(raw: string, fallbackDeviceId: string): RawTelemetrySample | null {
  try {
    const data = JSON.parse(raw) as Record<string, unknown>;
    const voltageV = Number(data.voltage ?? data.voltageV ?? data.v);
    const currentA = Number(data.current ?? data.currentA ?? data.i);
    const powerFactor = Number(data.powerFactor ?? data.pf ?? 1);
    const frequencyHz = Number(data.frequency ?? data.frequencyHz ?? data.f ?? 50);

    if (!Number.isFinite(voltageV) || !Number.isFinite(currentA)) return null;

    return {
      deviceId: typeof data.deviceId === 'string' && data.deviceId ? data.deviceId : fallbackDeviceId,
      timestamp: typeof data.timestamp === 'number' ? data.timestamp : Date.now(),
      voltageV,
      currentA,
      powerFactor: Number.isFinite(powerFactor) ? Math.max(0, Math.min(1, powerFactor)) : 1,
      frequencyHz: Number.isFinite(frequencyHz) ? frequencyHz : 50,
      latencyMs: typeof data.latencyMs === 'number' ? data.latencyMs : undefined,
      simulated: false,
      sourceLabel: 'ESP32 PZEM-004T (MQTT/WS)',
    };
  } catch {
    return null;
  }
}

export class MqttWebSocketDataSource implements TelemetryDataSource {
  readonly kind = 'mqtt_ws' as const;
  readonly label = 'ESP32 PZEM-004T (MQTT/WS)';
  readonly isSimulated = false;

  private ws: WebSocket | null = null;
  private state: ConnectionState = 'disconnected';
  private devices: DeviceProfile[] = [];
  private config: MqttConfig;
  private onStateChange?: (state: ConnectionState, message?: string) => void;

  constructor(config: MqttConfig, onStateChange?: (state: ConnectionState, message?: string) => void) {
    this.config = config;
    this.onStateChange = onStateChange;
  }

  updateConfig(config: MqttConfig): void {
    this.config = config;
  }

  start(devices: DeviceProfile[], onSample: TelemetryListener): void {
    this.stop();
    this.devices = devices;
    if (!this.config.brokerUrl.trim()) {
      this.setState('error', 'Broker WebSocket URL is empty');
      return;
    }

    try {
      this.setState('connecting', `Connecting to ${this.config.brokerUrl}...`);
      const ws = new WebSocket(this.config.brokerUrl);
      this.ws = ws;

      ws.onopen = () => {
        this.setState('connected', `Connected to ${this.config.brokerUrl}`);
      };

      ws.onmessage = (event) => {
        const text = typeof event.data === 'string' ? event.data : '';
        const defaultId = this.devices[0]?.id ?? 'ESP32-PW01';
        const sample = parseEsp32Payload(text, defaultId);
        if (sample) onSample(sample);
      };

      ws.onerror = () => {
        this.setState('error', 'WebSocket connection failed (check broker URL / CORS / TLS)');
      };

      ws.onclose = () => {
        if (this.state !== 'error') {
          this.setState('disconnected', 'Disconnected from MQTT/WS endpoint');
        }
      };
    } catch (err) {
      this.setState('error', err instanceof Error ? err.message : 'Unable to initialize WebSocket');
    }
  }

  updateDevices(devices: DeviceProfile[]): void {
    this.devices = devices;
  }

  stop(): void {
    if (this.ws) {
      this.ws.onopen = null;
      this.ws.onmessage = null;
      this.ws.onerror = null;
      this.ws.onclose = null;
      try {
        this.ws.close();
      } catch {
        // Ignore close errors
      }
      this.ws = null;
    }
    this.setState('disconnected');
  }

  getConnectionState(): ConnectionState {
    return this.state;
  }

  private setState(state: ConnectionState, message?: string): void {
    this.state = state;
    this.onStateChange?.(state, message);
  }
}
