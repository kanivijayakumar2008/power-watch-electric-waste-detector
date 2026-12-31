import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCheck,
  CheckCircle2,
  Download,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { usePowerWatch } from '../context/PowerWatchContext';
import { SeverityBadge } from '../components/SeverityBadge';
import { SimulatorBar } from '../components/SimulatorBar';
import { exportAlertsCsv } from '../lib/utils/csv';
import { formatDateTime, formatDuration, formatTime } from '../lib/utils/format';
import type { Severity } from '../types/power';

export const Alerts: React.FC = () => {
  const {
    alerts,
    settings,
    acknowledgeAlert,
    acknowledgeAllAlerts,
    clearResolvedAlerts,
    toggleMute,
    testAlertSound,
    notify,
  } = usePowerWatch();

  const [severityFilter, setSeverityFilter] = useState<'all' | Exclude<Severity, 'normal'>>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'resolved'>('all');

  const activeAlerts = useMemo(() => alerts.filter((a) => !a.resolved), [alerts]);
  const resolvedAlerts = useMemo(() => alerts.filter((a) => a.resolved), [alerts]);

  const filteredAlerts = useMemo(() => {
    return alerts.filter((a) => {
      if (severityFilter !== 'all' && a.severity !== severityFilter) return false;
      if (statusFilter === 'active' && a.resolved) return false;
      if (statusFilter === 'resolved' && !a.resolved) return false;
      return true;
    });
  }, [alerts, severityFilter, statusFilter]);

  const handleExport = () => {
    const count = exportAlertsCsv(filteredAlerts);
    notify(`Exported ${count} alert record${count === 1 ? '' : 's'} to CSV`, 'success');
  };

  return (
    <div className="space-y-4">
      <SimulatorBar />

      {/* Summary KPI Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="pw-card p-4">
          <div className="text-[11px] uppercase tracking-wider text-slate-400">Active Alerts</div>
          <div className={`text-2xl font-bold font-mono mt-1 ${activeAlerts.length > 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
            {activeAlerts.length}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">Deduplicated by device &amp; fault</div>
        </div>
        <div className="pw-card p-4">
          <div className="text-[11px] uppercase tracking-wider text-slate-400">Critical / Outage</div>
          <div className="text-2xl font-bold font-mono mt-1 text-rose-400">
            {activeAlerts.filter((a) => a.severity === 'critical').length}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">Highest severity priority</div>
        </div>
        <div className="pw-card p-4">
          <div className="text-[11px] uppercase tracking-wider text-slate-400">Warnings</div>
          <div className="text-2xl font-bold font-mono mt-1 text-amber-400">
            {activeAlerts.filter((a) => a.severity === 'warning').length}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">Outside ideal band</div>
        </div>
        <div className="pw-card p-4">
          <div className="text-[11px] uppercase tracking-wider text-slate-400">Resolved History</div>
          <div className="text-2xl font-bold font-mono mt-1 text-sky-400">
            {resolvedAlerts.length}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">With start, end &amp; duration</div>
        </div>
      </div>

      {/* Action Toolbar */}
      <div className="pw-card px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by alert status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'resolved')}
            className="rounded-lg border border-[#253244] bg-[#151d29] px-2.5 py-1.5 text-xs text-slate-200"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active Only</option>
            <option value="resolved">Resolved Only</option>
          </select>
          <select
            aria-label="Filter by severity"
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value as 'all' | Exclude<Severity, 'normal'>)}
            className="rounded-lg border border-[#253244] bg-[#151d29] px-2.5 py-1.5 text-xs text-slate-200"
          >
            <option value="all">All Severities</option>
            <option value="critical">Critical</option>
            <option value="warning">Warning</option>
            <option value="offline">Offline</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void toggleMute()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#253244] bg-[#151d29] hover:bg-[#1c2737] px-3 py-1.5 text-xs text-slate-200"
          >
            {settings.soundMuted ? <VolumeX className="w-3.5 h-3.5 text-slate-400" /> : <Volume2 className="w-3.5 h-3.5 text-sky-400" />}
            {settings.soundMuted ? 'Unmute Sound' : 'Mute Sound'}
          </button>
          <button
            type="button"
            onClick={() => testAlertSound('critical')}
            className="rounded-lg border border-[#253244] bg-[#151d29] hover:bg-[#1c2737] px-3 py-1.5 text-xs text-slate-200"
          >
            Test Chime
          </button>
          {activeAlerts.length > 0 && (
            <button
              type="button"
              onClick={() => void acknowledgeAllAlerts()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 px-3 py-1.5 text-xs text-emerald-300"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              Acknowledge All
            </button>
          )}
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 px-3 py-1.5 text-xs text-sky-300"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          {resolvedAlerts.length > 0 && (
            <button
              type="button"
              onClick={() => void clearResolvedAlerts()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/10 hover:bg-rose-500/20 px-3 py-1.5 text-xs text-rose-300"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear Resolved
            </button>
          )}
        </div>
      </div>

      {/* Active Alerts Cards */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400 px-1">
          Active Alerts ({activeAlerts.length})
        </h2>
        {activeAlerts.length === 0 ? (
          <div className="pw-card p-8 text-center">
            <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-100">All monitored parameters are normal</p>
            <p className="text-xs text-slate-400 mt-1">
              Smart alert debounce requires {settings.limits.debounceSamples} consecutive readings to ignore one-off noise. Use the Simulate Condition bar above to test any fault.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {activeAlerts.map((alert) => (
              <div
                key={alert.id}
                className={`pw-card p-4 sm:p-5 border-l-4 ${
                  alert.severity === 'critical'
                    ? 'border-l-rose-500'
                    : alert.severity === 'offline'
                    ? 'border-l-slate-400'
                    : 'border-l-amber-400'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <SeverityBadge severity={alert.severity} />
                      <span className="text-xs font-mono text-slate-400">{alert.deviceId} • {alert.deviceName}</span>
                      {alert.simulated && (
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/30">
                          SIMULATED
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-semibold text-slate-100 mt-1.5 flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                      {alert.title}
                    </h3>
                  </div>
                  <div className="text-right font-mono">
                    <div className="text-lg font-bold text-slate-100">
                      {alert.latestValue.toFixed(alert.unit === 'Hz' ? 2 : 1)} {alert.unit}
                    </div>
                    <div className="text-[11px] text-slate-400">Limit {alert.thresholdLabel}</div>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono bg-[#0d141f] rounded-lg p-2.5">
                  <div>
                    <div className="text-slate-500 text-[10px]">STARTED</div>
                    <div className="text-slate-200">{formatTime(alert.startTime)}</div>
                  </div>
                  <div>
                    <div className="text-slate-500 text-[10px]">DURATION</div>
                    <div className="text-sky-400">{formatDuration(alert.durationSec)}</div>
                  </div>
                  <div>
                    <div className="text-slate-500 text-[10px]">PEAK</div>
                    <div className="text-slate-200">{alert.peakValue.toFixed(alert.unit === 'Hz' ? 2 : 1)} {alert.unit}</div>
                  </div>
                  <div>
                    <div className="text-slate-500 text-[10px]">SAMPLES</div>
                    <div className="text-slate-200">{alert.occurrences}</div>
                  </div>
                </div>

                <div className="mt-3 space-y-1.5 text-xs">
                  <p className="text-slate-300">
                    <strong className="text-slate-100">Likely cause:</strong> {alert.likelyCause}
                  </p>
                  <p className="text-slate-400">
                    <strong className="text-sky-300">What to do:</strong> {alert.recommendedAction}
                  </p>
                </div>

                <div className="mt-3 pt-3 border-t border-[#1e293b] flex items-center justify-between">
                  <span className="text-[11px] font-mono text-slate-500">
                    {alert.acknowledged ? 'Acknowledged' : 'Needs acknowledgement'}
                  </span>
                  {!alert.acknowledged && (
                    <button
                      type="button"
                      onClick={() => void acknowledgeAlert(alert.id)}
                      className="rounded-md border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 px-3 py-1 text-xs font-medium text-emerald-300"
                    >
                      Acknowledge
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Full Alert History Table */}
      <section className="pw-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#1e293b] flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-100">
            Alert Record Table ({filteredAlerts.length})
          </h2>
          <span className="text-xs font-mono text-slate-500">Saved in IndexedDB</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#1e293b] text-[11px] font-mono uppercase tracking-wider text-slate-400 bg-[#0d141f]/60">
                <th className="py-2.5 px-4 font-medium">Severity</th>
                <th className="py-2.5 px-3 font-medium">Device</th>
                <th className="py-2.5 px-3 font-medium">Alert</th>
                <th className="py-2.5 px-3 font-medium">Start Time</th>
                <th className="py-2.5 px-3 font-medium">End Time</th>
                <th className="py-2.5 px-3 font-medium">Duration</th>
                <th className="py-2.5 px-3 font-medium">Peak</th>
                <th className="py-2.5 px-4 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1a2433] text-xs font-mono">
              {filteredAlerts.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500 font-sans">
                    No alerts match your current filters.
                  </td>
                </tr>
              ) : (
                filteredAlerts.map((a) => (
                  <tr key={a.id} className="hover:bg-[#161f2c]/60">
                    <td className="py-3 px-4 whitespace-nowrap"><SeverityBadge severity={a.severity} /></td>
                    <td className="py-3 px-3 text-slate-300 whitespace-nowrap">{a.deviceId}</td>
                    <td className="py-3 px-3 font-sans text-slate-200 min-w-[200px]">
                      <div className="font-medium">{a.title}</div>
                      <div className="text-[11px] text-slate-400 line-clamp-1">{a.likelyCause}</div>
                    </td>
                    <td className="py-3 px-3 text-slate-400 whitespace-nowrap">{formatDateTime(a.startTime)}</td>
                    <td className="py-3 px-3 text-slate-400 whitespace-nowrap">{a.endTime ? formatDateTime(a.endTime) : '— Active'}</td>
                    <td className="py-3 px-3 text-sky-400 whitespace-nowrap">{formatDuration(a.durationSec)}</td>
                    <td className="py-3 px-3 text-slate-200 whitespace-nowrap">
                      {a.peakValue.toFixed(a.unit === 'Hz' ? 2 : 1)} {a.unit}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold border ${
                          a.resolved
                            ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                            : 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                        }`}
                      >
                        {a.resolved ? 'RESOLVED' : a.acknowledged ? 'ACKED' : 'ACTIVE'}
                      </span>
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
