import type { WorkspaceData } from '../types/schema';
import {
  clearWorkspaceFromIdb,
  loadWorkspaceFromIdb,
  saveWorkspaceToIdb,
} from './idbWorkspace';

export const V26_STORAGE_KEY = 'ecu_workbench_v26_state';
export const V26_PENDING_JOURNAL_KEY = 'ecu_workbench_v26_pending_journal';
export const V26_META_KEY = 'ecu_workbench_v26_meta';
export const V26_LAST_ACTIVE_KEY = 'ecu_workbench_v26_last_active';

// Cap synchronous localStorage safety journal well below 5MB browser quota
const MAX_LOCAL_JOURNAL_CHARS = 1_500_000;

interface StorageMeta {
  revision: number;
  theme?: 'light' | 'dark';
  updatedAt: string;
}

export function readLastActiveAt(): string | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(V26_LAST_ACTIVE_KEY);
  } catch {
    return null;
  }
}

export function writeLastActiveAt(iso: string = new Date().toISOString()): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(V26_LAST_ACTIVE_KEY, iso);
  } catch {
    // Never break app for tiny heartbeat key
  }
}

function isValidV26(obj: unknown): obj is WorkspaceData {
  return Boolean(
    obj &&
      typeof obj === 'object' &&
      (obj as WorkspaceData).schemaVersion === 26 &&
      Array.isArray((obj as WorkspaceData).workItems)
  );
}

function getRevision(data: WorkspaceData | null): number {
  return data?.revision ?? 0;
}

export interface PersistenceController {
  scheduleSave: (data: WorkspaceData) => void;
  flushNow: (data?: WorkspaceData) => boolean;
  loadSaved: () => WorkspaceData | null;
  hydrateFromIdb: () => Promise<WorkspaceData | null>;
  clearAllStores: () => Promise<void>;
  getLastError: () => string | null;
  clearError: () => void;
}

/**
 * Dual-layer persistence with monotonic revision & bounded journal:
 * - Primary store: IndexedDB (`ecu_workbench_v26_db`) breaks the 5MB localStorage limit.
 * - Micro localStorage layer: stores lightweight meta + bounded unflushed draft journal for
 *   synchronous `beforeunload` safety, cleared immediately after IndexedDB commits.
 * - `lastActiveAt` lives in its own standalone tiny key so heartbeats never serialize full state.
 */
export function createPersistenceController(
  onWriteError?: (message: string) => void,
  onCommitted?: (revision: number, snapshot: WorkspaceData) => void
): PersistenceController {
  let pendingData: WorkspaceData | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let lastError: string | null = null;
  let idbWriteSeq = 0;

  const writeMeta = (data: WorkspaceData) => {
    try {
      if (typeof localStorage === 'undefined') return;
      const meta: StorageMeta = {
        revision: data.revision ?? 0,
        theme: data.settings.theme,
        updatedAt: new Date().toISOString(),
      };
      localStorage.setItem(V26_META_KEY, JSON.stringify(meta));
    } catch {
      // ignore tiny meta error
    }
  };

  const writeBoundedJournalSync = (data: WorkspaceData): boolean => {
    try {
      if (typeof localStorage === 'undefined') return true;
      writeMeta(data);
      const serialized = JSON.stringify(data);
      if (serialized.length <= MAX_LOCAL_JOURNAL_CHARS) {
        localStorage.setItem(V26_PENDING_JOURNAL_KEY, serialized);
        // Clean legacy full mirror key once journal + IDB are active to reclaim quota
        try {
          localStorage.removeItem(V26_STORAGE_KEY);
        } catch {
          // ignore
        }
      } else {
        // Too large for localStorage journal: rely on IDB and remove stale small mirror
        try {
          localStorage.removeItem(V26_PENDING_JOURNAL_KEY);
          localStorage.removeItem(V26_STORAGE_KEY);
        } catch {
          // ignore
        }
      }
      lastError = null;
      return true;
    } catch (err) {
      const isSecurity = err instanceof DOMException && err.name === 'SecurityError';
      if (isSecurity) {
        // Restricted file:// or opaque origin blocks localStorage; silently defer to IDB / in-memory state
        return true;
      }
      const isQuota =
        err instanceof DOMException &&
        (err.name === 'QuotaExceededError' || err.code === 22 || err.code === 1014);
      if (isQuota) {
        // Reclaim legacy key and rely on IndexedDB
        try {
          localStorage.removeItem(V26_STORAGE_KEY);
          localStorage.removeItem(V26_PENDING_JOURNAL_KEY);
        } catch {
          // ignore
        }
        return true;
      }
      const msg = `本地存储写入异常（${err instanceof Error ? err.message : '未知错误'}），当前草稿已保留在内存中，请立即导出 JSON 备份。`;
      lastError = msg;
      onWriteError?.(msg);
      return false;
    }
  };

  const commitToIdbAsync = (data: WorkspaceData) => {
    const seq = ++idbWriteSeq;
    saveWorkspaceToIdb(data)
      .then((ok) => {
        if (!ok) {
          // IDB unavailable (e.g. private mode / restricted file://) -> keep journal in localStorage as fallback
          try {
            if (typeof localStorage !== 'undefined') {
              localStorage.setItem(V26_STORAGE_KEY, JSON.stringify(data));
            }
          } catch {
            const msg =
              'IndexedDB 不可用且 localStorage 空间不足，当前草稿已保留在内存中，请立即导出 JSON 备份。';
            lastError = msg;
            onWriteError?.(msg);
          }
          return;
        }
        // Only clear pending journal if no newer write superseded this one
        if (seq === idbWriteSeq) {
          try {
            if (typeof localStorage !== 'undefined') {
              localStorage.removeItem(V26_PENDING_JOURNAL_KEY);
            }
          } catch {
            // ignore
          }
        }
        onCommitted?.(data.revision ?? 0, data);
      })
      .catch(() => {
        // Keep bounded journal intact for next recovery
      });
  };

  const flushNow = (explicitData?: WorkspaceData): boolean => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    const target = explicitData ?? pendingData;
    pendingData = null;
    if (!target) return true;
    const syncOk = writeBoundedJournalSync(target);
    commitToIdbAsync(target);
    return syncOk;
  };

  const scheduleSave = (data: WorkspaceData) => {
    pendingData = data;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      if (pendingData) {
        const snapshot = pendingData;
        pendingData = null;
        writeBoundedJournalSync(snapshot);
        commitToIdbAsync(snapshot);
      }
    }, 350);
  };

  const readSyncCandidate = (): WorkspaceData | null => {
    const candidates: WorkspaceData[] = [];
    try {
      if (typeof localStorage !== 'undefined') {
        for (const key of [V26_PENDING_JOURNAL_KEY, V26_STORAGE_KEY]) {
          try {
            const raw = localStorage.getItem(key);
            if (raw) {
              const parsed = JSON.parse(raw);
              if (isValidV26(parsed)) candidates.push(parsed);
            }
          } catch {
            // ignore corrupted candidate
          }
        }
      }
    } catch {
      // Restricted file:// or opaque origin blocks localStorage access
    }
    if (typeof window !== 'undefined') {
      const preload = (window as unknown as { __ECU_V26_PRELOAD__?: unknown })
        .__ECU_V26_PRELOAD__;
      if (isValidV26(preload)) {
        candidates.push(preload);
      }
    }
    if (candidates.length === 0) return null;
    candidates.sort((a, b) => getRevision(b) - getRevision(a));
    return candidates[0];
  };

  const hydrateFromIdb = async (): Promise<WorkspaceData | null> => {
    const idbData = await loadWorkspaceFromIdb();
    const syncCandidate = readSyncCandidate();

    if (!idbData && !syncCandidate) return null;
    if (idbData && !syncCandidate) return idbData;
    if (!idbData && syncCandidate) {
      // Seed IDB from legacy localStorage or preload
      await saveWorkspaceToIdb(syncCandidate);
      return syncCandidate;
    }

    // Both exist: strictly pick higher monotonic revision (tie prefers IDB)
    const idbRev = getRevision(idbData);
    const syncRev = getRevision(syncCandidate);
    if (syncRev > idbRev && syncCandidate) {
      await saveWorkspaceToIdb(syncCandidate);
      try {
        localStorage.removeItem(V26_PENDING_JOURNAL_KEY);
      } catch {
        // ignore
      }
      return syncCandidate;
    }
    return idbData;
  };

  const clearAllStores = async () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    pendingData = null;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(V26_STORAGE_KEY);
        localStorage.removeItem(V26_PENDING_JOURNAL_KEY);
        localStorage.removeItem(V26_META_KEY);
      }
    } catch {
      // ignore
    }
    await clearWorkspaceFromIdb();
  };

  return {
    scheduleSave,
    flushNow,
    loadSaved: readSyncCandidate,
    hydrateFromIdb,
    clearAllStores,
    getLastError: () => lastError,
    clearError: () => {
      lastError = null;
    },
  };
}
