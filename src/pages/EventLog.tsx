import React, { useMemo, useState } from 'react';
import { Download, Search, Terminal, Trash2 } from 'lucide-react';
import { usePowerWatch } from '../context/PowerWatchContext';
import { SeverityBadge } from '../components/SeverityBadge';
import { exportEventsCsv } from '../lib/utils/csv';
import { formatDateTime, getTimezoneLabel } from '../lib/utils/format';
import type { EventCategory, Severity } from '../types/power';

export const EventLog: React.FC = () => {
  const { events, devices, clearEvents, settings, updateSettings, notify } = usePowerWatch();
  const [query, setQuery] = useState('');
  const [severityFilter, setSeverityFilter] = useState<'all' | Severity>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | EventCategory>('all');
  const [deviceFilter, setDeviceFilter] = useState<string>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return events.filter((e) => {
      if (!settings.showIgnoredNoiseInLog && e.category === 'filtered_noise') return false;
      if (severityFilter !== 'all' && e.severity !== severityFilter) return false;
      if (categoryFilter !== 'all' && e.category !== categoryFilter) return false;
      if (deviceFilter !== 'all' && e.deviceId !== deviceFilter) return false;
      if (q) {
        const hay = `${e.deviceId} ${e.deviceName} ${e.parameter} ${e.message} ${e.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [events, query, severityFilter, categoryFilter, deviceFilter, settings.showIgnoredNoiseInLog]);

  const handleExport = () => {
    const count = exportEventsCsv(filtered);
    notify(`Exported ${count} event log entries to CSV`, 'success');
  };

  return (
    <div className="space-y-4">
      {/* Controls */}
      <div className="pw-card px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
          <div className="relative flex-1 max-w-xs">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search events, faults, devices..."
              className="w-full rounded-lg border border-[#253244] bg-[#0e1520] pl-8 pr-3 py-1.5 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-sky-500/60"
            />
          </div>

          <select
            aria-label="Filter by severity"
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value as 'all' | Severity)}
            className="rounded-lg border border-[#253244] bg-[#151d29] px-2.5 py-1.5 text-xs text-slate-200"
          >
            <option value="all">All Severities</option>
            <option value="normal">Normal</option>
            <option value="warning">Warning</option>
            <option value="critical">Critical</option>
            <option value="offline">Offline</option>
          </select>

          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'all' | EventCategory)}
            className="rounded-lg border border-[#253244] bg-[#151d29] px-2.5 py-1.5 text-xs text-slate-200"
          >
            <option value="all">All Categories</option>
            <option value="alert">Alerts</option>
            <option value="filtered_noise">Filtered Noise</option>
            <option value="simulation">Simulation</option>
            <option value="telemetry">Telemetry</option>
            <option value="device">Devices</option>
            <option value="settings">Settings</option>
            <option value="system">System</option>
          </select>

          <select
            aria-label="Filter by device"
            value={deviceFilter}
            onChange={(e) => setDeviceFilter(e.target.value)}
            className="rounded-lg border border-[#253244] bg-[#151d29] px-2.5 py-1.5 text-xs font-mono text-slate-200"
          >
            <option value="all">All Devices</option>
            {devices.map((d) => (
              <option key={d.id} value={d.id}>
                {d.id}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer select-none mr-1">
            <input
              type="checkbox"
              checked={settings.showIgnoredNoiseInLog}
              onChange={(e) =>
                void updateSettings((prev) => ({ ...prev, showIgnoredNoiseInLog: e.target.checked }))
              }
              className="rounded border-[#334663] bg-[#0e1520] text-sky-500"
            />
            Show filtered noise
          </label>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 px-3 py-1.5 text-xs font-medium text-sky-300"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => void clearEvents()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/10 hover:bg-rose-500/20 px-3 py-1.5 text-xs font-medium text-rose-300"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear Log
          </button>
        </div>
      </div>

      {/* Automatic Event Log Table */}
      <section className="pw-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#1e293b] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-sky-400" />
            <h2 className="text-base font-semibold text-slate-100">
              Automatic Event &amp; Fault Log ({filtered.length})
            </h2>
          </div>
          <span className="text-xs font-mono text-slate-400">
            Auto-logging enabled • {getTimezoneLabel()}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#1e293b] text-[11px] font-mono uppercase tracking-wider text-slate-400 bg-[#0d141f]/60">
                <th className="py-2.5 px-4 font-medium">Timestamp</th>
                <th className="py-2.5 px-3 font-medium">Severity</th>
                <th className="py-2.5 px-3 font-medium">Category</th>
                <th className="py-2.5 px-3 font-medium">Device</th>
                <th className="py-2.5 px-3 font-medium">Parameter</th>
                <th className="py-2.5 px-4 font-medium">Detected Condition</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1a2433] text-xs font-mono">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500 font-sans">
                    No event entries match the current filters.
                  </td>
                </tr>
              ) : (
                filtered.map((evt) => (
                  <tr key={evt.id} className="hover:bg-[#161f2c]/60">
                    <td className="py-3 px-4 text-slate-400 whitespace-nowrap">{formatDateTime(evt.timestamp)}</td>
                    <td className="py-3 px-3 whitespace-nowrap"><SeverityBadge severity={evt.severity} /></td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className="rounded bg-[#1a2433] px-2 py-0.5 text-[10px] text-slate-300 uppercase">
                        {evt.category.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-slate-300 whitespace-nowrap">{evt.deviceId}</td>
                    <td className="py-3 px-3 text-slate-200 whitespace-nowrap">{evt.parameter}</td>
                    <td className="py-3 px-4 font-sans text-slate-300 min-w-[260px]">
                      {evt.message}
                      {evt.simulated && (
                        <span className="ml-2 inline-block text-[9px] font-mono px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/25">
                          SIM
                        </span>
                      )}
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
