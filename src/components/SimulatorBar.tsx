import React from 'react';
import { Sparkles } from 'lucide-react';
import { usePowerWatch } from '../context/PowerWatchContext';
import type { SimulationMode } from '../types/power';

const CONDITIONS: { mode: SimulationMode; label: string; activeClass: string }[] = [
  {
    mode: 'normal',
    label: 'Normal',
    activeClass: 'border-emerald-500/70 bg-emerald-500/15 text-emerald-300',
  },
  {
    mode: 'overvoltage',
    label: 'Overvoltage',
    activeClass: 'border-rose-500/70 bg-rose-500/15 text-rose-300',
  },
  {
    mode: 'undervoltage',
    label: 'Undervoltage',
    activeClass: 'border-amber-500/70 bg-amber-500/15 text-amber-300',
  },
  {
    mode: 'overload',
    label: 'Overload',
    activeClass: 'border-rose-500/70 bg-rose-500/15 text-rose-300',
  },
  {
    mode: 'freq_drift',
    label: 'Freq Drift',
    activeClass: 'border-amber-500/70 bg-amber-500/15 text-amber-300',
  },
  {
    mode: 'outage',
    label: 'Outage',
    activeClass: 'border-rose-500/70 bg-rose-500/20 text-rose-200',
  },
  {
    mode: 'abnormal_usage',
    label: 'High Usage',
    activeClass: 'border-amber-500/70 bg-amber-500/15 text-amber-300',
  },
  {
    mode: 'sensor_offline',
    label: 'Offline',
    activeClass: 'border-slate-400/70 bg-slate-500/20 text-slate-200',
  },
];

export const SimulatorBar: React.FC = () => {
  const {
    selectedDevice,
    selectedSimulationMode,
    setSimulationMode,
    injectNoiseSpike,
    activeReading,
    isSelectedDeviceOffline,
  } = usePowerWatch();

  return (
    <div className="pw-card px-3.5 py-2.5 flex flex-col xl:flex-row xl:items-center justify-between gap-2.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-semibold tracking-wider uppercase text-slate-400 mr-1 whitespace-nowrap">
          Simulate:
        </span>
        {CONDITIONS.map((item) => {
          const active = selectedSimulationMode === item.mode;
          return (
            <button
              key={item.mode}
              type="button"
              onClick={() => setSimulationMode(item.mode)}
              className={`rounded-md border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                active
                  ? item.activeClass
                  : 'border-[#253244] bg-[#151d29] text-slate-300 hover:bg-[#1c2737] hover:border-[#364963]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => injectNoiseSpike()}
          title="Inject a single-sample voltage spike to verify the noise filter ignores one-off glitches"
          className="inline-flex items-center gap-1 rounded-md border border-sky-500/35 bg-sky-500/10 hover:bg-sky-500/20 px-2 py-1 text-[11px] font-medium text-sky-300 transition-colors whitespace-nowrap"
        >
          <Sparkles className="w-3 h-3" />
          Noise Glitch
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono text-slate-400 shrink-0">
        <span>
          Sensor: <strong className="text-slate-200 font-semibold">{selectedDevice.sensorModel}</strong>
        </span>
        <span>
          Source:{' '}
          <strong className="text-amber-300 font-semibold">
            {selectedDevice.dataSource === 'simulator' ? 'SIMULATED' : 'MQTT/WS'}
          </strong>
        </span>
        <span>
          Sync:{' '}
          <strong className={isSelectedDeviceOffline ? 'text-rose-400' : 'text-sky-400'}>
            {isSelectedDeviceOffline ? 'OFFLINE' : `${activeReading?.latencyMs ?? 12} ms`}
          </strong>
        </span>
      </div>
    </div>
  );
};
