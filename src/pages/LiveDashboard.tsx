import React, { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, Terminal, WifiOff } from 'lucide-react';
import { usePowerWatch } from '../context/PowerWatchContext';
import { KpiCard } from '../components/KpiCard';
import { PqiGauge } from '../components/PqiGauge';
import { SeverityBadge } from '../components/SeverityBadge';
import { SimulatorBar } from '../components/SimulatorBar';
import {
  formatCurrency,
  formatDuration,
  formatNumber,
  formatShortDate,
  formatTime,
  formatWatts,
  getTimezoneLabel,
} from '../lib/utils/format';
import type { PageRoute, Severity } from '../types/power';

type ChartWindow = 'live' | '24h' | '7d';

interface LiveDashboardProps {
  onNavigate: (route: PageRoute) => void;
}

export const LiveDashboard: React.FC<LiveDashboardProps> = ({ onNavigate }) => {
  const {
    selectedDevice,
    readings,
    activeReading,
    activePqi,
    activeAlertsForDevice,
    events,
    settings,
    isSelectedDeviceOffline,
  } = usePowerWatch();

  const [chartWindow, setChartWindow] = useState<ChartWindow>('live');
  const { limits } = settings;

  const deviceReadings = useMemo(
    () => readings.filter((r) => r.deviceId === selectedDevice.id),
    [readings, selectedDevice.id]
  );

  // Energy over the past 24 hours from stored readings
  const energy24hKwh = useMemo(() => {
    const cutoff = Date.now() - 24 * 3600 * 1000;
    const sum = deviceReadings
      .filter((r) => r.timestamp >= cutoff)
      .reduce((acc, r) => acc + r.energyKwhDelta, 0);
    return sum;
  }, [deviceReadings]);

  // Individual parameter statuses
  const voltageStatus: Severity = useMemo(() => {
    if (isSelectedDeviceOffline || !activeReading) return 'offline';
    const v = activeReading.voltageV;
    if (v <= limits.outageVoltageThreshold || v < limits.voltageCritLow || v > limits.voltageCritHigh) return 'critical';
    if (v < limits.voltageWarnLow || v > limits.voltageWarnHigh) return 'warning';
    return 'normal';
  }, [activeReading, isSelectedDeviceOffline, limits]);

  const currentStatus: Severity = useMemo(() => {
    if (isSelectedDeviceOffline || !activeReading) return 'offline';
    const pct = selectedDevice.ratedCurrentA > 0 ? (activeReading.currentA / selectedDevice.ratedCurrentA) * 100 : 0;
    if (pct > limits.currentCritPct) return 'critical';
    if (pct > limits.currentWarnPct) return 'warning';
    return 'normal';
  }, [activeReading, isSelectedDeviceOffline, selectedDevice.ratedCurrentA, limits]);

  const freqStatus: Severity = useMemo(() => {
    if (isSelectedDeviceOffline || !activeReading) return 'offline';
    const f = activeReading.frequencyHz;
    if (f === 0 || f < limits.frequencyCritLow || f > limits.frequencyCritHigh) return 'critical';
    if (f < limits.frequencyWarnLow || f > limits.frequencyWarnHigh) return 'warning';
    return 'normal';
  }, [activeReading, isSelectedDeviceOffline, limits]);

  const powerStatus: Severity = useMemo(() => {
    if (isSelectedDeviceOffline || !activeReading) return 'offline';
    if (activeReading.voltageV <= limits.outageVoltageThreshold) return 'critical';
    if (activeAlertsForDevice.some((a) => a.type === 'abnormal_consumption')) return 'warning';
    if (currentStatus === 'critical') return 'critical';
    if (currentStatus === 'warning') return 'warning';
    return 'normal';
  }, [activeReading, isSelectedDeviceOffline, activeAlertsForDevice, currentStatus, limits]);

  // Waveform chart data across Live (last 35s), 24h, and 7d views
  const chartData = useMemo(() => {
    const now = Date.now();
    if (chartWindow === 'live') {
      const slice = deviceReadings.slice(-30);
      return slice.map((r, idx) => {
        const secsAgo = Math.max(0, Math.round((now - r.timestamp) / 1000));
        return {
          label: idx === slice.length - 1 ? 'Now' : `-${secsAgo}s`,
          voltage: r.voltageV,
          currentScaled: Number((r.currentA * 10).toFixed(2)),
          rawCurrent: r.currentA,
          powerW: r.powerW,
          ts: r.timestamp,
        };
      });
    }

    const cutoff = chartWindow === '24h' ? now - 24 * 3600 * 1000 : now - 7 * 24 * 3600 * 1000;
    const filtered = deviceReadings.filter((r) => r.timestamp >= cutoff);
    const maxPoints = 48;
    const step = Math.max(1, Math.floor(filtered.length / maxPoints));
    const sampled = filtered.filter((_, i) => i % step === 0 || i === filtered.length - 1);

    return sampled.map((r) => ({
      label: chartWindow === '24h' ? formatTime(r.timestamp, false) : formatShortDate(r.timestamp),
      voltage: r.voltageV,
      currentScaled: Number((r.currentA * 10).toFixed(2)),
      rawCurrent: r.currentA,
      powerW: r.powerW,
      ts: r.timestamp,
    }));
  }, [deviceReadings, chartWindow]);

  const recentEvents = useMemo(() => {
    const filtered = settings.showIgnoredNoiseInLog
      ? events
      : events.filter((e) => e.category !== 'filtered_noise');
    return filtered.slice(0, 6);
  }, [events, settings.showIgnoredNoiseInLog]);

  return (
    <div className="space-y-4">
      {/* Fault Simulator Control Bar */}
      <SimulatorBar />

      {/* Sensor Offline or Active Alert Banner */}
      {isSelectedDeviceOffline && (
        <div className="rounded-xl border border-slate-500/50 bg-slate-800/40 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <WifiOff className="w-5 h-5 text-slate-300 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-slate-100">
                Sensor offline — no data received from {selectedDevice.id}
              </p>
              <p className="text-xs text-slate-400">
                No telemetry arrived within {limits.offlineTimeoutSec}s. Check sensor power, Wi-Fi/MQTT bridge, or switch Simulator back to Normal.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('alerts')}
            className="rounded-lg border border-slate-500/50 bg-slate-700/40 hover:bg-slate-700/70 px-3 py-1.5 text-xs font-medium text-slate-100"
          >
            Inspect Alerts →
          </button>
        </div>
      )}

      {!isSelectedDeviceOffline && activeAlertsForDevice.length > 0 && (
        <div
          className={`rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${
            activeAlertsForDevice.some((a) => a.severity === 'critical')
              ? 'border-rose-500/50 bg-rose-500/10'
              : 'border-amber-500/45 bg-amber-500/10'
          }`}
        >
          <div className="flex items-start gap-3 min-w-0">
            <AlertTriangle
              className={`w-5 h-5 shrink-0 mt-0.5 ${
                activeAlertsForDevice.some((a) => a.severity === 'critical') ? 'text-rose-400' : 'text-amber-400'
              }`}
            />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-100">
                {activeAlertsForDevice.length} Active Alert{activeAlertsForDevice.length > 1 ? 's' : ''} on {selectedDevice.name}:{' '}
                {activeAlertsForDevice[0].title} ({formatDuration(activeAlertsForDevice[0].durationSec)})
              </p>
              <p className="text-xs text-slate-300 mt-0.5 line-clamp-2">
                Likely cause: {activeAlertsForDevice[0].likelyCause}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('alerts')}
            className="rounded-lg border border-white/15 bg-black/25 hover:bg-black/40 px-3 py-1.5 text-xs font-medium text-slate-100 whitespace-nowrap"
          >
            Open Alerts ({activeAlertsForDevice.length}) →
          </button>
        </div>
      )}

      {/* 5 KPI Cards Row (matches approved design) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <KpiCard
          label="Voltage (V)"
          value={isSelectedDeviceOffline || !activeReading ? '— V' : `${formatNumber(activeReading.voltageV, 1)} V`}
          subtitle={`Nominal: ${limits.voltageWarnLow}–${limits.voltageWarnHigh} V`}
          status={voltageStatus}
        />
        <KpiCard
          label="Current (A)"
          value={isSelectedDeviceOffline || !activeReading ? '— A' : `${formatNumber(activeReading.currentA, 1)} A`}
          subtitle={`Limit: ${selectedDevice.ratedCurrentA.toFixed(1)} A max`}
          status={currentStatus}
        />
        <KpiCard
          label="Power (W)"
          value={isSelectedDeviceOffline || !activeReading ? '— W' : `${formatWatts(activeReading.powerW)} W`}
          subtitle={`PF: ${activeReading ? activeReading.powerFactor.toFixed(2) : '—'} • ${selectedDevice.phaseLabel}`}
          status={powerStatus}
          accent="cyan"
        />
        <KpiCard
          label="Frequency (Hz)"
          value={isSelectedDeviceOffline || !activeReading ? '— Hz' : `${formatNumber(activeReading.frequencyHz, 2)} Hz`}
          subtitle={`Band: ${limits.frequencyWarnLow}–${limits.frequencyWarnHigh} Hz`}
          status={freqStatus}
        />
        <KpiCard
          label="Energy (kWh)"
          value={`${formatNumber(energy24hKwh, 2)} kWh`}
          subtitle={`Est. Cost: ${formatCurrency(energy24hKwh * settings.tariffPerKwh, settings.currencySymbol)}`}
          pillText="24H"
        />
      </div>

      {/* Middle 2-Column Row: Waveform Chart + PQI Radial Gauge */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Waveform Chart */}
        <section className="pw-card p-4 sm:p-5 lg:col-span-2 flex flex-col">
          <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-100">Power Quality &amp; Anomaly Waveform</h2>
              <p className="text-xs text-slate-400">
                {selectedDevice.dataSource === 'simulator' ? 'Simulated' : 'Live'} voltage (V) and current (A) telemetry stream
              </p>
            </div>
            <div className="inline-flex items-center rounded-lg border border-[#223044] bg-[#0e1520] p-0.5">
              {(
                [
                  { id: 'live', label: 'Live' },
                  { id: '24h', label: '24h History' },
                  { id: '7d', label: '7d Trend' },
                ] as { id: ChartWindow; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setChartWindow(tab.id)}
                  className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                    chartWindow === tab.id
                      ? 'bg-sky-400 text-slate-950 font-semibold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="h-[260px] sm:h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 10, right: 14, left: -12, bottom: 4 }}>
                <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#64748b', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={28}
                />
                <YAxis
                  domain={[0, 280]}
                  ticks={[0, 90, 180, 270]}
                  tick={{ fill: '#64748b', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0e1520',
                    borderColor: '#2b3a4f',
                    borderRadius: '0.5rem',
                    fontSize: '12px',
                    fontFamily: 'JetBrains Mono',
                  }}
                  formatter={(value, name, item) => {
                    const num = typeof value === 'number' ? value : Number(value ?? 0);
                    if (name === 'voltage') return [`${num.toFixed(1)} V`, 'Voltage'];
                    if (name === 'currentScaled') {
                      const payload = item?.payload as { rawCurrent?: number } | undefined;
                      return [`${(payload?.rawCurrent ?? num / 10).toFixed(2)} A`, 'Current'];
                    }
                    return [String(value ?? ''), String(name ?? '')];
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="voltage"
                  stroke="#38bdf8"
                  strokeWidth={2.2}
                  dot={chartWindow === 'live' ? { r: 2.5, fill: '#090e17', stroke: '#38bdf8', strokeWidth: 2 } : false}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="currentScaled"
                  stroke="#f59e0b"
                  strokeWidth={2.2}
                  dot={chartWindow === 'live' ? { r: 2.5, fill: '#090e17', stroke: '#f59e0b', strokeWidth: 2 } : false}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-3 pt-3 border-t border-[#1e293b] flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1.5 text-sky-400">
                <span className="w-2 h-2 rounded-full bg-sky-400" />
                Voltage (V)
              </span>
              <span className="inline-flex items-center gap-1.5 text-amber-400">
                <span className="w-2 h-2 rounded-full bg-amber-400" />
                Current (A × 10)
              </span>
            </div>
            <span className="text-slate-400">Pattern: {activePqi.patternNote}</span>
          </div>
        </section>

        {/* Power Quality Index Radial Gauge */}
        <section className="pw-card p-4 sm:p-5 flex flex-col justify-between">
          <PqiGauge pqi={activePqi} onInspect={() => onNavigate('power-quality')} />
          <div className="grid grid-cols-2 gap-2 pt-3 border-t border-[#1e293b] text-xs font-mono">
            <div className="rounded-lg bg-[#0d141f] px-2.5 py-1.5 flex items-center justify-between">
              <span className="text-slate-400">PF</span>
              <span className="text-slate-200 font-semibold">
                {activeReading && !isSelectedDeviceOffline ? activeReading.powerFactor.toFixed(2) : '—'}
              </span>
            </div>
            <div className="rounded-lg bg-[#0d141f] px-2.5 py-1.5 flex items-center justify-between">
              <span className="text-slate-400">Load</span>
              <span className="text-slate-200 font-semibold">
                {activeReading && !isSelectedDeviceOffline
                  ? `${Math.round((activeReading.currentA / selectedDevice.ratedCurrentA) * 100)}%`
                  : '—'}
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* Bottom Automatic Event & Fault Log */}
      <section className="pw-card overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#1e293b] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-sky-400" />
            <h2 className="text-sm sm:text-base font-semibold text-slate-100">Automatic Event &amp; Fault Log</h2>
          </div>
          <div className="flex items-center gap-3 text-xs font-mono text-slate-400">
            <span>Auto-logging enabled • {getTimezoneLabel()}</span>
            <button
              type="button"
              onClick={() => onNavigate('event-log')}
              className="text-sky-400 hover:text-sky-300 font-medium"
            >
              View All →
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#1e293b] text-[11px] font-mono uppercase tracking-wider text-slate-400 bg-[#0d141f]/60">
                <th className="py-2.5 px-4 sm:px-5 font-medium">Timestamp</th>
                <th className="py-2.5 px-3 font-medium">Severity</th>
                <th className="py-2.5 px-3 font-medium">Parameter</th>
                <th className="py-2.5 px-4 sm:px-5 font-medium">Detected Condition</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1a2433] text-xs font-mono">
              {recentEvents.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-slate-500">
                    No events recorded yet. Trigger a condition above to test detection logging.
                  </td>
                </tr>
              ) : (
                recentEvents.map((evt) => (
                  <tr key={evt.id} className="hover:bg-[#161f2c]/60 transition-colors">
                    <td className="py-3 px-4 sm:px-5 text-slate-400 whitespace-nowrap">
                      {formatTime(evt.timestamp)}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <SeverityBadge severity={evt.severity} />
                    </td>
                    <td className="py-3 px-3 text-slate-200 font-medium whitespace-nowrap">
                      {evt.parameter}
                    </td>
                    <td className="py-3 px-4 sm:px-5 text-slate-300 font-sans text-xs">
                      {evt.message}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
