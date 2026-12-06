/**
 * IndexedDB Offline Queue: persists offline actions and synchronizes upon reconnect.
 */

const DB_NAME = 'asha_saathi_offline_db';
const DB_VERSION = 1;
const STORE_NAME = 'pending_sync';

export interface QueuedItem {
  id?: number;
  type: string;
  payload: any;
  timestamp: string;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      return reject(new Error('IndexedDB not supported'));
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id', autoIncrement: true });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function enqueueOfflineAction(type: string, payload: any): Promise<number> {
  try {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const item: QueuedItem = {
        type,
        payload,
        timestamp: new Date().toISOString()
      };
      const req = store.add(item);
      req.onsuccess = () => resolve(req.result as number);
      req.onerror = () => reject(req.error);
    });
  } catch (e) {
    console.warn('Failed to enqueue offline item in IndexedDB:', e);
    return -1;
  }
}

export async function getPendingOfflineActions(): Promise<QueuedItem[]> {
  try {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result as QueuedItem[]);
      req.onerror = () => reject(req.error);
    });
  } catch (e) {
    return [];
  }
}

export async function clearPendingOfflineActions(): Promise<void> {
  try {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.clear();
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch (e) {}
}

export async function replayOfflineQueue(
  sendFn: (msg: any) => void
): Promise<number> {
  const items = await getPendingOfflineActions();
  if (items.length === 0) return 0;

  console.log(`[OfflineQueue] Replaying ${items.length} queued actions upon reconnection.`);
  for (const item of items) {
    sendFn(item.payload);
  }

  await clearPendingOfflineActions();
  return items.length;
}
