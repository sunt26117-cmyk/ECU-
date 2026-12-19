export interface StoredFileRecord {
  id: string;
  name: string;
  type: string;
  size: number;
  dataUrl: string;
  createdAt: string;
}

const DB_NAME = 'ecu_task_files';
const STORE_NAME = 'files';
const DB_VERSION = 1;

function openFileDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable in this environment'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

export async function saveFileRecord(record: StoredFileRecord): Promise<void> {
  const db = await openFileDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to save file to IndexedDB'));
    };
  });
}

export async function getFileRecord(id: string): Promise<StoredFileRecord | null> {
  const db = await openFileDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(id);
    req.onsuccess = () => {
      db.close();
      const raw = req.result;
      if (!raw) {
        resolve(null);
        return;
      }
      // Support legacy records that might store `data` or `blob` or `dataUrl`
      const dataUrl: string =
        typeof raw.dataUrl === 'string'
          ? raw.dataUrl
          : typeof raw.data === 'string'
          ? raw.data
          : '';
      resolve({
        id: String(raw.id),
        name: String(raw.name ?? 'attachment'),
        type: String(raw.type ?? 'application/octet-stream'),
        size: Number(raw.size ?? 0),
        dataUrl,
        createdAt: String(raw.createdAt ?? new Date().toISOString()),
      });
    };
    req.onerror = () => {
      db.close();
      reject(req.error ?? new Error('Failed to read file from IndexedDB'));
    };
  });
}

export async function deleteFileRecord(id: string): Promise<void> {
  const db = await openFileDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to delete file from IndexedDB'));
    };
  });
}

export async function clearAllFileRecords(): Promise<void> {
  try {
    const db = await openFileDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('Failed to clear files from IndexedDB'));
      };
    });
  } catch {
    // Ignore if IDB unavailable
  }
}

export async function getAllFileRecords(): Promise<StoredFileRecord[]> {
  try {
    const db = await openFileDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        db.close();
        const list = Array.isArray(req.result) ? req.result : [];
        resolve(
          list.map((raw) => ({
            id: String(raw.id),
            name: String(raw.name ?? 'attachment'),
            type: String(raw.type ?? 'application/octet-stream'),
            size: Number(raw.size ?? 0),
            dataUrl:
              typeof raw.dataUrl === 'string'
                ? raw.dataUrl
                : typeof raw.data === 'string'
                ? raw.data
                : '',
            createdAt: String(raw.createdAt ?? new Date().toISOString()),
          }))
        );
      };
      req.onerror = () => {
        db.close();
        reject(req.error ?? new Error('Failed to list files from IndexedDB'));
      };
    });
  } catch {
    return [];
  }
}

export function fileToDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

export async function storeBrowserFile(file: File): Promise<{
  id: string;
  name: string;
  type: string;
  size: number;
  createdAt: string;
}> {
  const id = `file_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const dataUrl = await fileToDataUrl(file);
  const createdAt = new Date().toISOString();
  await saveFileRecord({
    id,
    name: file.name || `粘贴截图_${new Date().toISOString().slice(11, 19).replace(/:/g, '')}.png`,
    type: file.type || 'application/octet-stream',
    size: file.size,
    dataUrl,
    createdAt,
  });
  return {
    id,
    name: file.name || `粘贴截图_${new Date().toISOString().slice(11, 19).replace(/:/g, '')}.png`,
    type: file.type || 'application/octet-stream',
    size: file.size,
    createdAt,
  };
}
