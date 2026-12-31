import type {
  ActiveAlert,
  AppSettings,
  DeviceProfile,
  EventLogEntry,
  TelemetryReading,
} from '../../types/power';
import type { StorageRepository } from './repository';

const DB_NAME = 'powerwatch_detector_db';
const DB_VERSION = 1;

const STORES = {
  devices: 'devices',
  readings: 'readings',
  alerts: 'alerts',
  events: 'events',
  settings: 'settings',
} as const;

function reqToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'));
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
  });
}

export class IndexedDbRepository implements StorageRepository {
  private db: IDBDatabase | null = null;
  private pruneCounter = 0;

  async init(): Promise<void> {
    if (this.db) return;
    this.db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORES.devices)) {
          db.createObjectStore(STORES.devices, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORES.readings)) {
          const store = db.createObjectStore(STORES.readings, { keyPath: 'id' });
          store.createIndex('by_device_ts', ['deviceId', 'timestamp']);
          store.createIndex('by_ts', 'timestamp');
        }
        if (!db.objectStoreNames.contains(STORES.alerts)) {
          const store = db.createObjectStore(STORES.alerts, { keyPath: 'id' });
          store.createIndex('by_startTime', 'startTime');
        }
        if (!db.objectStoreNames.contains(STORES.events)) {
          const store = db.createObjectStore(STORES.events, { keyPath: 'id' });
          store.createIndex('by_ts', 'timestamp');
        }
        if (!db.objectStoreNames.contains(STORES.settings)) {
          db.createObjectStore(STORES.settings, { keyPath: 'id' });
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'));
    });
  }

  private getDb(): IDBDatabase {
    if (!this.db) throw new Error('IndexedDB not initialized. Call init() first.');
    return this.db;
  }

  async getDevices(): Promise<DeviceProfile[]> {
    const tx = this.getDb().transaction(STORES.devices, 'readonly');
    const items = await reqToPromise<DeviceProfile[]>(tx.objectStore(STORES.devices).getAll());
    return items.sort((a, b) => a.createdAt - b.createdAt);
  }

  async saveDevice(device: DeviceProfile): Promise<void> {
    const tx = this.getDb().transaction(STORES.devices, 'readwrite');
    tx.objectStore(STORES.devices).put(device);
    await txDone(tx);
  }

  async saveDevices(devices: DeviceProfile[]): Promise<void> {
    const tx = this.getDb().transaction(STORES.devices, 'readwrite');
    const store = tx.objectStore(STORES.devices);
    for (const d of devices) store.put(d);
    await txDone(tx);
  }

  async deleteDevice(deviceId: string): Promise<void> {
    const tx = this.getDb().transaction(STORES.devices, 'readwrite');
    tx.objectStore(STORES.devices).delete(deviceId);
    await txDone(tx);
  }

  async getSettings(): Promise<AppSettings | null> {
    const tx = this.getDb().transaction(STORES.settings, 'readonly');
    const res = await reqToPromise<AppSettings | undefined>(tx.objectStore(STORES.settings).get('default'));
    return res ?? null;
  }

  async saveSettings(settings: AppSettings): Promise<void> {
    const tx = this.getDb().transaction(STORES.settings, 'readwrite');
    tx.objectStore(STORES.settings).put({ ...settings, id: 'default' });
    await txDone(tx);
  }

  async appendReading(reading: TelemetryReading, maxPerDevice = 1200): Promise<void> {
    const tx = this.getDb().transaction(STORES.readings, 'readwrite');
    tx.objectStore(STORES.readings).put(reading);
    await txDone(tx);

    this.pruneCounter += 1;
    if (this.pruneCounter % 60 === 0) {
      await this.pruneDeviceReadings(reading.deviceId, maxPerDevice);
    }
  }

  private async pruneDeviceReadings(deviceId: string, maxCount: number): Promise<void> {
    const tx = this.getDb().transaction(STORES.readings, 'readwrite');
    const idx = tx.objectStore(STORES.readings).index('by_device_ts');
    const range = IDBKeyRange.bound([deviceId, 0], [deviceId, Number.MAX_SAFE_INTEGER]);
    const keys = await reqToPromise<IDBValidKey[]>(idx.getAllKeys(range));
    if (keys.length > maxCount) {
      const toDelete = keys.slice(0, keys.length - maxCount);
      const store = tx.objectStore(STORES.readings);
      for (const k of toDelete) {
        store.delete(k);
      }
    }
    await txDone(tx);
  }

  async appendReadings(readings: TelemetryReading[]): Promise<void> {
    if (readings.length === 0) return;
    const tx = this.getDb().transaction(STORES.readings, 'readwrite');
    const store = tx.objectStore(STORES.readings);
    for (const r of readings) store.put(r);
    await txDone(tx);
  }

  async getReadings(deviceId?: string, sinceTs = 0): Promise<TelemetryReading[]> {
    const tx = this.getDb().transaction(STORES.readings, 'readonly');
    const store = tx.objectStore(STORES.readings);
    let items: TelemetryReading[];
    if (deviceId) {
      const range = IDBKeyRange.bound([deviceId, sinceTs], [deviceId, Number.MAX_SAFE_INTEGER]);
      items = await reqToPromise<TelemetryReading[]>(store.index('by_device_ts').getAll(range));
    } else if (sinceTs > 0) {
      const range = IDBKeyRange.lowerBound(sinceTs);
      items = await reqToPromise<TelemetryReading[]>(store.index('by_ts').getAll(range));
    } else {
      items = await reqToPromise<TelemetryReading[]>(store.getAll());
    }
    return items.sort((a, b) => a.timestamp - b.timestamp);
  }

  async clearReadings(): Promise<void> {
    const tx = this.getDb().transaction(STORES.readings, 'readwrite');
    tx.objectStore(STORES.readings).clear();
    await txDone(tx);
  }

  async getAlerts(): Promise<ActiveAlert[]> {
    const tx = this.getDb().transaction(STORES.alerts, 'readonly');
    const items = await reqToPromise<ActiveAlert[]>(tx.objectStore(STORES.alerts).getAll());
    return items.sort((a, b) => b.startTime - a.startTime);
  }

  async saveAlert(alert: ActiveAlert): Promise<void> {
    const tx = this.getDb().transaction(STORES.alerts, 'readwrite');
    tx.objectStore(STORES.alerts).put(alert);
    await txDone(tx);
  }

  async saveAlerts(alerts: ActiveAlert[]): Promise<void> {
    if (alerts.length === 0) return;
    const tx = this.getDb().transaction(STORES.alerts, 'readwrite');
    const store = tx.objectStore(STORES.alerts);
    for (const a of alerts) store.put(a);
    await txDone(tx);
  }

  async clearResolvedAlerts(): Promise<void> {
    const alerts = await this.getAlerts();
    const tx = this.getDb().transaction(STORES.alerts, 'readwrite');
    const store = tx.objectStore(STORES.alerts);
    for (const a of alerts) {
      if (a.resolved) store.delete(a.id);
    }
    await txDone(tx);
  }

  async getEvents(limit = 500): Promise<EventLogEntry[]> {
    const tx = this.getDb().transaction(STORES.events, 'readonly');
    const items = await reqToPromise<EventLogEntry[]>(tx.objectStore(STORES.events).getAll());
    return items.sort((a, b) => b.timestamp - a.timestamp).slice(0, limit);
  }

  async appendEvent(event: EventLogEntry): Promise<void> {
    const tx = this.getDb().transaction(STORES.events, 'readwrite');
    tx.objectStore(STORES.events).put(event);
    await txDone(tx);
  }

  async appendEvents(events: EventLogEntry[]): Promise<void> {
    if (events.length === 0) return;
    const tx = this.getDb().transaction(STORES.events, 'readwrite');
    const store = tx.objectStore(STORES.events);
    for (const e of events) store.put(e);
    await txDone(tx);
  }

  async clearEvents(): Promise<void> {
    const tx = this.getDb().transaction(STORES.events, 'readwrite');
    tx.objectStore(STORES.events).clear();
    await txDone(tx);
  }

  async getCounts(): Promise<{
    devices: number;
    readings: number;
    alerts: number;
    events: number;
  }> {
    const tx = this.getDb().transaction(
      [STORES.devices, STORES.readings, STORES.alerts, STORES.events],
      'readonly'
    );
    const [devices, readings, alerts, events] = await Promise.all([
      reqToPromise<number>(tx.objectStore(STORES.devices).count()),
      reqToPromise<number>(tx.objectStore(STORES.readings).count()),
      reqToPromise<number>(tx.objectStore(STORES.alerts).count()),
      reqToPromise<number>(tx.objectStore(STORES.events).count()),
    ]);
    return { devices, readings, alerts, events };
  }

  async resetAll(): Promise<void> {
    const tx = this.getDb().transaction(
      [STORES.devices, STORES.readings, STORES.alerts, STORES.events, STORES.settings],
      'readwrite'
    );
    tx.objectStore(STORES.devices).clear();
    tx.objectStore(STORES.readings).clear();
    tx.objectStore(STORES.alerts).clear();
    tx.objectStore(STORES.events).clear();
    tx.objectStore(STORES.settings).clear();
    await txDone(tx);
  }
}

export const storageRepository: StorageRepository = new IndexedDbRepository();
