const LOCK_NAME = 'ecu_workbench_v26_write_lock';
const CHANNEL_NAME = 'ecu_workbench_v26_tab_channel';
const LEASE_KEY = 'ecu_workbench_v26_lock_lease';
const HEARTBEAT_MS = 2500;
const LEASE_TTL_MS = 8000;

interface LeaseRecord {
  tabId: string;
  ts: number;
}

interface ChannelMsg {
  type: 'TAKEOVER' | 'RELEASED' | 'STATE_COMMITTED';
  tabId: string;
  revision?: number;
}

export interface TabLockController {
  tabId: string;
  requestTakeover: () => void;
  notifyCommitted: (revision: number) => void;
  dispose: () => void;
}

export interface TabLockCallbacks {
  onRoleChange: (isWriter: boolean, reason?: string) => void;
  onRemoteCommit?: (revision: number) => void;
}

function readLease(): LeaseRecord | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(LEASE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LeaseRecord;
    if (parsed && typeof parsed.tabId === 'string' && typeof parsed.ts === 'number') {
      return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

function writeLease(tabId: string): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(LEASE_KEY, JSON.stringify({ tabId, ts: Date.now() }));
  } catch {
    // ignore
  }
}

function clearLeaseIfOwned(tabId: string): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const cur = readLease();
    if (cur?.tabId === tabId) {
      localStorage.removeItem(LEASE_KEY);
    }
  } catch {
    // ignore
  }
}

/**
 * Cross-tab exclusive write lock:
 * - Primary: Web Locks API (`navigator.locks`) for instant crash/close release.
 * - Coordination: BroadcastChannel + localStorage TTL lease fallback.
 * - Takeover immediately demotes old active tab to read-only before new tab writes.
 * - Gracefully degrades on restrictive file:// opaque origins.
 */
export function createTabLockController(
  callbacks: TabLockCallbacks
): TabLockController {
  const tabId = `tab_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  let disposed = false;
  let isWriter = false;
  let releaseWebLock: (() => void) | null = null;
  let channel: BroadcastChannel | null = null;
  let heartbeatTimer: ReturnType<typeof setInterval> | null = null;

  const setWriter = (next: boolean, reason?: string) => {
    if (disposed) return;
    if (isWriter !== next) {
      isWriter = next;
      callbacks.onRoleChange(next, reason);
    } else if (!next && reason) {
      callbacks.onRoleChange(false, reason);
    }
  };

  const releaseHold = () => {
    if (releaseWebLock) {
      const fn = releaseWebLock;
      releaseWebLock = null;
      fn();
    }
    clearLeaseIfOwned(tabId);
  };

  const tryAcquireWebLock = (steal = false) => {
    if (disposed) return;
    const locks =
      typeof navigator !== 'undefined' && 'locks' in navigator
        ? (navigator as Navigator & { locks?: LockManager }).locks
        : undefined;

    if (!locks || typeof locks.request !== 'function') {
      // Fallback: localStorage TTL lease
      const lease = readLease();
      const stale = !lease || Date.now() - lease.ts > LEASE_TTL_MS;
      if (steal || stale || lease?.tabId === tabId) {
        writeLease(tabId);
        setWriter(true);
      } else {
        setWriter(false, '检测到已在另一标签页打开，当前处于只读保护模式');
      }
      return;
    }

    try {
      const options: LockOptions = steal
        ? { mode: 'exclusive', steal: true }
        : { mode: 'exclusive', ifAvailable: true };

      locks
        .request(LOCK_NAME, options, (lock) => {
          if (disposed) return;
          if (!lock) {
            setWriter(false, '检测到已在另一标签页打开，当前处于只读保护模式');
            return;
          }
          writeLease(tabId);
          setWriter(true);
          return new Promise<void>((resolve) => {
            releaseWebLock = resolve;
          });
        })
        .catch(() => {
          // Opaque origin (e.g. restrictive file://) or AbortError after steal:
          // If steal failed because another tab stole us, stay read-only; if SecurityError, allow single-tab write.
          if (disposed) return;
          const lease = readLease();
          if (lease && lease.tabId !== tabId && Date.now() - lease.ts <= LEASE_TTL_MS) {
            setWriter(false, '检测到已在另一标签页打开，当前处于只读保护模式');
          } else {
            writeLease(tabId);
            setWriter(true);
          }
        });
    } catch {
      // SecurityError under file:// opaque origin -> single-tab safe mode
      setWriter(true);
    }
  };

  // Setup BroadcastChannel if supported
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(CHANNEL_NAME);
      channel.onmessage = (ev: MessageEvent<ChannelMsg>) => {
        if (disposed || !ev.data || ev.data.tabId === tabId) return;
        if (ev.data.type === 'TAKEOVER') {
          // Immediately demote to read-only and release lock so dual-write is impossible
          releaseHold();
          setWriter(false, '另一标签页已接管编辑权，当前窗口已自动切换为只读保护模式');
        } else if (ev.data.type === 'RELEASED') {
          if (!isWriter) {
            tryAcquireWebLock(false);
          }
        } else if (ev.data.type === 'STATE_COMMITTED' && typeof ev.data.revision === 'number') {
          callbacks.onRemoteCommit?.(ev.data.revision);
        }
      };
    }
  } catch {
    channel = null;
  }

  // Fallback storage event listener (also works across same-origin tabs without BroadcastChannel)
  const onStorage = (ev: StorageEvent) => {
    if (disposed || ev.key !== LEASE_KEY) return;
    const lease = readLease();
    if (lease && lease.tabId !== tabId && isWriter) {
      releaseHold();
      setWriter(false, '另一标签页已接管编辑权，当前窗口已自动切换为只读保护模式');
    } else if (!lease && !isWriter) {
      tryAcquireWebLock(false);
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage);
  }

  // Initial lock acquisition
  tryAcquireWebLock(false);

  // Heartbeat keeps lease fresh while active, or recovers stale crashed-tab lease
  heartbeatTimer = setInterval(() => {
    if (disposed) return;
    if (isWriter) {
      writeLease(tabId);
    } else {
      const lease = readLease();
      if (!lease || Date.now() - lease.ts > LEASE_TTL_MS) {
        tryAcquireWebLock(false);
      }
    }
  }, HEARTBEAT_MS);

  const onUnload = () => {
    releaseHold();
    try {
      channel?.postMessage({ type: 'RELEASED', tabId } satisfies ChannelMsg);
    } catch {
      // ignore
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('beforeunload', onUnload);
  }

  return {
    tabId,
    requestTakeover: () => {
      if (disposed) return;
      try {
        channel?.postMessage({ type: 'TAKEOVER', tabId } satisfies ChannelMsg);
      } catch {
        // ignore
      }
      writeLease(tabId);
      tryAcquireWebLock(true);
    },
    notifyCommitted: (revision: number) => {
      if (disposed || !isWriter) return;
      try {
        channel?.postMessage({
          type: 'STATE_COMMITTED',
          tabId,
          revision,
        } satisfies ChannelMsg);
      } catch {
        // ignore
      }
    },
    dispose: () => {
      if (disposed) return;
      disposed = true;
      if (heartbeatTimer) clearInterval(heartbeatTimer);
      if (typeof window !== 'undefined') {
        window.removeEventListener('storage', onStorage);
        window.removeEventListener('beforeunload', onUnload);
      }
      releaseHold();
      try {
        channel?.postMessage({ type: 'RELEASED', tabId } satisfies ChannelMsg);
        channel?.close();
      } catch {
        // ignore
      }
    },
  };
}
