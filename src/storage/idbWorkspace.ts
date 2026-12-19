import type { WorkspaceData } from '../types/schema';

const DB_NAME = 'ecu_workbench_v26_db';
const STORE_NAME = 'workspace';
const PRIMARY_KEY = 'primary';
const DB_VERSION = 1;

function openWorkspaceDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error('Failed to open workspace IDB'));
    } catch (err) {
      reject(err instanceof Error ? err : new Error('Failed to open workspace IDB'));
    }
  });
}

export async function saveWorkspaceToIdb(data: WorkspaceData): Promise<boolean> {
  try {
    const db = await openWorkspaceDb();
    return await new Promise<boolean>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(data, PRIMARY_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('Failed to write workspace to IDB'));
      };
    });
  } catch {
    return false;
  }
}

export async function loadWorkspaceFromIdb(): Promise<WorkspaceData | null> {
  try {
    const db = await openWorkspaceDb();
    return await new Promise<WorkspaceData | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(PRIMARY_KEY);
      req.onsuccess = () => {
        db.close();
        const raw = req.result as WorkspaceData | undefined;
        if (raw && raw.schemaVersion === 26 && Array.isArray(raw.workItems)) {
          resolve(raw);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => {
        db.close();
        reject(req.error ?? new Error('Failed to read workspace from IDB'));
      };
    });
  } catch {
    return null;
  }
}

export async function clearWorkspaceFromIdb(): Promise<void> {
  try {
    const db = await openWorkspaceDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(PRIMARY_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    });
  } catch {
    // Ignore when IDB is unavailable
  }
}
