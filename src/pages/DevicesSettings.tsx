import React, { useEffect, useState } from 'react';
import {
  Cloud,
  Cpu,
  Database,
  Plus,
  RotateCcw,
  Save,
  Sliders,
  Trash2,
  Volume2,
  Wifi,
} from 'lucide-react';
import { usePowerWatch } from '../context/PowerWatchContext';
import { DEFAULT_LIMITS } from '../lib/utils/seed';
import type { DataSourceMode, DeviceProfile, ThresholdLimits } from '../types/power';

export const DevicesSettings: React.FC = () => {
  const {
    devices,
    selectedDeviceId,
    selectDevice,
    upsertDevice,
    deleteDevice,
    settings,
    updateSettings,
    storageCounts,
    refreshStorageCounts,
    clearReadings,
    resetAllData,
    mqttState,
    mqttMessage,
    connectMqtt,
    disconnectMqtt,
    testAlertSound,
    recordEvent,
    notify,
  } = usePowerWatch();

  // Editable limits form
  const [limitsForm, setLimitsForm] = useState<ThresholdLimits>(settings.limits);
  const [currencySymbol, setCurrencySymbol] = useState(settings.currencySymbol);
  const [tariffPerKwh, setTariffPerKwh] = useState(settings.tariffPerKwh);
  const [brokerUrl, setBrokerUrl] = useState(settings.mqtt.brokerUrl);
  const [topicPrefix, setTopicPrefix] = useState(settings.mqtt.topicPrefix);
  const [clientId, setClientId] = useState(settings.mqtt.clientId);
  const [soundVolume, setSoundVolume] = useState(settings.soundVolume);

  // Add device form
  const [showAddDevice, setShowAddDevice] = useState(false);
  const [newDevId, setNewDevId] = useState('');
  const [newDevName, setNewDevName] = useState('');
  const [newDevLocation, setNewDevLocation] = useState('');
  const [newDevRatedA, setNewDevRatedA] = useState(20);
  const [newDevNominalW, setNewDevNominalW] = useState(2400);
  const [newDevSource, setNewDevSource] = useState<DataSourceMode>('simulator');

  useEffect(() => {
    setLimitsForm(settings.limits);
    setCurrencySymbol(settings.currencySymbol);
    setTariffPerKwh(settings.tariffPerKwh);
    setBrokerUrl(settings.mqtt.brokerUrl);
    setTopicPrefix(settings.mqtt.topicPrefix);
    setClientId(settings.mqtt.clientId);
    setSoundVolume(settings.soundVolume);
  }, [settings]);

  useEffect(() => {
    void refreshStorageCounts();
  }, [refreshStorageCounts]);

  const updateLimitField = (key: keyof ThresholdLimits, raw: string) => {
    const val = Number(raw);
    if (!Number.isFinite(val)) return;
    setLimitsForm((prev) => ({ ...prev, [key]: val }));
  };

  const handleSaveLimits = async () => {
    if (limitsForm.voltageCritLow >= limitsForm.voltageWarnLow || limitsForm.voltageWarnHigh >= limitsForm.voltageCritHigh) {
      notify('Voltage limits must satisfy Crit Low < Warn Low < Warn High < Crit High', 'warning');
      return;
    }
    if (limitsForm.frequencyCritLow >= limitsForm.frequencyWarnLow || limitsForm.frequencyWarnHigh >= limitsForm.frequencyCritHigh) {
      notify('Frequency limits must satisfy Crit Low < Warn Low < Warn High < Crit High', 'warning');
      return;
    }

    await updateSettings((prev) => ({
      ...prev,
      limits: { ...limitsForm },
      currencySymbol: currencySymbol.trim() || '₹',
      tariffPerKwh: Math.max(0, tariffPerKwh),
      soundVolume: Math.max(0.05, Math.min(1, soundVolume)),
      mqtt: {
        ...prev.mqtt,
        brokerUrl: brokerUrl.trim(),
        topicPrefix: topicPrefix.trim(),
        clientId: clientId.trim() || 'powerwatch-web-client',
      },
    }));
    await recordEvent('normal', 'settings', 'Thresholds', 'Updated detection limits and telemetry settings');
    notify('Saved settings to IndexedDB', 'success');
  };

  const handleRestoreDefaultLimits = () => {
    setLimitsForm({ ...DEFAULT_LIMITS });
    notify('Restored default threshold values (click Save to apply)', 'info');
  };

  const handleAddDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = newDevId.trim().toUpperCase();
    if (!id || !newDevName.trim()) {
      notify('Enter both Device ID and Name', 'warning');
      return;
    }
    if (devices.some((d) => d.id === id)) {
      notify(`Device ${id} already exists`, 'warning');
      return;
    }
    const profile: DeviceProfile = {
      id,
      name: newDevName.trim(),
      location: newDevLocation.trim() || 'Unassigned Circuit',
      sensorModel: 'PZEM-004T v3',
      phaseLabel: '1-Phase 230V',
      ratedCurrentA: Math.max(1, newDevRatedA),
      nominalVoltageV: 230.0,
      nominalPowerW: Math.max(100, newDevNominalW),
      dataSource: newDevSource,
      mqttTopic: `${topicPrefix || 'powerwatch'}/${id}/telemetry`,
      enabled: true,
      createdAt: Date.now(),
    };
    await upsertDevice(profile);
    selectDevice(profile.id);
    setNewDevId('');
    setNewDevName('');
    setNewDevLocation('');
    setShowAddDevice(false);
  };

  const toggleDeviceSource = async (dev: DeviceProfile) => {
    const nextSource: DataSourceMode = dev.dataSource === 'simulator' ? 'mqtt_ws' : 'simulator';
    await upsertDevice({ ...dev, dataSource: nextSource });
  };

  return (
    <div className="space-y-4">
      {/* Device Registry */}
      <section className="pw-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cpu className="w-4 h-4 text-sky-400" />
            <div>
              <h2 className="text-base font-semibold text-slate-100">Devices &amp; Sensor Nodes ({devices.length})</h2>
              <p className="text-xs text-slate-400">Manage multiple circuits and switch seamlessly between Simulator and ESP32 MQTT/WS</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowAddDevice((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 px-3 py-1.5 text-xs font-medium text-sky-300"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Device
          </button>
        </div>

        {showAddDevice && (
          <form onSubmit={(e) => void handleAddDevice(e)} className="rounded-xl border border-[#253244] bg-[#0d141f] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <label className="space-y-1 text-xs">
              <span className="text-slate-400">Device ID *</span>
              <input
                type="text"
                placeholder="ESP32-PW04"
                value={newDevId}
                onChange={(e) => setNewDevId(e.target.value)}
                className="w-full rounded-lg border border-[#253244] bg-[#151d29] px-3 py-1.5 text-slate-100 font-mono"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-slate-400">Circuit Name *</span>
              <input
                type="text"
                placeholder="EV Charger"
                value={newDevName}
                onChange={(e) => setNewDevName(e.target.value)}
                className="w-full rounded-lg border border-[#253244] bg-[#151d29] px-3 py-1.5 text-slate-100"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-slate-400">Location</span>
              <input
                type="text"
                placeholder="Garage Panel"
                value={newDevLocation}
                onChange={(e) => setNewDevLocation(e.target.value)}
                className="w-full rounded-lg border border-[#253244] bg-[#151d29] px-3 py-1.5 text-slate-100"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-slate-400">Rated Current (A)</span>
              <input
                type="number"
                min={1}
                step={0.5}
                value={newDevRatedA}
                onChange={(e) => setNewDevRatedA(Number(e.target.value))}
                className="w-full rounded-lg border border-[#253244] bg-[#151d29] px-3 py-1.5 text-slate-100 font-mono"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-slate-400">Baseline Load (W)</span>
              <input
                type="number"
                min={100}
                step={50}
                value={newDevNominalW}
                onChange={(e) => setNewDevNominalW(Number(e.target.value))}
                className="w-full rounded-lg border border-[#253244] bg-[#151d29] px-3 py-1.5 text-slate-100 font-mono"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-slate-400">Data Source</span>
              <select
                value={newDevSource}
                onChange={(e) => setNewDevSource(e.target.value as DataSourceMode)}
                className="w-full rounded-lg border border-[#253244] bg-[#151d29] px-3 py-1.5 text-slate-100"
              >
                <option value="simulator">Simulator (Demo Data)</option>
                <option value="mqtt_ws">ESP32 PZEM-004T (MQTT/WS)</option>
              </select>
            </label>
            <div className="sm:col-span-2 lg:col-span-3 flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowAddDevice(false)}
                className="rounded-lg border border-[#253244] px-3 py-1.5 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-sky-500 hover:bg-sky-400 px-3.5 py-1.5 text-xs font-semibold text-slate-950"
              >
                Create Device
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {devices.map((dev) => {
            const isSelected = dev.id === selectedDeviceId;
            return (
              <div
                key={dev.id}
                className={`rounded-xl border p-4 bg-[#0d141f] flex flex-col justify-between gap-3 ${
                  isSelected ? 'border-sky-500/60' : 'border-[#1e293b]'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-mono text-sm font-bold text-slate-100">{dev.id}</div>
                      <div className="text-xs text-slate-300">{dev.name}</div>
                      <div className="text-[11px] text-slate-500">{dev.location} • {dev.sensorModel}</div>
                    </div>
                    <span
                      className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${
                        dev.dataSource === 'simulator'
                          ? 'border-amber-500/35 bg-amber-500/10 text-amber-300'
                          : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                      }`}
                    >
                      {dev.dataSource === 'simulator' ? 'SIMULATED' : 'MQTT/WS'}
                    </span>
                  </div>
                  <div className="mt-3 text-xs font-mono text-slate-400 space-y-1">
                    <div>Rated Current: <span className="text-slate-200">{dev.ratedCurrentA} A</span></div>
                    <div className="truncate">Topic: <span className="text-slate-300">{dev.mqttTopic}</span></div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#1e293b]">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => selectDevice(dev.id)}
                      className={`rounded-md border px-2.5 py-1 text-[11px] font-medium ${
                        isSelected
                          ? 'border-sky-500/50 bg-sky-500/15 text-sky-300'
                          : 'border-[#253244] bg-[#151d29] text-slate-300 hover:border-sky-500/40'
                      }`}
                    >
                      {isSelected ? 'Active' : 'Select'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void toggleDeviceSource(dev)}
                      className="rounded-md border border-[#253244] bg-[#151d29] hover:border-emerald-500/40 px-2.5 py-1 text-[11px] text-slate-300"
                    >
                      Switch to {dev.dataSource === 'simulator' ? 'MQTT' : 'Sim'}
                    </button>
                  </div>
                  {devices.length > 1 && (
                    <button
                      type="button"
                      onClick={() => void deleteDevice(dev.id)}
                      className="rounded-md p-1.5 text-slate-500 hover:text-rose-400 hover:bg-rose-500/10"
                      aria-label={`Delete ${dev.id}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Detection Limits & Thresholds */}
      <section className="pw-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-emerald-400" />
            <div>
              <h2 className="text-base font-semibold text-slate-100">Detection Thresholds &amp; Smart Alert Rules</h2>
              <p className="text-xs text-slate-400">Changes apply immediately across Live Dashboard, Power Quality, and Alerts</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleRestoreDefaultLimits}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#253244] bg-[#151d29] hover:bg-[#1c2737] px-3 py-1.5 text-xs text-slate-300"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Default Limits
            </button>
            <button
              type="button"
              onClick={() => void handleSaveLimits()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-3.5 py-1.5 text-xs font-semibold text-slate-950"
            >
              <Save className="w-3.5 h-3.5" />
              Save Settings
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
          {/* Voltage Limits */}
          <div className="rounded-xl border border-[#1e293b] bg-[#0d141f] p-4 space-y-3">
            <h3 className="font-semibold text-slate-100">Voltage Limits (V)</h3>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <span className="text-slate-400">Warn Low</span>
                <input type="number" step="0.5" value={limitsForm.voltageWarnLow} onChange={(e) => updateLimitField('voltageWarnLow', e.target.value)} className="w-full rounded border border-[#253244] bg-[#151d29] px-2.5 py-1.5 font-mono text-slate-100" />
              </label>
              <label className="space-y-1">
                <span className="text-slate-400">Warn High</span>
                <input type="number" step="0.5" value={limitsForm.voltageWarnHigh} onChange={(e) => updateLimitField('voltageWarnHigh', e.target.value)} className="w-full rounded border border-[#253244] bg-[#151d29] px-2.5 py-1.5 font-mono text-slate-100" />
              </label>
              <label className="space-y-1">
                <span className="text-slate-400">Crit Low</span>
                <input type="number" step="0.5" value={limitsForm.voltageCritLow} onChange={(e) => updateLimitField('voltageCritLow', e.target.value)} className="w-full rounded border border-[#253244] bg-[#151d29] px-2.5 py-1.5 font-mono text-rose-300" />
              </label>
              <label className="space-y-1">
                <span className="text-slate-400">Crit High</span>
                <input type="number" step="0.5" value={limitsForm.voltageCritHigh} onChange={(e) => updateLimitField('voltageCritHigh', e.target.value)} className="w-full rounded border border-[#253244] bg-[#151d29] px-2.5 py-1.5 font-mono text-rose-300" />
              </label>
            </div>
          </div>

          {/* Frequency Limits */}
          <div className="rounded-xl border border-[#1e293b] bg-[#0d141f] p-4 space-y-3">
            <h3 className="font-semibold text-slate-100">Frequency Limits (Hz)</h3>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <span className="text-slate-400">Warn Low</span>
                <input type="number" step="0.01" value={limitsForm.frequencyWarnLow} onChange={(e) => updateLimitField('frequencyWarnLow', e.target.value)} className="w-full rounded border border-[#253244] bg-[#151d29] px-2.5 py-1.5 font-mono text-slate-100" />
              </label>
              <label className="space-y-1">
                <span className="text-slate-400">Warn High</span>
                <input type="number" step="0.01" value={limitsForm.frequencyWarnHigh} onChange={(e) => updateLimitField('frequencyWarnHigh', e.target.value)} className="w-full rounded border border-[#253244] bg-[#151d29] px-2.5 py-1.5 font-mono text-slate-100" />
              </label>
              <label className="space-y-1">
                <span className="text-slate-400">Crit Low</span>
                <input type="number" step="0.05" value={limitsForm.frequencyCritLow} onChange={(e) => updateLimitField('frequencyCritLow', e.target.value)} className="w-full rounded border border-[#253244] bg-[#151d29] px-2.5 py-1.5 font-mono text-rose-300" />
              </label>
              <label className="space-y-1">
                <span className="text-slate-400">Crit High</span>
                <input type="number" step="0.05" value={limitsForm.frequencyCritHigh} onChange={(e) => updateLimitField('frequencyCritHigh', e.target.value)} className="w-full rounded border border-[#253244] bg-[#151d29] px-2.5 py-1.5 font-mono text-rose-300" />
              </label>
            </div>
          </div>

          {/* Current, Outage & Noise Filter */}
          <div className="rounded-xl border border-[#1e293b] bg-[#0d141f] p-4 space-y-3">
            <h3 className="font-semibold text-slate-100">Current, Outage &amp; Noise Filter</h3>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <span className="text-slate-400">Current Warn (%)</span>
                <input type="number" value={limitsForm.currentWarnPct} onChange={(e) => updateLimitField('currentWarnPct', e.target.value)} className="w-full rounded border border-[#253244] bg-[#151d29] px-2.5 py-1.5 font-mono text-slate-100" />
              </label>
              <label className="space-y-1">
                <span className="text-slate-400">Current Crit (%)</span>
                <input type="number" value={limitsForm.currentCritPct} onChange={(e) => updateLimitField('currentCritPct', e.target.value)} className="w-full rounded border border-[#253244] bg-[#151d29] px-2.5 py-1.5 font-mono text-rose-300" />
              </label>
              <label className="space-y-1">
                <span className="text-slate-400">Outage ≤ (V)</span>
                <input type="number" value={limitsForm.outageVoltageThreshold} onChange={(e) => updateLimitField('outageVoltageThreshold', e.target.value)} className="w-full rounded border border-[#253244] bg-[#151d29] px-2.5 py-1.5 font-mono text-slate-100" />
              </label>
              <label className="space-y-1">
                <span className="text-slate-400">Offline Timeout (s)</span>
                <input type="number" value={limitsForm.offlineTimeoutSec} onChange={(e) => updateLimitField('offlineTimeoutSec', e.target.value)} className="w-full rounded border border-[#253244] bg-[#151d29] px-2.5 py-1.5 font-mono text-slate-100" />
              </label>
              <label className="space-y-1">
                <span className="text-slate-400">Abnormal + (%)</span>
                <input type="number" value={limitsForm.abnormalConsumptionPct} onChange={(e) => updateLimitField('abnormalConsumptionPct', e.target.value)} className="w-full rounded border border-[#253244] bg-[#151d29] px-2.5 py-1.5 font-mono text-amber-300" />
              </label>
              <label className="space-y-1">
                <span className="text-slate-400">Debounce Samples</span>
                <input type="number" min={1} max={10} value={limitsForm.debounceSamples} onChange={(e) => updateLimitField('debounceSamples', e.target.value)} className="w-full rounded border border-[#253244] bg-[#151d29] px-2.5 py-1.5 font-mono text-sky-300" />
              </label>
            </div>
          </div>
        </div>

        {/* Tariff & Audio Settings */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 text-xs">
          <div className="rounded-xl border border-[#1e293b] bg-[#0d141f] p-4 flex flex-wrap items-end gap-3">
            <label className="space-y-1 w-24">
              <span className="text-slate-400">Currency</span>
              <input type="text" value={currencySymbol} onChange={(e) => setCurrencySymbol(e.target.value)} className="w-full rounded border border-[#253244] bg-[#151d29] px-2.5 py-1.5 font-mono text-slate-100" />
            </label>
            <label className="space-y-1 flex-1 min-w-[140px]">
              <span className="text-slate-400">Energy Cost (per kWh)</span>
              <input type="number" step="0.1" min={0} value={tariffPerKwh} onChange={(e) => setTariffPerKwh(Number(e.target.value))} className="w-full rounded border border-[#253244] bg-[#151d29] px-2.5 py-1.5 font-mono text-slate-100" />
            </label>
          </div>

          <div className="rounded-xl border border-[#1e293b] bg-[#0d141f] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex-1 min-w-[150px] space-y-1">
              <span className="text-slate-400 flex items-center gap-1.5">
                <Volume2 className="w-3.5 h-3.5 text-sky-400" />
                Alert Sound Volume ({Math.round(soundVolume * 100)}%)
              </span>
              <input
                type="range"
                min={0.05}
                max={1}
                step={0.05}
                value={soundVolume}
                onChange={(e) => setSoundVolume(Number(e.target.value))}
                className="w-full accent-sky-400"
              />
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => testAlertSound('warning')} className="rounded-lg border border-[#253244] bg-[#151d29] hover:bg-[#1c2737] px-2.5 py-1.5 text-xs text-amber-300">
                Test Warn
              </button>
              <button type="button" onClick={() => testAlertSound('critical')} className="rounded-lg border border-[#253244] bg-[#151d29] hover:bg-[#1c2737] px-2.5 py-1.5 text-xs text-rose-300">
                Test Crit
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* MQTT over WebSocket & Cloud DB Ready Adapters */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="pw-card p-5 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Wifi className="w-4 h-4 text-sky-400" />
              <h3 className="text-sm font-semibold text-slate-100">ESP32 + PZEM-004T MQTT over WebSocket</h3>
            </div>
            <span className="font-mono text-[10px] uppercase px-2 py-0.5 rounded-full border border-[#2b3a4f] bg-[#161f2c] text-slate-300">
              {mqttState}
            </span>
          </div>
          <p className="text-slate-400">
            Telemetry transport is decoupled via <code className="font-mono text-sky-300">TelemetryDataSource</code>. Connect a WebSocket JSON bridge publishing <code className="font-mono text-slate-300">voltage, current, powerFactor, frequency</code>.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="space-y-1 sm:col-span-2">
              <span className="text-slate-400">Broker WebSocket URL</span>
              <input type="text" value={brokerUrl} onChange={(e) => setBrokerUrl(e.target.value)} className="w-full rounded border border-[#253244] bg-[#0d141f] px-3 py-1.5 font-mono text-slate-100" />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Topic Prefix</span>
              <input type="text" value={topicPrefix} onChange={(e) => setTopicPrefix(e.target.value)} className="w-full rounded border border-[#253244] bg-[#0d141f] px-3 py-1.5 font-mono text-slate-100" />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Client ID</span>
              <input type="text" value={clientId} onChange={(e) => setClientId(e.target.value)} className="w-full rounded border border-[#253244] bg-[#0d141f] px-3 py-1.5 font-mono text-slate-100" />
            </label>
          </div>
          <div className="text-[11px] font-mono text-slate-400 bg-[#0d141f] rounded-lg px-3 py-2">{mqttMessage}</div>
          <div className="flex items-center gap-2 pt-1">
            <button type="button" onClick={connectMqtt} className="rounded-lg border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 px-3 py-1.5 font-medium text-sky-300">
              Connect Bridge
            </button>
            <button type="button" onClick={disconnectMqtt} className="rounded-lg border border-[#253244] bg-[#151d29] hover:bg-[#1c2737] px-3 py-1.5 text-slate-300">
              Disconnect
            </button>
          </div>
        </section>

        <section className="pw-card p-5 space-y-3 text-xs flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-emerald-400" />
              <h3 className="text-sm font-semibold text-slate-100">IndexedDB Storage &amp; Cloud Readiness</h3>
            </div>
            <div className="grid grid-cols-4 gap-2 font-mono text-center">
              <div className="rounded-lg bg-[#0d141f] border border-[#1e293b] p-2.5">
                <div className="text-lg font-bold text-slate-100">{storageCounts.devices}</div>
                <div className="text-[10px] text-slate-500">Devices</div>
              </div>
              <div className="rounded-lg bg-[#0d141f] border border-[#1e293b] p-2.5">
                <div className="text-lg font-bold text-sky-400">{storageCounts.readings}</div>
                <div className="text-[10px] text-slate-500">Readings</div>
              </div>
              <div className="rounded-lg bg-[#0d141f] border border-[#1e293b] p-2.5">
                <div className="text-lg font-bold text-amber-400">{storageCounts.alerts}</div>
                <div className="text-[10px] text-slate-500">Alerts</div>
              </div>
              <div className="rounded-lg bg-[#0d141f] border border-[#1e293b] p-2.5">
                <div className="text-lg font-bold text-emerald-400">{storageCounts.events}</div>
                <div className="text-[10px] text-slate-500">Events</div>
              </div>
            </div>

            <div className="rounded-lg border border-[#1e293b] bg-[#0d141f] p-3 flex items-start gap-2.5">
              <Cloud className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
              <div>
                <div className="font-medium text-slate-200">Future Cloud Database Adapter</div>
                <p className="text-slate-400 mt-0.5">
                  All persistence goes through the <code className="font-mono text-sky-300">StorageRepository</code> interface in <code className="font-mono text-slate-300">src/lib/storage/repository.ts</code>. Swap <code className="font-mono text-slate-300">IndexedDbRepository</code> for Supabase/Firebase/InfluxDB later without modifying any screen.
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#1e293b]">
            <button
              type="button"
              onClick={() => void clearReadings()}
              className="rounded-lg border border-amber-500/35 bg-amber-500/10 hover:bg-amber-500/20 px-3 py-1.5 font-medium text-amber-300"
            >
              Clear Readings
            </button>
            <button
              type="button"
              onClick={() => void resetAllData()}
              className="rounded-lg border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 px-3 py-1.5 font-medium text-rose-300"
            >
              Reset All Data
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
