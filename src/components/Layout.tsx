import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bell,
  Clock,
  Cpu,
  History,
  LayoutDashboard,
  Menu,
  ScrollText,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { usePowerWatch } from '../context/PowerWatchContext';
import type { PageRoute } from '../types/power';

interface LayoutProps {
  route: PageRoute;
  onNavigate: (route: PageRoute) => void;
  children: React.ReactNode;
}

const NAV_ITEMS: { route: PageRoute; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { route: 'dashboard', label: 'Live Dashboard', icon: LayoutDashboard },
  { route: 'power-quality', label: 'Power Quality', icon: Activity },
  { route: 'alerts', label: 'Alerts', icon: AlertTriangle },
  { route: 'history', label: 'History & Analysis', icon: History },
  { route: 'event-log', label: 'Event Log', icon: ScrollText },
  { route: 'settings', label: 'Devices & Settings', icon: Cpu },
];

export const Layout: React.FC<LayoutProps> = ({ route, onNavigate, children }) => {
  const {
    devices,
    selectedDevice,
    selectDevice,
    systemStatus,
    allActiveAlerts,
    settings,
    toggleMute,
    toasts,
    dismissToast,
  } = usePowerWatch();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const statusPillStyle =
    systemStatus === 'critical'
      ? 'border-rose-500/60 bg-rose-500/15 text-rose-300'
      : systemStatus === 'offline'
      ? 'border-slate-500/60 bg-slate-500/15 text-slate-300'
      : systemStatus === 'warning'
      ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
      : 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300';

  const statusDotStyle =
    systemStatus === 'critical'
      ? 'bg-rose-400 animate-pulse'
      : systemStatus === 'offline'
      ? 'bg-slate-400'
      : systemStatus === 'warning'
      ? 'bg-amber-400 animate-pulse'
      : 'bg-emerald-400';

  const statusText =
    systemStatus === 'critical'
      ? 'SYSTEM: CRITICAL'
      : systemStatus === 'offline'
      ? 'SENSOR OFFLINE'
      : systemStatus === 'warning'
      ? 'SYSTEM: WARNING'
      : 'SYSTEM: NORMAL';

  const handleNav = (target: PageRoute) => {
    onNavigate(target);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#090e17] text-slate-100">
      <div className="max-w-[1440px] mx-auto px-3 sm:px-5 py-3 sm:py-4 space-y-3 sm:space-y-4">
        {/* Top Industrial Header Card (matches approved design) */}
        <header className="pw-card px-4 sm:px-5 py-3.5 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Brand + device badge */}
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => handleNav('dashboard')}
                className="w-10 h-10 rounded-xl border border-[#2b3a4f] bg-[#161f2c] flex items-center justify-center shrink-0 hover:border-sky-500/50 transition-colors"
                aria-label="Go to Live Dashboard"
              >
                <Zap className="w-5 h-5 text-sky-400" />
              </button>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-base sm:text-lg font-bold tracking-tight text-slate-100 whitespace-nowrap">
                    PowerWatch Detector
                  </h1>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-mono font-semibold text-emerald-300 whitespace-nowrap">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    {selectedDevice.id} • {selectedDevice.dataSource === 'simulator' ? 'SIMULATED' : 'MQTT'}
                  </span>
                  {selectedDevice.dataSource === 'simulator' && (
                    <span className="hidden sm:inline-flex items-center rounded-full border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[10px] font-mono font-semibold text-amber-300">
                      DEMO DATA
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-400 truncate">
                  Real-Time Electrical Power Quality, Fault Detection &amp; Local Telemetry
                </p>
              </div>
            </div>

            {/* Right controls: Device switcher, Sound mute, Status pill, Mobile menu */}
            <div className="flex items-center gap-2 flex-wrap">
              <select
                aria-label="Select monitored device"
                value={selectedDevice.id}
                onChange={(e) => selectDevice(e.target.value)}
                className="rounded-lg border border-[#253244] bg-[#151d29] px-2.5 py-1.5 text-xs font-mono text-slate-200 focus:outline-none focus:border-sky-500/60"
              >
                {devices.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.id} — {d.name}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => void toggleMute()}
                title={settings.soundMuted ? 'Unmute alert sounds' : 'Mute alert sounds'}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  settings.soundMuted
                    ? 'border-[#253244] bg-[#151d29] text-slate-400 hover:text-slate-200'
                    : 'border-sky-500/40 bg-sky-500/10 text-sky-300 hover:bg-sky-500/20'
                }`}
              >
                {settings.soundMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">{settings.soundMuted ? 'Muted' : 'Sound'}</span>
              </button>

              <button
                type="button"
                onClick={() => handleNav('alerts')}
                className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-mono font-bold tracking-wide transition-colors ${statusPillStyle}`}
                title="View active alerts"
              >
                <span className={`w-2 h-2 rounded-full ${statusDotStyle}`} />
                {statusText}
                {allActiveAlerts.length > 0 && (
                  <span className="rounded-full bg-black/30 px-1.5 py-0.2 text-[10px]">
                    {allActiveAlerts.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                className="lg:hidden inline-flex items-center justify-center rounded-lg border border-[#253244] bg-[#151d29] p-1.5 text-slate-300"
                aria-label="Toggle navigation menu"
              >
                {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Desktop 6-screen navigation bar */}
          <nav className="hidden lg:flex items-center gap-1 pt-2 border-t border-[#1e293b]" aria-label="Primary">
            {NAV_ITEMS.map(({ route: target, label, icon: Icon }) => {
              const active = route === target;
              return (
                <button
                  key={target}
                  type="button"
                  onClick={() => handleNav(target)}
                  className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-sky-500/15 text-sky-300 border border-sky-500/40'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-[#161f2c] border border-transparent'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                  {target === 'alerts' && allActiveAlerts.length > 0 && (
                    <span className="ml-0.5 rounded-full bg-rose-500/20 border border-rose-500/40 px-1.5 text-[10px] font-mono text-rose-300">
                      {allActiveAlerts.length}
                    </span>
                  )}
                </button>
              );
            })}
            <div className="ml-auto flex items-center gap-1.5 text-[11px] font-mono text-slate-500">
              <Clock className="w-3 h-3" />
              <span>1s Telemetry • IndexedDB</span>
            </div>
          </nav>

          {/* Mobile dropdown navigation */}
          {mobileMenuOpen && (
            <nav className="lg:hidden grid grid-cols-2 sm:grid-cols-3 gap-1.5 pt-2 border-t border-[#1e293b]" aria-label="Mobile navigation">
              {NAV_ITEMS.map(({ route: target, label, icon: Icon }) => {
                const active = route === target;
                return (
                  <button
                    key={target}
                    type="button"
                    onClick={() => handleNav(target)}
                    className={`inline-flex items-center justify-between gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors ${
                      active
                        ? 'bg-sky-500/15 text-sky-300 border border-sky-500/40'
                        : 'bg-[#151d29] text-slate-300 border border-[#223042]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5 truncate">
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{label}</span>
                    </span>
                    {target === 'alerts' && allActiveAlerts.length > 0 && (
                      <span className="rounded-full bg-rose-500/25 px-1.5 text-[10px] font-mono text-rose-300">
                        {allActiveAlerts.length}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          )}
        </header>

        {/* Active screen content */}
        <main className="space-y-4">{children}</main>

        {/* Subtle footer labeling simulated data clearly */}
        <footer className="flex flex-col sm:flex-row items-center justify-between gap-2 px-1 py-2 text-[11px] text-slate-500 font-mono">
          <div className="flex items-center gap-2">
            <Bell className="w-3 h-3 text-slate-500" />
            <span>
              PowerWatch Detector • Simulated readings are clearly labeled; swap data source in Devices &amp; Settings for ESP32 + PZEM-004T MQTT/WS.
            </span>
          </div>
          <span>Local Storage: IndexedDB</span>
        </footer>
      </div>

      {/* Toast stack */}
      {toasts.length > 0 && (
        <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100%-2rem)]">
          {toasts.map((toast) => {
            const cls =
              toast.tone === 'success'
                ? 'border-emerald-500/50 bg-[#101c1a] text-emerald-200'
                : toast.tone === 'warning'
                ? 'border-amber-500/50 bg-[#1d1912] text-amber-200'
                : toast.tone === 'critical'
                ? 'border-rose-500/50 bg-[#201319] text-rose-200'
                : 'border-sky-500/40 bg-[#111c29] text-sky-200';
            return (
              <div
                key={toast.id}
                className={`flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-xs shadow-lg ${cls}`}
              >
                <span>{toast.text}</span>
                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  className="opacity-70 hover:opacity-100"
                  aria-label="Dismiss notification"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
