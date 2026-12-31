# PowerWatch Detector

A real-time electrical power quality monitoring, fault detection, and telemetry web application built with **React, Vite, TypeScript, Tailwind CSS, Recharts, and IndexedDB**.

> **Simulated Sensor Data Notice:** This application uses **simulated sensor data** by default. All live telemetry readings (voltage, current, power factor, frequency, and seeded 24h/7d history) are generated locally by the built-in simulator emulating ESP32 + PZEM-004T v3 nodes. Every screen clearly labels simulated readings as `SIMULATED` / `DEMO DATA`. No real hardware, backend, or credentials are required to run it.

## Features

- **6 Integrated Screens Sharing One Live Data Store (IndexedDB)**:
  1. **Live Dashboard** — Real-time KPI cards (Voltage, Current, Power `V×I×PF`, Frequency, 24h Energy + Cost), Fault Simulator bar, Live / 24h / 7d waveform chart, Power Quality Index radial gauge, and automatic event log.
  2. **Power Quality** — Weighted PQI breakdown (Voltage 35%, PF 25%, Frequency 20%, Load 20%), voltage deviation chart with warning/critical reference bands, grid frequency drift chart, power factor trend, and multi-device comparison table.
  3. **Alerts** — Active alert cards with start time, live duration, peak reading, plain-language likely cause & recommended action, acknowledge button, alert sound mute/test chime, resolved alert history, filters, and CSV export.
  4. **History & Analysis** — Range filters (`15m`, `1h`, `24h`, `7d`, `All`), device/state/metric selectors, min/avg/max/kWh/cost stats, abnormal-consumption baseline line, device energy comparison bar chart, and CSV export.
  5. **Event Log** — Automatic audit trail of alert onset, resolution, filtered one-off noise glitches, simulation actions, device updates, and settings changes with search, category/severity/device filters, and CSV export.
  6. **Devices & Settings** — Multi-device registry (add/edit/delete/switch source between Simulator and MQTT/WS), editable thresholds, tariff/currency, alert sound volume/mute, MQTT over WebSocket configuration, IndexedDB counts, and data reset controls.

- **Smart Alert Engine (`src/lib/engine/detection.ts`)**:
  - `P = V × I × PF` and energy integration into `kWh` over elapsed time
  - **Voltage**: Warning outside `216–244 V`, Critical outside `207–253 V`
  - **Frequency**: Warning outside `49.9–50.05 Hz`, Critical outside `49.5–50.5 Hz`
  - **Current**: Warning above `80%` of rated current, Critical above `100%`
  - **Outage**: Voltage near `0 V` (≤ `10 V`), or **Sensor offline** if no data arrives within `5 s`
  - **Abnormal consumption**: `30%` above rolling recent average power
  - **Noise filter**: Debounces one-off glitches (requires `2` consecutive samples by default)
  - **Deduplication**: Updates active alert peak/duration instead of creating duplicates
  - Records start time, end time, duration, and plain-language likely cause
  - System status always displays the most severe active alert

- **Decoupled Hardware & Storage Architecture**:
  - **Data Source**: `src/lib/telemetry/types.ts` (`TelemetryDataSource`) implemented by `SimulatorDataSource` and `MqttWebSocketDataSource`
  - **Persistence**: `src/lib/storage/repository.ts` (`StorageRepository`) implemented by `IndexedDbRepository` (ready to swap for Supabase, Firebase, InfluxDB, or REST API)

## ESP32 + PZEM-004T MQTT/WebSocket JSON Format

```json
{
  "deviceId": "ESP32-PW01",
  "voltage": 230.4,
  "current": 14.2,
  "powerFactor": 0.98,
  "frequency": 50.02,
  "timestamp": 1735689600000
}
```

## Run Locally

```bash
npm install
npm run test       # Run detection engine unit tests (Vitest)
npm run build      # Type-check & production build
npm run dev        # Start local dev server (http://localhost:5173)
```
