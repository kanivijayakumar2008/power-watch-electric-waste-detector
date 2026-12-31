import React, { useMemo } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, Cpu, Gauge } from 'lucide-react';
import { usePowerWatch } from '../context/PowerWatchContext';
import { SimulatorBar } from '../components/SimulatorBar';
import { SeverityBadge } from '../components/SeverityBadge';
import { computePqi } from '../lib/engine/detection';
import { formatNumber, formatTime, formatWatts } from '../lib/utils/format';

export const PowerQuality: React.FC = () => {
  const {
    devices,
    selectedDevice,
    selectDevice,
    readings,
    latestByDevice,
    activeReading,
    activePqi,
    settings,
    isSelectedDeviceOffline,
  } = usePowerWatch();
  const { limits } = settings;

  const recentSamples = useMemo(() => {
    const dev = readings.filter((r) => r.deviceId === selectedDevice.id).slice(-40);
    return dev.map((r) => ({
      time: formatTime(r.timestamp),
      voltage: r.voltageV,
      frequency: r.frequencyHz,
      pf: Number((r.powerFactor * 100).toFixed(1)),
      powerFactor: r.powerFactor,
      current: r.currentA,
      powerW: r.powerW,
    }));
  }, [readings, selectedDevice.id]);

  const stats = useMemo(() => {
    if (recentSamples.length === 0) {
      return { vMin: 0, vMax: 0, vAvg: 0, fMin: 0, fMax: 0, pfAvg: 0, loadPct: 0 };
    }
    const vs = recentSamples.map((s) => s.voltage);
    const fs = recentSamples.map((s) => s.frequency);
    const pfs = recentSamples.map((s) => s.powerFactor);
    const avg = (arr: number[]) => arr.reduce((a, b) => a + b, 0) / arr.length;
    return {
      vMin: Math.min(...vs),
      vMax: Math.max(...vs),
      vAvg: avg(vs),
      fMin: Math.min(...fs),
      fMax: Math.max(...fs),
      pfAvg: avg(pfs),
      loadPct: activeReading ? (activeReading.currentA / selectedDevice.ratedCurrentA) * 100 : 0,
    };
  }, [recentSamples, activeReading, selectedDevice.ratedCurrentA]);

  const scoreBars = [
    { label: 'Voltage Stability', score: activePqi.voltageScore, weight: '35%', note: `${limits.voltageWarnLow}–${limits.voltageWarnHigh} V ideal` },
    { label: 'Power Factor Quality', score: activePqi.powerFactorScore, weight: '25%', note: 'Target ≥ 0.95 PF' },
    { label: 'Frequency Regulation', score: activePqi.frequencyScore, weight: '20%', note: `${limits.frequencyWarnLow}–${limits.frequencyWarnHigh} Hz ideal` },
    { label: 'Current Load Headroom', score: activePqi.loadScore, weight: '20%', note: `Rated ${selectedDevice.ratedCurrentA} A max` },
  ];

  const barColor = (score: number) =>
    score >= 85 ? 'bg-emerald-400' : score >= 65 ? 'bg-amber-400' : 'bg-rose-400';

  return (
    <div className="space-y-4">
      <SimulatorBar />

      {/* Header Breakdown Card */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <section className="pw-card p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <Gauge className="w-4 h-4 text-sky-400" />
              <h2 className="text-base font-semibold text-slate-100">Power Quality Index</h2>
            </div>
            <SeverityBadge
              severity={
                activePqi.label === 'OFFLINE'
                  ? 'offline'
                  : activePqi.label === 'CRITICAL' || activePqi.label === 'OUTAGE'
                  ? 'critical'
                  : activePqi.label === 'WARNING'
                  ? 'warning'
                  : 'normal'
              }
            />
          </div>
          <div className="my-2">
            <div className="text-5xl font-bold font-mono tabular-nums text-slate-100">
              {activePqi.total}%
            </div>
            <p className="text-xs text-slate-400 mt-2">{activePqi.patternNote}</p>
          </div>
          <div className="grid grid-cols-3 gap-2 pt-4 mt-4 border-t border-[#1e293b] text-xs font-mono">
            <div>
              <div className="text-slate-500">V Avg</div>
              <div className="text-slate-200 font-semibold">{formatNumber(stats.vAvg, 1)} V</div>
            </div>
            <div>
              <div className="text-slate-500">PF Avg</div>
              <div className="text-slate-200 font-semibold">{formatNumber(stats.pfAvg, 2)}</div>
            </div>
            <div>
              <div className="text-slate-500">Load</div>
              <div className="text-slate-200 font-semibold">{formatNumber(stats.loadPct, 0)}%</div>
            </div>
          </div>
        </section>

        <section className="pw-card p-5 lg:col-span-2">
          <div className="flex items-center gap-2 mb-4">
            <Activity className="w-4 h-4 text-emerald-400" />
            <h2 className="text-base font-semibold text-slate-100">Weighted Quality Score Breakdown</h2>
          </div>
          <div className="space-y-4">
            {scoreBars.map((bar) => (
              <div key={bar.label} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-200">
                    {bar.label}{' '}
                    <span className="text-slate-500 font-mono">({bar.weight} weight)</span>
                  </span>
                  <div className="flex items-center gap-3 font-mono">
                    <span className="text-slate-400 hidden sm:inline">{bar.note}</span>
                    <span className="text-slate-100 font-semibold w-10 text-right">{bar.score}%</span>
                  </div>
                </div>
                <div className="h-2.5 w-full rounded-full bg-[#1a2433] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${barColor(bar.score)}`}
                    style={{ width: `${Math.max(0, Math.min(100, bar.score))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 pt-3 border-t border-[#1e293b] text-xs text-slate-400 font-mono">
            Formula: P = V × I × PF ={' '}
            <span className="text-sky-400">
              {activeReading && !isSelectedDeviceOffline
                ? `${activeReading.voltageV.toFixed(1)} × ${activeReading.currentA.toFixed(2)} × ${activeReading.powerFactor.toFixed(2)} = ${formatWatts(activeReading.powerW)} W`
                : 'waiting for active reading'}
            </span>
          </div>
        </section>
      </div>

      {/* Voltage Band + Frequency Drift Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="pw-card p-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-100">Voltage Deviation &amp; Threshold Bands</h3>
              <p className="text-xs text-slate-400">
                Warning: {limits.voltageWarnLow}–{limits.voltageWarnHigh} V • Critical: {limits.voltageCritLow}–{limits.voltageCritHigh} V
              </p>
            </div>
            <span className="text-xs font-mono text-slate-400">
              {formatNumber(stats.vMin, 1)}–{formatNumber(stats.vMax, 1)} V
            </span>
          </div>
          <div className="h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={recentSamples} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="time" tick={{ fill: '#64748b', fontSize: 10, fontFamily: 'JetBrains Mono' }} minTickGap={30} />
                <YAxis domain={[190, 270]} tick={{ fill: '#64748b', fontSize: 10, fontFamily: 'JetBrains Mono' }} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0e1520', borderColor: '#2b3a4f', borderRadius: '0.5rem', fontSize: '12px', fontFamily: 'JetBrains Mono' }}
                />
                <ReferenceLine y={limits.voltageCritHigh} stroke="#ef4444" strokeDasharray="4 4" />
                <ReferenceLine y={limits.voltageWarnHigh} stroke="#f59e0b" strokeDasharray="3 3" />
                <ReferenceLine y={limits.voltageWarnLow} stroke="#f59e0b" strokeDasharray="3 3" />
                <ReferenceLine y={limits.voltageCritLow} stroke="#ef4444" strokeDasharray="4 4" />
                <Line type="monotone" dataKey="voltage" name="Voltage (V)" stroke="#38bdf8" strokeWidth={2.2} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="pw-card p-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-100">Grid Frequency Drift (Hz)</h3>
              <p className="text-xs text-slate-400">
                Warning: {limits.frequencyWarnLow}–{limits.frequencyWarnHigh} Hz • Critical: {limits.frequencyCritLow}–{limits.frequencyCritHigh} Hz
              </p>
            </div>
            <span className="text-xs font-mono text-slate-400">
              {formatNumber(stats.fMin, 2)}–{formatNumber(stats.fMax, 2)} Hz
            </span>
          </div>
          <div className="h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={recentSamples} margin={{ top: 8, right: 12, left: -10, bottom: 0 }}>
                <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="time" tick={{ fill: '#64748b', fontSize: 10, fontFamily: 'JetBrains Mono' }} minTickGap={30} />
                <YAxis domain={[49.1, 50.9]} tick={{ fill: '#64748b', fontSize: 10, fontFamily: 'JetBrains Mono' }} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0e1520', borderColor: '#2b3a4f', borderRadius: '0.5rem', fontSize: '12px', fontFamily: 'JetBrains Mono' }}
                />
                <ReferenceLine y={limits.frequencyCritHigh} stroke="#ef4444" strokeDasharray="4 4" />
                <ReferenceLine y={limits.frequencyWarnHigh} stroke="#f59e0b" strokeDasharray="3 3" />
                <ReferenceLine y={limits.frequencyWarnLow} stroke="#f59e0b" strokeDasharray="3 3" />
                <ReferenceLine y={limits.frequencyCritLow} stroke="#ef4444" strokeDasharray="4 4" />
                <Line type="monotone" dataKey="frequency" name="Frequency (Hz)" stroke="#10b981" strokeWidth={2.2} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Power Factor Area Chart */}
      <section className="pw-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-100">Power Factor Efficiency Trend (%)</h3>
            <p className="text-xs text-slate-400">Measures how effectively apparent power converts into real work (100% = PF 1.00)</p>
          </div>
          <span className="text-xs font-mono text-emerald-400">
            Current PF: {activeReading && !isSelectedDeviceOffline ? activeReading.powerFactor.toFixed(3) : '—'}
          </span>
        </div>
        <div className="h-[200px]">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={recentSamples} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
              <defs>
                <linearGradient id="pfFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="time" tick={{ fill: '#64748b', fontSize: 10, fontFamily: 'JetBrains Mono' }} minTickGap={30} />
              <YAxis domain={[0, 100]} tick={{ fill: '#64748b', fontSize: 10, fontFamily: 'JetBrains Mono' }} />
              <Tooltip
                contentStyle={{ backgroundColor: '#0e1520', borderColor: '#2b3a4f', borderRadius: '0.5rem', fontSize: '12px', fontFamily: 'JetBrains Mono' }}
              />
              <Area type="monotone" dataKey="pf" name="Power Factor (%)" stroke="#10b981" fill="url(#pfFill)" strokeWidth={2} isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Multi-Circuit / Multi-Device Comparison Table */}
      <section className="pw-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#1e293b] flex items-center gap-2">
          <Cpu className="w-4 h-4 text-sky-400" />
          <h3 className="text-sm font-semibold text-slate-100">All Monitored Circuits &amp; Devices</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#1e293b] text-[11px] font-mono uppercase tracking-wider text-slate-400 bg-[#0d141f]/60">
                <th className="py-2.5 px-5 font-medium">Device</th>
                <th className="py-2.5 px-3 font-medium">Source</th>
                <th className="py-2.5 px-3 font-medium">Voltage</th>
                <th className="py-2.5 px-3 font-medium">Current / Rated</th>
                <th className="py-2.5 px-3 font-medium">Power</th>
                <th className="py-2.5 px-3 font-medium">PF</th>
                <th className="py-2.5 px-3 font-medium">PQI</th>
                <th className="py-2.5 px-5 font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1a2433] text-xs font-mono">
              {devices.map((dev) => {
                const r = latestByDevice[dev.id];
                const pqi = r
                  ? computePqi(r.voltageV, r.currentA, r.powerFactor, r.frequencyHz, dev.ratedCurrentA, limits)
                  : null;
                const active = dev.id === selectedDevice.id;
                return (
                  <tr key={dev.id} className={`${active ? 'bg-sky-500/5' : 'hover:bg-[#161f2c]/60'}`}>
                    <td className="py-3 px-5">
                      <div className="text-slate-100 font-semibold">{dev.id}</div>
                      <div className="text-slate-400 font-sans text-[11px]">{dev.name} • {dev.location}</div>
                    </td>
                    <td className="py-3 px-3 text-amber-300">{dev.dataSource === 'simulator' ? 'SIMULATED' : 'MQTT/WS'}</td>
                    <td className="py-3 px-3 text-slate-200">{r ? `${r.voltageV.toFixed(1)} V` : '—'}</td>
                    <td className="py-3 px-3 text-slate-200">
                      {r ? `${r.currentA.toFixed(1)} / ${dev.ratedCurrentA} A` : `— / ${dev.ratedCurrentA} A`}
                    </td>
                    <td className="py-3 px-3 text-sky-400">{r ? `${formatWatts(r.powerW)} W` : '—'}</td>
                    <td className="py-3 px-3 text-slate-200">{r ? r.powerFactor.toFixed(2) : '—'}</td>
                    <td className="py-3 px-3">
                      <span className={pqi && pqi.total >= 80 ? 'text-emerald-400' : pqi && pqi.total >= 55 ? 'text-amber-400' : 'text-rose-400'}>
                        {pqi ? `${pqi.total}%` : '—'}
                      </span>
                    </td>
                    <td className="py-3 px-5">
                      <button
                        type="button"
                        onClick={() => selectDevice(dev.id)}
                        className={`rounded-md border px-2.5 py-1 text-[11px] font-sans font-medium ${
                          active
                            ? 'border-sky-500/50 bg-sky-500/15 text-sky-300'
                            : 'border-[#2b3a4f] bg-[#161f2c] text-slate-300 hover:border-sky-500/40'
                        }`}
                      >
                        {active ? 'Inspecting' : 'Inspect'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
