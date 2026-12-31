import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { alertSound } from '../lib/audio/alertSound';
import {
  checkDeviceOffline,
  computeEnergyKwhDelta,
  computePowerW,
  computePqi,
  createDeviceDetectionState,
  getMostSevereStatus,
  processTelemetryDetection,
  type DeviceDetectionState,
} from '../lib/engine/detection';
import { storageRepository } from '../lib/storage/indexedDb';
import {
  MqttWebSocketDataSource,
  SimulatorDataSource,
  type ConnectionState,
} from '../lib/telemetry';
import { createId } from '../lib/utils/format';
import {
  DEFAULT_DEVICES,
  DEFAULT_SETTINGS,
  generateSeedEvents,
  generateSeedReadings,
} from '../lib/utils/seed';
import type {
  ActiveAlert,
  AppSettings,
  DeviceProfile,
  EventCategory,
  EventLogEntry,
  PqiBreakdown,
  RawTelemetrySample,
  Severity,
  SimulationMode,
  TelemetryReading,
} from '../types/power';

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'info' | 'success' | 'warning' | 'critical';
}

export interface PowerWatchContextValue {
  ready: boolean;
  devices: DeviceProfile[];
  selectedDeviceId: string;
  selectedDevice: DeviceProfile;
  readings: TelemetryReading[];
  latestByDevice: Record<string, TelemetryReading>;
  activeReading: TelemetryReading | null;
  activePqi: PqiBreakdown;
  alerts: ActiveAlert[];
  activeAlertsForDevice: ActiveAlert[];
  allActiveAlerts: ActiveAlert[];
  events: EventLogEntry[];
  settings: AppSettings;
  systemStatus: Severity;
  isSelectedDeviceOffline: boolean;
  simulationModes: Record<string, SimulationMode>;
  selectedSimulationMode: SimulationMode;
  recentBaselinePowerW: number | null;
  mqttState: ConnectionState;
  mqttMessage: string;
  storageCounts: { devices: number; readings: number; alerts: number; events: number };
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  notify: (text: string, tone?: ToastMessage['tone']) => void;
  selectDevice: (deviceId: string) => void;
  setSimulationMode: (mode: SimulationMode, deviceId?: string) => void;
  injectNoiseSpike: (deviceId?: string) => void;
  acknowledgeAlert: (alertId: string) => Promise<void>;
  acknowledgeAllAlerts: () => Promise<void>;
  clearResolvedAlerts: () => Promise<void>;
  clearEvents: () => Promise<void>;
  clearReadings: () => Promise<void>;
  updateSettings: (updater: (prev: AppSettings) => AppSettings) => Promise<void>;
  upsertDevice: (device: DeviceProfile) => Promise<void>;
  deleteDevice: (deviceId: string) => Promise<void>;
  toggleMute: () => Promise<void>;
  testAlertSound: (severity?: Exclude<Severity, 'normal'>) => void;
  recordEvent: (
    severity: Severity,
    category: EventCategory,
    parameter: string,
    message: string,
    deviceId?: string
  ) => Promise<void>;
  refreshStorageCounts: () => Promise<void>;
  resetAllData: () => Promise<void>;
  connectMqtt: () => void;
  disconnectMqtt: () => void;
}

const PowerWatchContext = createContext<PowerWatchContextValue | null>(null);

const MAX_IN_MEMORY_READINGS = 2400;
const MAX_IN_MEMORY_EVENTS = 400;

export const PowerWatchProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [ready, setReady] = useState(false);
  const [devices, setDevices] = useState<DeviceProfile[]>(DEFAULT_DEVICES);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>(DEFAULT_DEVICES[0].id);
  const [readings, setReadings] = useState<TelemetryReading[]>([]);
  const [latestByDevice, setLatestByDevice] = useState<Record<string, TelemetryReading>>({});
  const [alerts, setAlerts] = useState<ActiveAlert[]>([]);
  const [events, setEvents] = useState<EventLogEntry[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [simulationModes, setSimulationModes] = useState<Record<string, SimulationMode>>({});
  const [offlineDevices, setOfflineDevices] = useState<Record<string, boolean>>({});
  const [mqttState, setMqttState] = useState<ConnectionState>('disconnected');
  const [mqttMessage, setMqttMessage] = useState<string>('Standby — using Simulator data source');
  const [storageCounts, setStorageCounts] = useState({ devices: 0, readings: 0, alerts: 0, events: 0 });
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Mutable refs for 1s telemetry loop (avoid stale closures)
  const devicesRef = useRef<DeviceProfile[]>(devices);
  const settingsRef = useRef<AppSettings>(settings);
  const alertsRef = useRef<ActiveAlert[]>(alerts);
  const latestRef = useRef<Record<string, TelemetryReading>>(latestByDevice);
  const detectionStatesRef = useRef<Map<string, DeviceDetectionState>>(new Map());
  const simulatorRef = useRef<SimulatorDataSource | null>(null);
  const mqttRef = useRef<MqttWebSocketDataSource | null>(null);

  useEffect(() => {
    devicesRef.current = devices;
  }, [devices]);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);
  useEffect(() => {
    alertsRef.current = alerts;
  }, [alerts]);
  useEffect(() => {
    latestRef.current = latestByDevice;
  }, [latestByDevice]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback((text: string, tone: ToastMessage['tone'] = 'info') => {
    const id = createId('toast');
    setToasts((prev) => [...prev.slice(-3), { id, text, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const refreshStorageCounts = useCallback(async () => {
    try {
      const counts = await storageRepository.getCounts();
      setStorageCounts(counts);
    } catch {
      // Ignore count failures
    }
  }, []);

  const handleIncomingSample = useCallback(
    (sample: RawTelemetrySample) => {
      const device = devicesRef.current.find((d) => d.id === sample.deviceId);
      if (!device || !device.enabled) return;

      const currentSettings = settingsRef.current;
      const prevReading = latestRef.current[device.id];
      const elapsedMs = prevReading ? Math.min(60_000, Math.max(200, sample.timestamp - prevReading.timestamp)) : 1000;
      const powerW = computePowerW(sample.voltageV, sample.currentA, sample.powerFactor);
      const energyKwhDelta = computeEnergyKwhDelta(powerW, elapsedMs);
      const prevCum = prevReading?.energyKwhCumulative ?? 0;
      const energyKwhCumulative = Number((prevCum + energyKwhDelta).toFixed(5));

      const prevState = detectionStatesRef.current.get(device.id) ?? createDeviceDetectionState();
      const result = processTelemetryDetection(
        sample,
        device,
        currentSettings.limits,
        prevState,
        alertsRef.current
      );
      detectionStatesRef.current.set(device.id, result.nextState);

      const enriched: TelemetryReading = {
        ...sample,
        id: createId('rdg'),
        powerW,
        energyKwhDelta,
        energyKwhCumulative,
        pqiScore: result.pqi.total,
        status: result.overallStatus,
      };

      // Update latest map
      latestRef.current = { ...latestRef.current, [device.id]: enriched };
      setLatestByDevice((prev) => ({ ...prev, [device.id]: enriched }));

      // Mark device online
      setOfflineDevices((prev) => (prev[device.id] ? { ...prev, [device.id]: false } : prev));

      // Append reading to memory and IndexedDB
      setReadings((prev) => {
        const next = [...prev, enriched];
        return next.length > MAX_IN_MEMORY_READINGS ? next.slice(-MAX_IN_MEMORY_READINGS) : next;
      });
      void storageRepository.appendReading(enriched, currentSettings.maxStoredReadingsPerDevice);

      // Update alerts if anything changed
      alertsRef.current = result.nextActiveAlerts;
      setAlerts(result.nextActiveAlerts);
      if (result.newlyTriggeredAlerts.length > 0 || result.resolvedAlerts.length > 0) {
        void storageRepository.saveAlerts([...result.newlyTriggeredAlerts, ...result.resolvedAlerts]);
      } else {
        // Periodically persist active alert duration updates
        const activeToPersist = result.nextActiveAlerts.filter((a) => !a.resolved && a.deviceId === device.id);
        if (activeToPersist.length > 0 && sample.timestamp % 5000 < 1200) {
          void storageRepository.saveAlerts(activeToPersist);
        }
      }

      // Play sound only for newly confirmed alerts (never repeat active alerts)
      if (result.newlyTriggeredAlerts.length > 0) {
        const hasCrit = result.newlyTriggeredAlerts.some((a) => a.severity === 'critical');
        alertSound.play(hasCrit ? 'critical' : 'warning', currentSettings.soundMuted, currentSettings.soundVolume);
      }

      // Append events
      if (result.newEvents.length > 0) {
        setEvents((prev) => [...result.newEvents, ...prev].slice(0, MAX_IN_MEMORY_EVENTS));
        void storageRepository.appendEvents(result.newEvents);
      }
    },
    []
  );

  // Initialize IndexedDB & start live simulator
  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      await storageRepository.init();
      let storedDevices = await storageRepository.getDevices();
      let storedSettings = await storageRepository.getSettings();
      let storedReadings = await storageRepository.getReadings();
      let storedAlerts = await storageRepository.getAlerts();
      let storedEvents = await storageRepository.getEvents(MAX_IN_MEMORY_EVENTS);

      if (storedDevices.length === 0) {
        storedDevices = DEFAULT_DEVICES;
        await storageRepository.saveDevices(storedDevices);
      }
      if (!storedSettings) {
        storedSettings = DEFAULT_SETTINGS;
        await storageRepository.saveSettings(storedSettings);
      } else {
        // Merge defaults for forward compatibility
        storedSettings = {
          ...DEFAULT_SETTINGS,
          ...storedSettings,
          limits: { ...DEFAULT_SETTINGS.limits, ...storedSettings.limits },
          mqtt: { ...DEFAULT_SETTINGS.mqtt, ...storedSettings.mqtt },
        };
      }
      if (storedReadings.length === 0) {
        storedReadings = generateSeedReadings(storedDevices, storedSettings.limits);
        await storageRepository.appendReadings(storedReadings);
      }
      if (storedEvents.length === 0) {
        storedEvents = generateSeedEvents(storedDevices);
        await storageRepository.appendEvents(storedEvents);
      }

      if (cancelled) return;

      // Seed latest reading + baseline power per device
      const latestMap: Record<string, TelemetryReading> = {};
      for (const dev of storedDevices) {
        const devReadings = storedReadings.filter((r) => r.deviceId === dev.id);
        if (devReadings.length > 0) {
          latestMap[dev.id] = devReadings[devReadings.length - 1];
          const state = createDeviceDetectionState();
          state.recentPowerSamples = devReadings
            .slice(-storedSettings.limits.abnormalWindowSamples)
            .map((r) => r.powerW)
            .filter((p) => p > 0);
          state.lastSeenAt = Date.now();
          detectionStatesRef.current.set(dev.id, state);
        }
      }

      setDevices(storedDevices);
      devicesRef.current = storedDevices;
      setSelectedDeviceId(storedDevices[0]?.id ?? DEFAULT_DEVICES[0].id);
      setSettings(storedSettings);
      settingsRef.current = storedSettings;
      setReadings(storedReadings.slice(-MAX_IN_MEMORY_READINGS));
      setLatestByDevice(latestMap);
      latestRef.current = latestMap;
      setAlerts(storedAlerts);
      alertsRef.current = storedAlerts;
      setEvents(storedEvents);
      setReady(true);

      // Start simulator
      const simulator = new SimulatorDataSource();
      simulatorRef.current = simulator;
      simulator.start(storedDevices, handleIncomingSample);

      // Prepare MQTT/WS adapter (not auto-connected unless user enables MQTT device or clicks connect)
      mqttRef.current = new MqttWebSocketDataSource(storedSettings.mqtt, (state, message) => {
        setMqttState(state);
        if (message) setMqttMessage(message);
      });

      void refreshStorageCounts();
    }

    bootstrap().catch((err) => {
      console.error('Failed to bootstrap PowerWatch Detector:', err);
      setReady(true);
    });

    return () => {
      cancelled = true;
      simulatorRef.current?.stop();
      mqttRef.current?.stop();
    };
  }, [handleIncomingSample, refreshStorageCounts]);

  const offlineDevicesRef = useRef<Record<string, boolean>>({});
  useEffect(() => {
    offlineDevicesRef.current = offlineDevices;
  }, [offlineDevices]);

  // Offline sensor watchdog runs every 1 second
  useEffect(() => {
    if (!ready) return;
    const id = setInterval(() => {
      const now = Date.now();
      const currentSettings = settingsRef.current;

      for (const dev of devicesRef.current) {
        if (!dev.enabled) continue;
        const detState = detectionStatesRef.current.get(dev.id);
        const lastSeenAt = detState?.lastSeenAt ?? null;
        const isSimulated = dev.dataSource === 'simulator';
        const result = checkDeviceOffline(
          dev,
          lastSeenAt,
          now,
          currentSettings.limits,
          alertsRef.current,
          isSimulated
        );

        if (result.isOffline !== Boolean(offlineDevicesRef.current[dev.id])) {
          offlineDevicesRef.current = { ...offlineDevicesRef.current, [dev.id]: result.isOffline };
          setOfflineDevices((prev) => ({ ...prev, [dev.id]: result.isOffline }));
        }

        if (result.newlyTriggered) {
          alertsRef.current = result.nextAlerts;
          setAlerts(result.nextAlerts);
          void storageRepository.saveAlert(result.newlyTriggered);
          alertSound.play('offline', currentSettings.soundMuted, currentSettings.soundVolume);
        } else if (result.isOffline) {
          alertsRef.current = result.nextAlerts;
          setAlerts(result.nextAlerts);
        }

        if (result.event) {
          setEvents((prev) => [result.event!, ...prev].slice(0, MAX_IN_MEMORY_EVENTS));
          void storageRepository.appendEvent(result.event);
        }
      }
    }, 1000);
    return () => clearInterval(id);
  }, [ready]);

  // Update simulator when devices list changes
  useEffect(() => {
    simulatorRef.current?.updateDevices(devices);
    mqttRef.current?.updateDevices(devices);
  }, [devices]);

  const selectedDevice = useMemo(
    () => devices.find((d) => d.id === selectedDeviceId) ?? devices[0] ?? DEFAULT_DEVICES[0],
    [devices, selectedDeviceId]
  );

  const activeReading = latestByDevice[selectedDevice.id] ?? null;
  const isSelectedDeviceOffline = Boolean(offlineDevices[selectedDevice.id]);

  const activePqi = useMemo(() => {
    if (!activeReading) {
      return computePqi(0, 0, 0, 0, selectedDevice.ratedCurrentA, settings.limits, true);
    }
    return computePqi(
      activeReading.voltageV,
      activeReading.currentA,
      activeReading.powerFactor,
      activeReading.frequencyHz,
      selectedDevice.ratedCurrentA,
      settings.limits,
      isSelectedDeviceOffline
    );
  }, [activeReading, selectedDevice.ratedCurrentA, settings.limits, isSelectedDeviceOffline]);

  const activeAlertsForDevice = useMemo(
    () => alerts.filter((a) => !a.resolved && a.deviceId === selectedDevice.id),
    [alerts, selectedDevice.id]
  );

  const allActiveAlerts = useMemo(() => alerts.filter((a) => !a.resolved), [alerts]);

  const systemStatus = useMemo(
    () => getMostSevereStatus(allActiveAlerts, isSelectedDeviceOffline),
    [allActiveAlerts, isSelectedDeviceOffline]
  );

  const recentBaselinePowerW = useMemo(() => {
    const samples = detectionStatesRef.current.get(selectedDevice.id)?.recentPowerSamples ?? [];
    if (samples.length < 3) return null;
    return samples.reduce((s, v) => s + v, 0) / samples.length;
  }, [selectedDevice.id, activeReading?.timestamp]);

  const recordEvent = useCallback(
    async (
      severity: Severity,
      category: EventCategory,
      parameter: string,
      message: string,
      deviceId?: string
    ) => {
      const target = devicesRef.current.find((d) => d.id === (deviceId ?? selectedDevice.id)) ?? selectedDevice;
      const entry: EventLogEntry = {
        id: createId('evt'),
        timestamp: Date.now(),
        deviceId: target.id,
        deviceName: target.name,
        severity,
        category,
        parameter,
        message,
        simulated: target.dataSource === 'simulator',
      };
      setEvents((prev) => [entry, ...prev].slice(0, MAX_IN_MEMORY_EVENTS));
      await storageRepository.appendEvent(entry);
    },
    [selectedDevice]
  );

  const setSimulationMode = useCallback(
    (mode: SimulationMode, deviceId?: string) => {
      const targetId = deviceId ?? selectedDevice.id;
      simulatorRef.current?.setSimulationMode(targetId, mode);
      setSimulationModes((prev) => ({ ...prev, [targetId]: mode }));

      // Reset offline flag when returning to active streaming mode
      if (mode !== 'sensor_offline') {
        const det = detectionStatesRef.current.get(targetId);
        if (det) det.lastSeenAt = Date.now();
        setOfflineDevices((prev) => ({ ...prev, [targetId]: false }));
      }

      const modeLabels: Record<SimulationMode, string> = {
        normal: 'Normal operating baseline',
        overvoltage: 'Overvoltage fault (>253 V critical)',
        undervoltage: 'Undervoltage brownout (<207 V critical)',
        overload: 'Overload fault (>100% rated current)',
        freq_drift: 'Frequency drift fault (outside 49.5–50.5 Hz)',
        outage: 'Power outage (0 V supply loss)',
        abnormal_usage: 'Abnormal consumption (+45% above baseline)',
        sensor_offline: 'Sensor offline (telemetry paused)',
      };

      const sev: Severity =
        mode === 'normal'
          ? 'normal'
          : mode === 'sensor_offline'
          ? 'offline'
          : mode === 'abnormal_usage'
          ? 'warning'
          : 'critical';

      void recordEvent(sev, 'simulation', 'Simulator', `Condition set: ${modeLabels[mode]}`, targetId);
      notify(`Simulated: ${mode.replace('_', ' ')} on ${targetId}`, sev === 'normal' ? 'success' : 'warning');
    },
    [selectedDevice.id, recordEvent, notify]
  );

  const injectNoiseSpike = useCallback(
    (deviceId?: string) => {
      const targetId = deviceId ?? selectedDevice.id;
      simulatorRef.current?.injectNoiseSpike(targetId);
      void recordEvent(
        'warning',
        'simulation',
        'Noise Test',
        'Injected single-sample 259.4 V glitch to verify debounce filter',
        targetId
      );
      notify(`Injected 1-sample voltage glitch on ${targetId} (watch noise filter ignore it)`, 'info');
    },
    [selectedDevice.id, recordEvent, notify]
  );

  const selectDevice = useCallback((deviceId: string) => {
    setSelectedDeviceId(deviceId);
  }, []);

  const acknowledgeAlert = useCallback(
    async (alertId: string) => {
      const updated = alertsRef.current.map((a) => (a.id === alertId ? { ...a, acknowledged: true } : a));
      alertsRef.current = updated;
      setAlerts(updated);
      const item = updated.find((a) => a.id === alertId);
      if (item) {
        await storageRepository.saveAlert(item);
        await recordEvent('normal', 'alert', item.parameter, `Alert acknowledged: ${item.title}`, item.deviceId);
      }
      notify('Alert acknowledged', 'success');
    },
    [recordEvent, notify]
  );

  const acknowledgeAllAlerts = useCallback(async () => {
    const updated = alertsRef.current.map((a) => (!a.resolved ? { ...a, acknowledged: true } : a));
    alertsRef.current = updated;
    setAlerts(updated);
    await storageRepository.saveAlerts(updated.filter((a) => !a.resolved));
    notify('All active alerts acknowledged', 'success');
  }, [notify]);

  const clearResolvedAlerts = useCallback(async () => {
    await storageRepository.clearResolvedAlerts();
    const activeOnly = alertsRef.current.filter((a) => !a.resolved);
    alertsRef.current = activeOnly;
    setAlerts(activeOnly);
    void refreshStorageCounts();
    notify('Resolved alert history cleared', 'info');
  }, [refreshStorageCounts, notify]);

  const clearEvents = useCallback(async () => {
    await storageRepository.clearEvents();
    setEvents([]);
    void refreshStorageCounts();
    notify('Event log cleared', 'info');
  }, [refreshStorageCounts, notify]);

  const clearReadings = useCallback(async () => {
    await storageRepository.clearReadings();
    setReadings([]);
    void refreshStorageCounts();
    notify('Stored telemetry history cleared', 'info');
  }, [refreshStorageCounts, notify]);

  const updateSettings = useCallback(async (updater: (prev: AppSettings) => AppSettings) => {
    const next = updater(settingsRef.current);
    settingsRef.current = next;
    setSettings(next);
    await storageRepository.saveSettings(next);
    mqttRef.current?.updateConfig(next.mqtt);
  }, []);

  const upsertDevice = useCallback(
    async (device: DeviceProfile) => {
      await storageRepository.saveDevice(device);
      setDevices((prev) => {
        const exists = prev.some((d) => d.id === device.id);
        const next = exists ? prev.map((d) => (d.id === device.id ? device : d)) : [...prev, device];
        devicesRef.current = next;
        return next;
      });
      await recordEvent('normal', 'device', 'Device Registry', `Saved device profile ${device.id} (${device.name})`, device.id);
      void refreshStorageCounts();
      notify(`Saved device ${device.id}`, 'success');
    },
    [recordEvent, refreshStorageCounts, notify]
  );

  const deleteDevice = useCallback(
    async (deviceId: string) => {
      if (devicesRef.current.length <= 1) {
        notify('At least one device must remain configured', 'warning');
        return;
      }
      await storageRepository.deleteDevice(deviceId);
      setDevices((prev) => {
        const next = prev.filter((d) => d.id !== deviceId);
        devicesRef.current = next;
        if (selectedDeviceId === deviceId && next[0]) {
          setSelectedDeviceId(next[0].id);
        }
        return next;
      });
      detectionStatesRef.current.delete(deviceId);
      await recordEvent('normal', 'device', 'Device Registry', `Removed device ${deviceId}`);
      void refreshStorageCounts();
      notify(`Removed device ${deviceId}`, 'info');
    },
    [selectedDeviceId, recordEvent, refreshStorageCounts, notify]
  );

  const toggleMute = useCallback(async () => {
    await updateSettings((prev) => ({ ...prev, soundMuted: !prev.soundMuted }));
    const mutedNow = settingsRef.current.soundMuted;
    notify(mutedNow ? 'Alert sound muted' : 'Alert sound enabled', 'info');
  }, [updateSettings, notify]);

  const testAlertSound = useCallback((severity: Exclude<Severity, 'normal'> = 'warning') => {
    alertSound.play(severity, false, settingsRef.current.soundVolume);
    notify(`Played ${severity} test chime`, 'info');
  }, [notify]);

  const connectMqtt = useCallback(() => {
    mqttRef.current?.updateConfig(settingsRef.current.mqtt);
    mqttRef.current?.start(devicesRef.current, handleIncomingSample);
    void recordEvent(
      'normal',
      'system',
      'MQTT/WS Adapter',
      `Attempting connection to ${settingsRef.current.mqtt.brokerUrl}`
    );
  }, [handleIncomingSample, recordEvent]);

  const disconnectMqtt = useCallback(() => {
    mqttRef.current?.stop();
    setMqttMessage('Disconnected — simulator remains active for simulator devices');
  }, []);

  const resetAllData = useCallback(async () => {
    await storageRepository.resetAll();
    const freshDevices = DEFAULT_DEVICES;
    const freshSettings = DEFAULT_SETTINGS;
    const freshReadings = generateSeedReadings(freshDevices, freshSettings.limits);
    const freshEvents = generateSeedEvents(freshDevices);

    await storageRepository.saveDevices(freshDevices);
    await storageRepository.saveSettings(freshSettings);
    await storageRepository.appendReadings(freshReadings);
    await storageRepository.appendEvents(freshEvents);

    detectionStatesRef.current.clear();
    const latestMap: Record<string, TelemetryReading> = {};
    for (const d of freshDevices) {
      simulatorRef.current?.setSimulationMode(d.id, 'normal');
      const devReadings = freshReadings.filter((r) => r.deviceId === d.id);
      if (devReadings.length > 0) {
        latestMap[d.id] = devReadings[devReadings.length - 1];
      }
      const st = createDeviceDetectionState();
      st.lastSeenAt = Date.now();
      detectionStatesRef.current.set(d.id, st);
    }

    setDevices(freshDevices);
    setSelectedDeviceId(freshDevices[0].id);
    setSettings(freshSettings);
    setReadings(freshReadings);
    setLatestByDevice(latestMap);
    setAlerts([]);
    alertsRef.current = [];
    setEvents(freshEvents);
    setSimulationModes({});
    setOfflineDevices({});
    void refreshStorageCounts();
    notify('All data reset to defaults', 'success');
  }, [refreshStorageCounts, notify]);

  const value: PowerWatchContextValue = {
    ready,
    devices,
    selectedDeviceId: selectedDevice.id,
    selectedDevice,
    readings,
    latestByDevice,
    activeReading,
    activePqi,
    alerts,
    activeAlertsForDevice,
    allActiveAlerts,
    events,
    settings,
    systemStatus,
    isSelectedDeviceOffline,
    simulationModes,
    selectedSimulationMode: simulationModes[selectedDevice.id] ?? 'normal',
    recentBaselinePowerW,
    mqttState,
    mqttMessage,
    storageCounts,
    toasts,
    dismissToast,
    notify,
    selectDevice,
    setSimulationMode,
    injectNoiseSpike,
    acknowledgeAlert,
    acknowledgeAllAlerts,
    clearResolvedAlerts,
    clearEvents,
    clearReadings,
    updateSettings,
    upsertDevice,
    deleteDevice,
    toggleMute,
    testAlertSound,
    recordEvent,
    refreshStorageCounts,
    resetAllData,
    connectMqtt,
    disconnectMqtt,
  };

  return <PowerWatchContext.Provider value={value}>{children}</PowerWatchContext.Provider>;
};

export function usePowerWatch(): PowerWatchContextValue {
  const ctx = useContext(PowerWatchContext);
  if (!ctx) throw new Error('usePowerWatch must be used inside PowerWatchProvider');
  return ctx;
}
