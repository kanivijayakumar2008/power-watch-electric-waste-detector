import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Calendar, Download, Filter } from 'lucide-react';
import { usePowerWatch } from '../context/PowerWatchContext';
import { exportReadingsCsv } from '../lib/utils/csv';
import { formatCurrency, formatNumber, formatShortDate, formatTime, formatWatts } from '../lib/utils/format';

type RangeKey = '15m' | '1h' | '24h' | '7d' | 'all';
type MetricKey = 'powerW' | 'voltageV' | 'currentA' | 'frequencyHz' | 'powerFactor';

const METRICS: { key: MetricKey; label: string; unit: string; color: string }[] = [
  { key: 'powerW', label: 'Power (W)', unit: 'W', color: '#38bdf8' },
  { key: 'voltageV', label: 'Voltage (V)', unit: 'V', color: '#10b981' },
  { key: 'currentA', label: 'Current (A)', unit: 'A', color: '#f59e0b' },
  { key: 'frequencyHz', label: 'Frequency (Hz)', unit: 'Hz', color: '#a78bfa' },
  { key: 'powerFactor', label: 'Power Factor', unit: 'PF', color: '#22d3ee' },
];

export const HistoryAnalysis: React.FC = () => {
  const { devices, selectedDeviceId, readings, settings, notify } = usePowerWatch();
  const [range, setRange] = useState<RangeKey>('24h');
  const [deviceFilter, setDeviceFilter] = useState<string>(selectedDeviceId);
  const [metric, setMetric] = useState<MetricKey>('powerW');
  const [statusFilter, setStatusFilter] = useState<'all' | 'normal' | 'warning' | 'critical'>('all');

  const activeMetric = METRICS.find((m) => m.key === metric) ?? METRICS[0];

  const filteredReadings = useMemo(() => {
    const now = Date.now();
    const cutoff =
      range === '15m'
        ? now - 15 * 60 * 1000
        : range === '1h'
        ? now - 3600 * 1000
        : range === '24h'
        ? now - 24 * 3600 * 1000
        : range === '7d'
        ? now - 7 * 24 * 3600 * 1000
        : 0;

    return readings.filter((r) => {
      if (deviceFilter !== 'all' && r.deviceId !== deviceFilter) return false;
      if (r.timestamp < cutoff) return false;
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      return true;
    });
  }, [readings, deviceFilter, range, statusFilter]);

  const summary = useMemo(() => {
    if (filteredReadings.length === 0) {
      return { min: 0, max: 0, avg: 0, energyKwh: 0, cost: 0, abnormalThresholdW: 0 };
    }
    const vals = filteredReadings.map((r) => r[metric]);
    const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
    const avgPowerW = filteredReadings.reduce((a, r) => a + r.powerW, 0) / filteredReadings.length;
    const energyKwh = filteredReadings.reduce((a, r) => a + r.energyKwhDelta, 0);
    return {
      min: Math.min(...vals),
      max: Math.max(...vals),
      avg,
      energyKwh,
      cost: energyKwh * settings.tariffPerKwh,
      abnormalThresholdW: avgPowerW * (1 + settings.limits.abnormalConsumptionPct / 100),
    };
  }, [filteredReadings, metric, settings.tariffPerKwh, settings.limits.abnormalConsumptionPct]);

  const chartData = useMemo(() => {
    const maxPts = 80;
    const step = Math.max(1, Math.floor(filteredReadings.length / maxPts));
    return filteredReadings
      .filter((_, i) => i % step === 0 || i === filteredReadings.length - 1)
      .map((r) => ({
        label: range === '7d' || range === 'all' ? `${formatShortDate(r.timestamp)} ${formatTime(r.timestamp, false)}` : formatTime(r.timestamp, range === '15m'),
        value: r[metric],
        energyKwh: Number((r.energyKwhDelta * 1000).toFixed(3)), // Wh for bar legibility
        ts: r.timestamp,
      }));
  }, [filteredReadings, metric, range]);

  const energyByDevice = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of filteredReadings) {
      map.set(r.deviceId, (map.get(r.deviceId) ?? 0) + r.energyKwhDelta);
    }
    return devices.map((d) => ({
      device: d.id,
      name: d.name,
      kwh: Number((map.get(d.id) ?? 0).toFixed(3)),
    }));
  }, [filteredReadings, devices]);

  const handleExport = () => {
    const count = exportReadingsCsv(filteredReadings);
    notify(`Exported ${count} readings to CSV`, 'success');
  };

  return (
    <div className="space-y-4">
      {/* Filter Toolbar */}
      <div className="pw-card px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Filter className="w-4 h-4 text-slate-400 mr-1" />
          <div className="inline-flex items-center rounded-lg border border-[#253244] bg-[#0e1520] p-0.5">
            {(['15m', '1h', '24h', '7d', 'all'] as RangeKey[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setRange(key)}
                className={`rounded-md px-2.5 py-1 text-xs font-mono font-medium transition-colors ${
                  range === key ? 'bg-sky-400 text-slate-950 font-semibold' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {key.toUpperCase()}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter by device"
            value={deviceFilter}
            onChange={(e) => setDeviceFilter(e.target.value)}
            className="rounded-lg border border-[#253244] bg-[#151d29] px-2.5 py-1.5 text-xs font-mono text-slate-200"
          >
            <option value="all">All Devices</option>
            {devices.map((d) => (
              <option key={d.id} value={d.id}>
                {d.id} — {d.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'normal' | 'warning' | 'critical')}
            className="rounded-lg border border-[#253244] bg-[#151d29] px-2.5 py-1.5 text-xs text-slate-200"
          >
            <option value="all">All States</option>
            <option value="normal">Normal</option>
            <option value="warning">Warning</option>
            <option value="critical">Critical</option>
          </select>

          <select
            aria-label="Select chart metric"
            value={metric}
            onChange={(e) => setMetric(e.target.value as MetricKey)}
            className="rounded-lg border border-[#253244] bg-[#151d29] px-2.5 py-1.5 text-xs text-slate-200"
          >
            {METRICS.map((m) => (
              <option key={m.key} value={m.key}>
                {m.label}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={handleExport}
          className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 px-3 py-1.5 text-xs font-medium text-sky-300"
        >
          <Download className="w-3.5 h-3.5" />
          Export CSV ({filteredReadings.length})
        </button>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="pw-card p-4">
          <div className="text-[11px] uppercase tracking-wider text-slate-400">Samples</div>
          <div className="text-xl font-bold font-mono text-slate-100 mt-1">{filteredReadings.length.toLocaleString()}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">From IndexedDB</div>
        </div>
        <div className="pw-card p-4">
          <div className="text-[11px] uppercase tracking-wider text-slate-400">Average</div>
          <div className="text-xl font-bold font-mono text-sky-400 mt-1">
            {metric === 'powerW' ? `${formatWatts(summary.avg)} W` : `${formatNumber(summary.avg, metric === 'powerFactor' || metric === 'frequencyHz' ? 2 : 1)} ${activeMetric.unit}`}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">{activeMetric.label}</div>
        </div>
        <div className="pw-card p-4">
          <div className="text-[11px] uppercase tracking-wider text-slate-400">Min / Max</div>
          <div className="text-lg font-bold font-mono text-slate-100 mt-1 truncate">
            {formatNumber(summary.min, metric === 'powerW' ? 0 : 2)} / {formatNumber(summary.max, metric === 'powerW' ? 0 : 2)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">{activeMetric.unit} range</div>
        </div>
        <div className="pw-card p-4">
          <div className="text-[11px] uppercase tracking-wider text-slate-400">Total Energy</div>
          <div className="text-xl font-bold font-mono text-emerald-400 mt-1">{formatNumber(summary.energyKwh, 2)} kWh</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Integrated V×I×PF·dt</div>
        </div>
        <div className="pw-card p-4">
          <div className="text-[11px] uppercase tracking-wider text-slate-400">Est. Cost</div>
          <div className="text-xl font-bold font-mono text-amber-300 mt-1">
            {formatCurrency(summary.cost, settings.currencySymbol)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            @ {settings.currencySymbol}{settings.tariffPerKwh.toFixed(2)}/kWh
          </div>
        </div>
      </div>

      {/* Main Trend Chart */}
      <section className="pw-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-100 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-sky-400" />
              {activeMetric.label} Historical Trend ({range.toUpperCase()})
            </h2>
            <p className="text-xs text-slate-400">
              Includes simulated seeded baseline &amp; live recorded telemetry •{' '}
              {metric === 'powerW' &&
                `Abnormal threshold line at +${settings.limits.abnormalConsumptionPct}% (${formatWatts(summary.abnormalThresholdW)} W)`}
            </p>
          </div>
          <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/30">
            SIMULATED TAG PRESERVED
          </span>
        </div>

        <div className="h-[290px]">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 10, right: 16, left: -6, bottom: 4 }}>
              <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="label" tick={{ fill: '#64748b', fontSize: 10, fontFamily: 'JetBrains Mono' }} minTickGap={34} />
              <YAxis tick={{ fill: '#64748b', fontSize: 10, fontFamily: 'JetBrains Mono' }} />
              <Tooltip
                contentStyle={{ backgroundColor: '#0e1520', borderColor: '#2b3a4f', borderRadius: '0.5rem', fontSize: '12px', fontFamily: 'JetBrains Mono' }}
              />
              {metric === 'powerW' && summary.abnormalThresholdW > 0 && (
                <ReferenceLine
                  y={summary.abnormalThresholdW}
                  stroke="#f59e0b"
                  strokeDasharray="4 4"
                  label={{ value: `+${settings.limits.abnormalConsumptionPct}% avg`, fill: '#f59e0b', fontSize: 10, position: 'insideTopRight' }}
                />
              )}
              <Line
                type="monotone"
                dataKey="value"
                name={activeMetric.label}
                stroke={activeMetric.color}
                strokeWidth={2}
                dot={false}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Energy Comparison by Device */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="pw-card p-5">
          <h3 className="text-sm font-semibold text-slate-100 mb-1">Energy Consumption by Device (kWh)</h3>
          <p className="text-xs text-slate-400 mb-4">Filtered window comparison across all configured ESP32 nodes</p>
          <div className="h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={energyByDevice} margin={{ top: 8, right: 12, left: -10, bottom: 0 }}>
                <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="device" tick={{ fill: '#94a3b8', fontSize: 11, fontFamily: 'JetBrains Mono' }} />
                <YAxis tick={{ fill: '#64748b', fontSize: 11, fontFamily: 'JetBrains Mono' }} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0e1520', borderColor: '#2b3a4f', borderRadius: '0.5rem', fontSize: '12px', fontFamily: 'JetBrains Mono' }}
                />
                <Bar dataKey="kwh" name="Energy (kWh)" fill="#38bdf8" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="pw-card p-5 overflow-hidden flex flex-col">
          <h3 className="text-sm font-semibold text-slate-100 mb-1">Recent Filtered Readings</h3>
          <p className="text-xs text-slate-400 mb-3">Latest 10 matching samples (full dataset included in CSV export)</p>
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse text-xs font-mono">
              <thead>
                <tr className="border-b border-[#1e293b] text-[10px] uppercase text-slate-400">
                  <th className="py-2 pr-3">Time</th>
                  <th className="py-2 px-2">V</th>
                  <th className="py-2 px-2">A</th>
                  <th className="py-2 px-2">PF</th>
                  <th className="py-2 px-2">W</th>
                  <th className="py-2 pl-2">Hz</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1a2433]">
                {filteredReadings.slice(-10).reverse().map((r) => (
                  <tr key={r.id}>
                    <td className="py-1.5 pr-3 text-slate-400 whitespace-nowrap">{formatTime(r.timestamp)}</td>
                    <td className="py-1.5 px-2 text-slate-200">{r.voltageV.toFixed(1)}</td>
                    <td className="py-1.5 px-2 text-slate-200">{r.currentA.toFixed(2)}</td>
                    <td className="py-1.5 px-2 text-slate-200">{r.powerFactor.toFixed(2)}</td>
                    <td className="py-1.5 px-2 text-sky-400">{formatWatts(r.powerW)}</td>
                    <td className="py-1.5 pl-2 text-emerald-400">{r.frequencyHz.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
};
