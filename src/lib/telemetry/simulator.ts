import type { DeviceProfile, RawTelemetrySample, SimulationMode } from '../../types/power';
import type { ConnectionState, TelemetryDataSource, TelemetryListener } from './types';

function randRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

/**
 * Software telemetry simulator emulating an ESP32 + PZEM-004T v3 sensor node.
 * Emits voltage (V), current (A), power factor (PF), and frequency (Hz) every 1 second.
 * Power (W) and energy (kWh) are computed downstream from these raw readings.
 */
export class SimulatorDataSource implements TelemetryDataSource {
  readonly kind = 'simulator' as const;
  readonly label = 'Simulator (PZEM-004T Emulation)';
  readonly isSimulated = true;

  private timer: ReturnType<typeof setInterval> | null = null;
  private devices: DeviceProfile[] = [];
  private listener: TelemetryListener | null = null;
  private modes = new Map<string, SimulationMode>();
  private pendingNoise = new Set<string>();
  private tickCount = 0;

  start(devices: DeviceProfile[], onSample: TelemetryListener): void {
    this.stop();
    this.devices = devices;
    this.listener = onSample;
    this.timer = setInterval(() => this.emitTick(), 1000);
  }

  updateDevices(devices: DeviceProfile[]): void {
    this.devices = devices;
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  getConnectionState(): ConnectionState {
    return this.timer ? 'connected' : 'disconnected';
  }

  setSimulationMode(deviceId: string, mode: SimulationMode): void {
    this.modes.set(deviceId, mode);
  }

  getSimulationMode(deviceId: string): SimulationMode {
    return this.modes.get(deviceId) ?? 'normal';
  }

  /** Queues a single-sample noisy voltage spike to demonstrate smart alert debounce filtering. */
  injectNoiseSpike(deviceId: string): void {
    this.pendingNoise.add(deviceId);
  }

  private emitTick(): void {
    if (!this.listener) return;
    this.tickCount += 1;
    const now = Date.now();

    for (const device of this.devices) {
      if (!device.enabled || device.dataSource !== 'simulator') continue;

      const mode = this.modes.get(device.id) ?? 'normal';
      // Sensor offline simulates silence — emit nothing so timeout detector fires
      if (mode === 'sensor_offline') continue;

      const baseCurrent =
        device.nominalPowerW > 0
          ? device.nominalPowerW / (device.nominalVoltageV * 0.97)
          : device.ratedCurrentA * 0.6;

      let voltageV = device.nominalVoltageV + Math.sin(this.tickCount * 0.4) * 1.1 + randRange(-0.8, 0.8);
      let currentA = baseCurrent + Math.cos(this.tickCount * 0.35) * 0.28 + randRange(-0.22, 0.22);
      let powerFactor = 0.97 + randRange(-0.015, 0.015);
      let frequencyHz = 50.0 + Math.sin(this.tickCount * 0.25) * 0.02 + randRange(-0.015, 0.015);

      switch (mode) {
        case 'overvoltage':
          voltageV = randRange(255.0, 261.5);
          currentA = baseCurrent * randRange(1.02, 1.09);
          powerFactor = randRange(0.92, 0.96);
          break;
        case 'undervoltage':
          voltageV = randRange(198.5, 205.5);
          currentA = baseCurrent * randRange(1.08, 1.18);
          powerFactor = randRange(0.86, 0.92);
          break;
        case 'overload':
          voltageV = device.nominalVoltageV - randRange(4.0, 7.5);
          currentA = device.ratedCurrentA * randRange(1.08, 1.24);
          powerFactor = randRange(0.84, 0.9);
          frequencyHz = 49.91 + randRange(-0.03, 0.03);
          break;
        case 'freq_drift':
          // Oscillates outside critical frequency band to clearly show drift & alert
          frequencyHz = this.tickCount % 16 < 8 ? randRange(49.25, 49.45) : randRange(50.56, 50.72);
          powerFactor = randRange(0.9, 0.95);
          break;
        case 'outage':
          voltageV = randRange(0.0, 1.8);
          currentA = 0;
          powerFactor = 0;
          frequencyHz = 0;
          break;
        case 'abnormal_usage':
          // ~45% above normal baseline while staying below breaker overload when possible
          currentA = Math.min(device.ratedCurrentA * 0.96, baseCurrent * randRange(1.42, 1.56));
          powerFactor = randRange(0.95, 0.98);
          break;
        case 'normal':
        default:
          break;
      }

      // Single-sample noisy spike for demonstrating debounce noise filter
      if (this.pendingNoise.has(device.id)) {
        this.pendingNoise.delete(device.id);
        voltageV = 259.4;
      }

      const sample: RawTelemetrySample = {
        deviceId: device.id,
        timestamp: now,
        voltageV: Number(Math.max(0, voltageV).toFixed(2)),
        currentA: Number(Math.max(0, currentA).toFixed(2)),
        powerFactor: Number(Math.max(0, Math.min(1, powerFactor)).toFixed(3)),
        frequencyHz: Number(Math.max(0, frequencyHz).toFixed(3)),
        latencyMs: Math.round(randRange(9, 18)),
        simulated: true,
        sourceLabel: this.label,
      };

      this.listener(sample);
    }
  }
}
