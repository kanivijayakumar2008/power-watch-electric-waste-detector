import React, { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { PowerWatchProvider, usePowerWatch } from './context/PowerWatchContext';
import { Layout } from './components/Layout';
import { LiveDashboard } from './pages/LiveDashboard';
import { PowerQuality } from './pages/PowerQuality';
import { Alerts } from './pages/Alerts';
import { HistoryAnalysis } from './pages/HistoryAnalysis';
import { EventLog } from './pages/EventLog';
import { DevicesSettings } from './pages/DevicesSettings';
import type { PageRoute } from './types/power';

const AppContent: React.FC = () => {
  const { ready } = usePowerWatch();
  const [route, setRoute] = useState<PageRoute>('dashboard');

  if (!ready) {
    return (
      <div className="min-h-screen bg-[#090e17] text-slate-300 flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-7 h-7 text-sky-400 animate-spin" />
        <p className="text-xs font-mono tracking-wider uppercase">Initializing IndexedDB &amp; Telemetry Engine...</p>
      </div>
    );
  }

  return (
    <Layout route={route} onNavigate={setRoute}>
      {route === 'dashboard' && <LiveDashboard onNavigate={setRoute} />}
      {route === 'power-quality' && <PowerQuality />}
      {route === 'alerts' && <Alerts />}
      {route === 'history' && <HistoryAnalysis />}
      {route === 'event-log' && <EventLog />}
      {route === 'settings' && <DevicesSettings />}
    </Layout>
  );
};

export default function App() {
  return (
    <PowerWatchProvider>
      <AppContent />
    </PowerWatchProvider>
  );
}
