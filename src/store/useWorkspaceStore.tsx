import { referencedFiles } from '../storage/attachmentReferences';
import { deleteFileRecord } from '../storage/idbFiles';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  createDefaultVModelMap,
  createDemoSeedData,
  formatDateISO,
} from '../data/demoSeed';
import { isRetiredRecommendation } from '../data/principlesSeed';
import { sanitizeLegacyContactPlaceholders } from '../data/sceneGuidesSeed';
import {
  reconcileLegacyCompletedLinks,
  syncWorkspaceOnEcrChecklistToggle,
  syncWorkspaceOnVModelItemChange,
  syncWorkspaceOnWorkItemUpdate,
} from '../engines/syncEngine';
import type { CsvImportPreview } from '../engines/csvCodec';
import {
  buildNextRecurringWorkItem,
  canTransitionWorkItemStatus,
  convertWorkItemKindPure,
} from '../engines/recurrenceEngine';
import {
  acknowledgeReminderOnItem,
  cancelReminderOnItem,
  detectMissedWhileAway,
  playOfflineAlertChime,
  scanDueReminders,
  snoozeReminderOnItem,
  type FiredReminderEntry,
} from '../engines/reminderEngine';
import {
  exportFullBackupJson,
  exportPreMigrationSnapshot,
  isBackupOverdue,
  restoreAttachmentsFromBackup,
} from '../storage/backup';
import { clearAllFileRecords, getAllFileRecords } from '../storage/idbFiles';
import {
  buildMigrationPreview,
  detectLegacyLocalStorage,
  isLegacyBackupPayload,
  verifyMigrationIntegrity,
} from '../storage/migration';
import {
  createPersistenceController,
  readLastActiveAt,
  V26_STORAGE_KEY,
  writeLastActiveAt,
} from '../storage/persistence';
import { createTabLockController, type TabLockController } from '../storage/tabLock';
import {
  clearSampleDataPure,
  cycleVModelState,
  sanitizeGuideRuns,
  deleteProjectWithStrategyPure,
  getVModelItemState,
  pickNextProjectColor,
  renameProjectCascadePure,
  resolveVModelStages,
  type DeleteProjectStrategy,
} from '../engines/workspaceConfigEngine';
import type {
  AttachmentMeta,
  CollabContact,
  EcrHistoryEntry,
  EngineeringDecision,
  ExperienceRecord,
  MigrationPreviewReport,
  NavTab,
  PrincipleItem,
  ProjectColorKey,
  ProjectProfile,
  PrototypeRecord,
  QuickNote,
  ReminderItem,
  ReminderLevel,
  ReminderRepeat,
  SceneGuide,
  GuideRun,
  VModelCheckItem,
  WorkItem,
  WorkItemKind,
  WorkspaceBackupV26,
  WorkspaceCustomConfig,
  WorkspaceData,
  WorkspaceSettings,
} from '../types/schema';

export interface CompletionPromptState {
  item: WorkItem;
}

export interface ToastNoticeAction {
  label: string;
  onClick: () => void;
}

export interface ToastNotice {
  id: string;
  message: string;
  tone?: 'info' | 'warning' | 'error';
  action?: ToastNoticeAction;
}

export interface FocusFieldRequest {
  itemId: string;
  field: 'verificationEvidence' | 'title';
  ts: number;
}

export type LibraryTab = 'guide' | 'knowledge' | 'mind';

export interface MindModeRequest {
  mode: 'calm' | 'quick' | 'deep';
  ts: number;
}

const LAST_LIBRARY_TAB_KEY = 'ecu_v26_last_library_tab';

function isLibraryTab(tab: string | null | undefined): tab is LibraryTab {
  return tab === 'guide' || tab === 'knowledge' || tab === 'mind';
}

function normalizeLoadedWorkspace(ws: WorkspaceData): WorkspaceData {
  const cleanedContacts = sanitizeLegacyContactPlaceholders(ws.contacts);
  const withContacts =
    cleanedContacts === ws.contacts ? ws : { ...ws, contacts: cleanedContacts };
  const principles = (withContacts.principles ?? []).filter((item) => !isRetiredRecommendation(item));
  const withoutRetiredBooks =
    principles.length === withContacts.principles?.length
      ? withContacts
      : { ...withContacts, principles };
  return reconcileLegacyCompletedLinks(sanitizeGuideRuns(withoutRetiredBooks));
}

interface WorkspaceContextValue {
  data: WorkspaceData;
  todayDate: string;
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  lastLibraryTab: LibraryTab;
  mindModeRequest: MindModeRequest | null;
  openMindQuickMode: () => void;
  clearMindModeRequest: () => void;
  quickCaptureTrigger: number;
  requestQuickCapture: () => void;
  selectedItemId: string | null;
  selectItem: (id: string | null) => void;
  focusFieldRequest: FocusFieldRequest | null;
  requestFocusField: (itemId: string, field: FocusFieldRequest['field']) => void;
  clearFocusFieldRequest: () => void;
  flushNow: () => boolean;
  lastSavedAt: number | null;
  storageError: string | null;
  dismissStorageError: () => void;
  backupOverdue: boolean;
  // Cross-tab read-only protection
  isReadOnlyTab: boolean;
  readOnlyReason: string | null;
  takeoverWriteLock: () => Promise<void>;
  // Modals & Drawers
  commandPaletteOpen: boolean;
  setCommandPaletteOpen: (open: boolean) => void;
  shortcutHelpOpen: boolean;
  setShortcutHelpOpen: (open: boolean) => void;
  eveningReviewOpen: boolean;
  setEveningReviewOpen: (open: boolean) => void;
  meetingModalOpen: boolean;
  setMeetingModalOpen: (open: boolean) => void;
  settingsModalOpen: boolean;
  setSettingsModalOpen: (open: boolean) => void;
  guideQuickDrawerOpen: boolean;
  setGuideQuickDrawerOpen: (open: boolean) => void;
  previewAttachment: AttachmentMeta | null;
  setPreviewAttachment: (att: AttachmentMeta | null) => void;
  // Migration & CSV import
  migrationPreview: MigrationPreviewReport | null;
  dismissMigrationPreview: () => void;
  confirmMigration: () => void;
  importJsonFile: (file: File) => Promise<void>;
  applyCsvImport: (preview: CsvImportPreview) => { inserted: number; updated: number };
  // Reminders
  firedReminders: FiredReminderEntry[];
  missedWhileAwayCount: number;
  reminderCenterOpen: boolean;
  setReminderCenterOpen: (v: boolean) => void;
  addReminder: (
    itemId: string,
    triggerAt: string,
    level: ReminderLevel,
    note?: string,
    repeat?: ReminderRepeat
  ) => void;
  acknowledgeReminder: (
    itemId: string,
    reminderId: string,
    nextFollowUpAt?: string
  ) => void;
  snoozeReminder: (itemId: string, reminderId: string, newTriggerAt: string) => void;
  cancelReminder: (itemId: string, reminderId: string) => void;
  // Work Items CRUD
  createWorkItem: (
    partial: Partial<WorkItem> & { title: string; kind?: WorkItemKind }
  ) => WorkItem;
  removeAttachment: (itemId: string, fileId: string) => void;
  updateWorkItem: (id: string, patch: Partial<WorkItem>) => boolean;
  deleteWorkItem: (id: string) => void;
  toggleCompleteWorkItem: (id: string) => boolean;
  convertWorkItemKind: (
    id: string,
    targetKind: Extract<WorkItemKind, 'task' | 'issue'>
  ) => void;
  createLinkedWorkItem: (
    parentId: string,
    kind: Extract<WorkItemKind, 'task' | 'issue'>
  ) => WorkItem | null;
  addWorkItemLog: (itemId: string, text: string) => void;
  toggleFocusForDate: (date: string, itemId: string, mode?: 'toggle' | 'current' | 'add') => void;
  setFocusIdsForDate: (date: string, ids: string[]) => void;
  markEveningChecked: (date: string) => void;
  completionPrompt: CompletionPromptState | null;
  dismissCompletionPrompt: () => void;
  // Pending Knowledge Inbox & Prefill
  pendingKnowledgeItems: WorkItem[];
  removePendingKnowledge: (itemId: string) => void;
  prefillExperienceSource: WorkItem | null;
  startExperienceFromWorkItem: (item: WorkItem) => void;
  clearPrefillExperienceSource: () => void;
  // Projects & V-Model & Prototypes & ECR
  addProject: (
    name: string,
    phase: ProjectProfile['phase'],
    goal: string,
    color?: ProjectColorKey
  ) => void;
  updateProject: (projectName: string, patch: Partial<ProjectProfile>) => void;
  renameAndUpdateProject: (
    oldName: string,
    patch: Partial<ProjectProfile>
  ) => { ok: boolean; error?: string };
  deleteProject: (
    projectName: string,
    strategy: DeleteProjectStrategy
  ) => { ok: boolean; error?: string };
  setActiveProject: (name: string) => void;
  toggleVModelItem: (projectName: string, stageId: string, itemId: string) => void;
  cycleVModelItemState: (projectName: string, stageId: string, itemId: string) => void;
  updateVModelItem: (
    projectName: string,
    stageId: string,
    itemId: string,
    patch: Partial<VModelCheckItem>
  ) => void;
  addVModelItem: (projectName: string, stageId: string, text: string) => void;
  deleteVModelItem: (projectName: string, stageId: string, itemId: string) => void;
  addPrototype: (proto: Omit<PrototypeRecord, 'id' | 'updatedAt'>) => void;
  updatePrototype: (id: string, patch: Partial<PrototypeRecord>) => void;
  deletePrototype: (id: string) => void;
  addEcrHistory: (entry: Omit<EcrHistoryEntry, 'id' | 'createdAt'>) => void;
  toggleEcrChecklist: (key: string) => void;
  // Custom Rules & Sample Cleanup
  updateCustomConfig: (
    updater: (prev: WorkspaceCustomConfig) => WorkspaceCustomConfig
  ) => void;
  resetEcrConfigToDefault: () => void;
  clearSampleData: () => void;
  // Guides & Contacts
  saveGuideRun: (run: GuideRun) => void;
  upsertSceneGuide: (guide: SceneGuide) => void;
  deleteSceneGuide: (id: string) => void;
  reorderSceneGuide: (id: string, direction: 'up' | 'down') => void;
  upsertContact: (contact: CollabContact) => void;
  deleteContact: (id: string) => void;
  // Knowledge (EDR / Experience / Notes)
  upsertDecision: (
    dec: Omit<EngineeringDecision, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ) => EngineeringDecision;
  deleteDecision: (id: string) => void;
  upsertExperience: (
    exp: Omit<ExperienceRecord, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ) => ExperienceRecord;
  toggleExperienceStar: (id: string) => void;
  deleteExperience: (id: string) => void;
  upsertNote: (
    note: Omit<QuickNote, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ) => QuickNote;
  deleteNote: (id: string) => void;
  // Principles
  togglePrincipleFavorite: (id: string) => void;
  addCustomPrinciple: (title: string, content: string, favorite?: boolean) => void;
  deletePrinciple: (id: string) => void;
  // Settings & Notices
  updateSettings: (patch: Partial<WorkspaceSettings>) => void;
  toggleTheme: () => void;
  notice: ToastNotice | null;
  notices: ToastNotice[];
  dismissNotice: (id?: string) => void;
  showNotice: (
    message: string,
    tone?: ToastNotice['tone'],
    options?: { action?: ToastNoticeAction; durationMs?: number }
  ) => string;
  resetDemoData: () => void;
  resetDemoDataWithBackup: () => Promise<{ ok: boolean; backupFilename?: string; error?: string }>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function generateWorkItemId(kind: WorkItemKind, existing: WorkItem[]): string {
  const prefix = kind === 'issue' ? 'ISS' : kind === 'quickMemo' ? 'MEMO' : 'HW';
  const used = new Set(existing.map((it) => it.id));
  let maxNum = 0;
  for (const it of existing) {
    const m = it.id.match(new RegExp(`^${prefix}-(\\d+)$`));
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  let candidateNum = maxNum + 1;
  let candidate = `${prefix}-${String(candidateNum).padStart(3, '0')}`;
  while (used.has(candidate)) {
    candidateNum += 1;
    candidate = `${prefix}-${String(candidateNum).padStart(3, '0')}`;
  }
  return candidate;
}

export function isEditableEventTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest('[contenteditable="true"]'));
}

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [storageError, setStorageError] = useState<string | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const [todayDate, setTodayDate] = useState<string>(() => formatDateISO(new Date()));
  const [isReadOnlyTab, setIsReadOnlyTab] = useState(false);
  const [readOnlyReason, setReadOnlyReason] = useState<string | null>(null);
  const isReadOnlyRef = useRef(false);
  isReadOnlyRef.current = isReadOnlyTab;

  const tabLockRef = useRef<TabLockController | null>(null);

  // A failed metadata write must never leave a saved workspace pointing to deleted files.
  const pendingFileDeletes = useRef(new Set<string>());
  const persistenceRef = useRef(
    createPersistenceController(
      (msg) => setStorageError(msg),
      (revision, snapshot) => {
        setLastSavedAt(Date.now());
        tabLockRef.current?.notifyCommitted(revision);
        if (snapshot !== dataRef.current || isReadOnlyRef.current || !pendingFileDeletes.current.size) return;
        const { ids } = referencedFiles(snapshot);
        for (const id of pendingFileDeletes.current) {
          if (!ids.has(id)) {
            deleteFileRecord(id).catch(() => setStorageError('附件已解除关联，但本地文件清理失败。'));
          }
        }
        pendingFileDeletes.current.clear();
      }
    )
  );

  const [data, setData] = useState<WorkspaceData>(() => {
    const saved = persistenceRef.current.loadSaved();
    if (saved) return normalizeLoadedWorkspace(saved);
    return createDemoSeedData();
  });

  const dataRef = useRef<WorkspaceData>(data);
  dataRef.current = data;

  // Hydration gate: queue mutations arriving before IndexedDB resolves so we never clobber newer IDB data
  const hydratedRef = useRef(false);
  const pendingHydrationUpdatersRef = useRef<
    Array<{ updater: (prev: WorkspaceData) => WorkspaceData; immediate: boolean }>
  >([]);

  // Workspace replacement must discard any cached form belonging to the previous dataset.
  const [workspaceGeneration, setWorkspaceGeneration] = useState(0);
  const [activeTab, setActiveTabState] = useState<NavTab>('today');
  const [lastLibraryTab, setLastLibraryTab] = useState<LibraryTab>(() => {
    try {
      const saved =
        typeof localStorage !== 'undefined'
          ? localStorage.getItem(LAST_LIBRARY_TAB_KEY)
          : null;
      return isLibraryTab(saved) ? saved : 'knowledge';
    } catch {
      return 'knowledge';
    }
  });
  const [mindModeRequest, setMindModeRequest] = useState<MindModeRequest | null>(null);

  const setActiveTab = useCallback((tab: NavTab) => {
    setActiveTabState(tab);
    if (isLibraryTab(tab)) {
      setLastLibraryTab(tab);
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(LAST_LIBRARY_TAB_KEY, tab);
        }
      } catch {
        // ignore storage quota / private mode error
      }
    }
  }, []);

  const openMindQuickMode = useCallback(() => {
    setActiveTab('mind');
    setMindModeRequest({ mode: 'quick', ts: Date.now() });
  }, [setActiveTab]);

  const clearMindModeRequest = useCallback(() => {
    setMindModeRequest(null);
  }, []);

  const [quickCaptureTrigger, setQuickCaptureTrigger] = useState(0);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [focusFieldRequest, setFocusFieldRequest] = useState<FocusFieldRequest | null>(
    null
  );
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [shortcutHelpOpen, setShortcutHelpOpen] = useState(false);
  const [eveningReviewOpen, setEveningReviewOpen] = useState(false);
  const [meetingModalOpen, setMeetingModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [guideQuickDrawerOpen, setGuideQuickDrawerOpen] = useState(false);
  const [previewAttachment, setPreviewAttachment] = useState<AttachmentMeta | null>(null);
  const [migrationPreview, setMigrationPreview] = useState<MigrationPreviewReport | null>(
    null
  );
  const [firedReminders, setFiredReminders] = useState<FiredReminderEntry[]>([]);
  const [missedWhileAwayCount, setMissedWhileAwayCount] = useState(0);
  const missedKeys = useRef(new Set<string>());
  const [hydrated, setHydrated] = useState(false);
  const [roleKnown, setRoleKnown] = useState(false);
  const [reminderCenterOpen, setReminderCenterOpen] = useState(false);
  const [completionPrompt, setCompletionPrompt] = useState<CompletionPromptState | null>(
    null
  );
  const [prefillExperienceSource, setPrefillExperienceSource] =
    useState<WorkItem | null>(null);

  // Multi-slot Undo Toast Queue (up to 4 visible, each independently dismissible/undoable)
  const [notices, setNotices] = useState<ToastNotice[]>([]);
  const noticeTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const dismissNotice = useCallback((id?: string) => {
    if (!id) {
      for (const t of noticeTimersRef.current.values()) clearTimeout(t);
      noticeTimersRef.current.clear();
      setNotices([]);
      return;
    }
    const timer = noticeTimersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      noticeTimersRef.current.delete(id);
    }
    setNotices((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const showNotice = useCallback(
    (
      message: string,
      tone: ToastNotice['tone'] = 'info',
      options?: { action?: ToastNoticeAction; durationMs?: number }
    ): string => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const duration = options?.durationMs ?? (options?.action ? 6000 : 4000);
      const entry: ToastNotice = {
        id,
        message,
        tone,
        action: options?.action
          ? {
              label: options.action.label,
              onClick: () => {
                options.action?.onClick();
                dismissNotice(id);
              },
            }
          : undefined,
      };
      setNotices((prev) => [...prev.slice(-3), entry]);
      const timer = setTimeout(() => {
        noticeTimersRef.current.delete(id);
        setNotices((prev) => prev.filter((n) => n.id !== id));
      }, duration);
      noticeTimersRef.current.set(id, timer);
      return id;
    },
    [dismissNotice]
  );

  const requestQuickCapture = useCallback(() => {
    setActiveTab('today');
    setQuickCaptureTrigger((n) => n + 1);
  }, []);

  const commitData = useCallback(
    (updater: (prev: WorkspaceData) => WorkspaceData, immediate = false) => {
      if (isReadOnlyRef.current) {
        showNotice('当前窗口处于只读保护模式，请点击顶部「接管编辑权」后再修改', 'warning');
        return;
      }

      if (!hydratedRef.current) {
        pendingHydrationUpdatersRef.current.push({ updater, immediate });
      }

      setData((prev) => {
        const computed = updater(prev);
        if (computed === prev) return prev;
        const next: WorkspaceData = {
          ...computed,
          revision: (prev.revision ?? 0) + 1,
        };
        dataRef.current = next;
        if (hydratedRef.current) {
          if (immediate) {
            persistenceRef.current.flushNow(next);
          } else {
            persistenceRef.current.scheduleSave(next);
          }
          setLastSavedAt(Date.now());
        }
        return next;
      });
    },
    [showNotice]
  );

  const flushNow = useCallback(() => {
    if (isReadOnlyRef.current) return true;
    const ok = persistenceRef.current.flushNow(dataRef.current);
    if (ok) setLastSavedAt(Date.now());
    return ok;
  }, []);

  // Hydrate from IndexedDB on mount with monotonic revision check & queued mutation replay
  useEffect(() => {
    let active = true;
    persistenceRef.current
      .hydrateFromIdb()
      .then((idbData) => {
        if (!active) return;
        hydratedRef.current = true;
        setHydrated(true);
        const queued = pendingHydrationUpdatersRef.current.splice(0);

        if (idbData) {
          const normalizedIdb = normalizeLoadedWorkspace(idbData);
          const curRev = dataRef.current.revision ?? 0;
          const idbRev = normalizedIdb.revision ?? 0;
          let base = idbRev >= curRev ? normalizedIdb : dataRef.current;

          if (queued.length > 0 && !isReadOnlyRef.current) {
            for (const q of queued) {
              const updated = q.updater(base);
              if (updated !== base) {
                base = { ...updated, revision: (base.revision ?? 0) + 1 };
              }
            }
            persistenceRef.current.flushNow(base);
          }
          dataRef.current = base;
          setData(base);
        } else if (queued.length > 0 && !isReadOnlyRef.current) {
          persistenceRef.current.flushNow(dataRef.current);
        }
      })
      .catch(() => {
        if (!active) return;
        hydratedRef.current = true;
        setHydrated(true);
      });

    return () => {
      active = false;
    };
  }, []);

  // Cross-tab exclusive write lock (Web Locks API + BroadcastChannel/TTL fallback)
  useEffect(() => {
    const controller = createTabLockController({
      onRoleChange: (isWriter, reason) => {
        isReadOnlyRef.current = !isWriter;
        setRoleKnown(true);
        setIsReadOnlyTab(!isWriter);
        setReadOnlyReason(isWriter ? null : reason ?? '检测到已在另一标签页打开，当前处于只读保护模式');
        if (isWriter) {
          // Reload latest revision from IDB when becoming writer
          persistenceRef.current.hydrateFromIdb().then((latest) => {
            if (latest && (latest.revision ?? 0) > (dataRef.current.revision ?? 0)) {
              const normalized = normalizeLoadedWorkspace(latest);
              dataRef.current = normalized;
              setData(normalized);
            }
          });
        }
      },
      onRemoteCommit: (remoteRevision) => {
        if (isReadOnlyRef.current && remoteRevision > (dataRef.current.revision ?? 0)) {
          persistenceRef.current.hydrateFromIdb().then((latest) => {
            if (latest && (latest.revision ?? 0) > (dataRef.current.revision ?? 0)) {
              const normalized = normalizeLoadedWorkspace(latest);
              dataRef.current = normalized;
              setData(normalized);
            }
          });
        }
      },
    });
    tabLockRef.current = controller;
    return () => {
      controller.dispose();
      tabLockRef.current = null;
    };
  }, []);

  const takeoverWriteLock = useCallback(async () => {
    tabLockRef.current?.requestTakeover();
    const latest = await persistenceRef.current.hydrateFromIdb();
    if (latest && (latest.revision ?? 0) >= (dataRef.current.revision ?? 0)) {
      const normalized = normalizeLoadedWorkspace(latest);
      dataRef.current = normalized;
      setData(normalized);
    }
    setIsReadOnlyTab(false);
    setReadOnlyReason(null);
    showNotice('已接管当前窗口编辑权，并同步最新数据');
  }, [showNotice]);

  // Sync theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (data.settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [data.settings.theme]);

  // Detect legacy V12-V25 localStorage on first mount if no V26 state was stored yet
  useEffect(() => {
    try {
      if (typeof localStorage === 'undefined') return;
      const hasV26 =
        Boolean(localStorage.getItem(V26_STORAGE_KEY)) ||
        Boolean(localStorage.getItem('ecu_workbench_v26_meta'));
      if (!hasV26) {
        const legacySnapshot = detectLegacyLocalStorage(localStorage);
        if (legacySnapshot) {
          getAllFileRecords()
            .then((files) => {
              const report = buildMigrationPreview(
                legacySnapshot,
                'localStorage',
                files.length
              );
              setMigrationPreview(report);
            })
            .catch(() => {
              const report = buildMigrationPreview(legacySnapshot, 'localStorage', 0);
              setMigrationPreview(report);
            });
        }
      }
    } catch {
      // Restricted file:// or opaque origin blocks localStorage access
    }
  }, []);

  // Midnight rollover check (daily focus auto-reset across midnight)
  useEffect(() => {
    const checkDate = () => {
      const current = formatDateISO(new Date());
      setTodayDate((prev) => (prev === current ? prev : current));
    };
    const timer = setInterval(checkDate, 60_000);
    window.addEventListener('focus', checkDate);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', checkDate);
    };
  }, []);

  // Mandatory flush on page hide / beforeunload + standalone lastActiveAt micro-key update
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        writeLastActiveAt();
        if (!isReadOnlyRef.current) {
          persistenceRef.current.flushNow(dataRef.current);
        }
      }
    };
    const handleBeforeUnload = () => {
      writeLastActiveAt();
      if (!isReadOnlyRef.current) {
        persistenceRef.current.flushNow(dataRef.current);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('beforeunload', handleBeforeUnload);
    const activeTimer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        writeLastActiveAt();
      }
    }, 30_000);
    return () => {
      clearInterval(activeTimer);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, []);

  // Reminder scanner: 10s interval + visibilitychange / focus wakeup catch-up compensation
  const runReminderScan = useCallback(
    (isWakeOrBoot = false) => {
      const nowMs = Date.now();
      const prevActiveIso = isWakeOrBoot ? readLastActiveAt() : null;
      const res = scanDueReminders(dataRef.current.workItems, nowMs);
      setFiredReminders(res.allFired);

      // Keep missed counts tied to live reminders, including across repeated focus events.
      const key = (f: FiredReminderEntry) => JSON.stringify([f.workItemId, f.reminder.id, f.reminder.triggerAt]);
      if (isWakeOrBoot) {
        for (const entry of detectMissedWhileAway(res.allFired, prevActiveIso, nowMs)) {
          missedKeys.current.add(key(entry));
        }
        if (!isReadOnlyRef.current) writeLastActiveAt(new Date(nowMs).toISOString());
      }
      missedKeys.current = new Set(res.allFired.map(key).filter(k => missedKeys.current.has(k)));
      setMissedWhileAwayCount(missedKeys.current.size);

      // A secondary tab may preview due items, but only the writer emits alerts.
      if (!res.newlyFired.length || isReadOnlyRef.current) return;
      commitData((prev) => {
        const next = scanDueReminders(prev.workItems, nowMs);
        return next.workItems === prev.workItems ? prev : { ...prev, workItems: next.workItems };
      }, true);
      const urgent = res.newlyFired.filter(f => f.reminder.level === 'urgent');
      const settings = dataRef.current.settings;
      if (settings.soundEnabled && res.newlyFired.some(f => f.reminder.level !== 'normal')) {
        playOfflineAlertChime(urgent.length > 0);
      }
      if (urgent.length && settings.browserNotificationsEnabled &&
          typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        const first = urgent[0];
        try {
          const notification = new Notification(`强提醒：${first.workItemTitle}`, {
            body: urgent.length > 1 ? `共 ${urgent.length} 条强提醒到期` :
              first.reminder.note || `${first.workItemProject} 到点提醒`,
            tag: 'ecu-urgent-reminders',
          });
          notification.onclick = () => {
            window.focus();
            setReminderCenterOpen(true);
            notification.close();
          };
        } catch {
          // The in-app bar remains available without system notifications.
        }
      }
    },
    [commitData]
  );

  // Never transition reminders before both storage and the write lock are ready.
  const scanReady = hydrated && roleKnown;
  useEffect(() => {
    if (!scanReady) return;
    const interval = setInterval(() => runReminderScan(), 10000);
    const onWake = () => {
      if (document.visibilityState === 'visible') runReminderScan(true);
    };
    document.addEventListener('visibilitychange', onWake);
    window.addEventListener('focus', onWake);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onWake);
      window.removeEventListener('focus', onWake);
    };
  }, [runReminderScan, scanReady]);

  const scannedOnce = useRef(false);
  useEffect(() => {
    if (!scanReady) return;
    runReminderScan(!scannedOnce.current);
    scannedOnce.current = true;
  }, [data.workItems, isReadOnlyTab, runReminderScan, scanReady]);

  // Title blink for active fired urgent reminders
  useEffect(() => {
    const urgentCount = firedReminders.filter(
      (f) => f.reminder.level === 'urgent'
    ).length;
    const baseTitle = 'ECU 硬件工程工作台 V29';
    if (urgentCount === 0) {
      document.title = baseTitle;
      return;
    }
    let toggle = false;
    const timer = setInterval(() => {
      toggle = !toggle;
      document.title = toggle
        ? `【${urgentCount}条强提醒到期】${baseTitle}`
        : baseTitle;
    }, 1200);
    return () => {
      clearInterval(timer);
      document.title = baseTitle;
    };
  }, [firedReminders]);

  // Global keyboard shortcuts: Ctrl+K / Cmd+K, Shift+/ (?) Help, and Esc layered closing
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (reminderCenterOpen || e.isComposing || e.keyCode === 229 || e.defaultPrevented) return;
      // The preview owns keyboard focus. A palette opened behind it would trap Esc.
      if (previewAttachment && e.key !== 'Escape') {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') e.preventDefault();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((v) => !v);
        return;
      }
      if (
        e.key === '?' &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !isEditableEventTarget(e.target)
      ) {
        e.preventDefault();
        setShortcutHelpOpen((v) => !v);
        return;
      }
      if (e.key === 'Escape') {
        if (previewAttachment) {
          setPreviewAttachment(null);
        } else if (shortcutHelpOpen) {
          setShortcutHelpOpen(false);
        } else if (commandPaletteOpen) {
          setCommandPaletteOpen(false);
        } else if (eveningReviewOpen) {
          setEveningReviewOpen(false);
        } else if (meetingModalOpen) {
          setMeetingModalOpen(false);
        } else if (settingsModalOpen) {
          setSettingsModalOpen(false);
        } else if (guideQuickDrawerOpen) {
          setGuideQuickDrawerOpen(false);
        } else if (selectedItemId) {
          if (!isReadOnlyRef.current) {
            persistenceRef.current.flushNow(dataRef.current);
          }
          setSelectedItemId(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    reminderCenterOpen,
    previewAttachment,
    shortcutHelpOpen,
    commandPaletteOpen,
    eveningReviewOpen,
    meetingModalOpen,
    settingsModalOpen,
    guideQuickDrawerOpen,
    selectedItemId,
  ]);

  const selectItem = useCallback((id: string | null) => {
    if (!isReadOnlyRef.current) {
      persistenceRef.current.flushNow(dataRef.current);
    }
    setSelectedItemId(id);
  }, []);

  const requestFocusField = useCallback(
    (itemId: string, field: FocusFieldRequest['field']) => {
      setFocusFieldRequest({ itemId, field, ts: Date.now() });
    },
    []
  );

  // WorkItem CRUD
  const createWorkItem = useCallback(
    (partial: Partial<WorkItem> & { title: string; kind?: WorkItemKind }): WorkItem => {
      const nowIso = new Date().toISOString();
      const kind: WorkItemKind = partial.kind ?? 'task';
      const id = partial.id || generateWorkItemId(kind, dataRef.current.workItems);
      const newItem: WorkItem = {
        id,
        kind,
        title: partial.title.trim() || '未命名事项',
        project: partial.project || dataRef.current.settings.activeProject || 'E68',
        category: partial.category || '综合事务',
        status: partial.status || (partial.waitingOn ? '等待外部' : '未开始'),
        priority: partial.priority || 'P2',
        risk: partial.risk || 'Medium',
        projectPhase: partial.projectPhase,
        ecrStage: partial.ecrStage,
        triggers: partial.triggers,
        ecrChecked: partial.ecrChecked,
        sourceLink: partial.sourceLink,
        dueDate: partial.dueDate,
        doneDate: partial.doneDate,
        waitingOn: partial.waitingOn,
        waitingContactId: partial.waitingContactId,
        followUpDate: partial.followUpDate,
        followUpCount: partial.followUpCount ?? (partial.waitingOn ? 1 : 0),
        commitment: partial.commitment,
        isMilestoneBlocker: partial.isMilestoneBlocker,
        blocksOthers: partial.blocksOthers,
        needsLeadTime: partial.needsLeadTime,
        blockedByIds: partial.blockedByIds,
        parentId: partial.parentId,
        checklist: partial.checklist,
        recurrence: partial.recurrence,
        resume: partial.resume ?? {
          stoppedAt: '',
          ruledOut: '',
          firstStepBack: '',
          updatedAt: nowIso,
        },
        description: partial.description ?? '',
        deliverable: partial.deliverable,
        symptom: partial.symptom,
        rootCause: partial.rootCause,
        correctiveAction: partial.correctiveAction,
        verificationEvidence: partial.verificationEvidence,
        closeConclusion: partial.closeConclusion,
        hypotheses: partial.hypotheses ?? (kind === 'issue' ? [] : undefined),
        experiments: partial.experiments ?? (kind === 'issue' ? [] : undefined),
        reminders: partial.reminders ?? [],
        attachments: partial.attachments ?? [],
        logs: partial.logs ?? [],
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      commitData(
        (prev) => ({
          ...prev,
          workItems: [newItem, ...prev.workItems],
        }),
        true
      );
      return newItem;
    },
    [commitData]
  );

  // Unified store-level Issue verification gate on updateWorkItem
  const removeAttachment = useCallback((itemId: string, fileId: string) => {
    if (isReadOnlyRef.current || !hydratedRef.current) return;
    const file = dataRef.current.workItems.find(it => it.id === itemId)?.attachments.find(a => a.id === fileId);
    if (!file) return;
    pendingFileDeletes.current.add(file.id);
    if (file.pairedPdfId) pendingFileDeletes.current.add(file.pairedPdfId);
    commitData(prev => ({
      ...prev,
      workItems: prev.workItems.map(it => it.id !== itemId ? it : {
        ...it, updatedAt: new Date().toISOString(), attachments: it.attachments.filter(a => a.id !== fileId),
      }),
    }), true);
  }, [commitData]);

  const updateWorkItem = useCallback(
    (id: string, patch: Partial<WorkItem>): boolean => {
      const target = dataRef.current.workItems.find((it) => it.id === id);
      if (!target) return false;

      if (patch.status) {
        const effectiveKind = patch.kind ?? target.kind;
        const gate = canTransitionWorkItemStatus(
          { kind: effectiveKind, verificationEvidence: target.verificationEvidence },
          patch.status,
          patch.verificationEvidence
        );
        if (!gate.allowed) {
          setSelectedItemId(id);
          setFocusFieldRequest({
            itemId: id,
            field: 'verificationEvidence',
            ts: Date.now(),
          });
          showNotice(gate.reason || '问题关闭前请先填写验证证据', 'warning');
          return false;
        }
      }

      const nowIso = new Date().toISOString();
      const todayStr = formatDateISO(new Date());
      const wasDone = target.status === '已完成' || target.status === '已关闭';
      const willBeDone =
        patch.status === '已完成' || patch.status === '已关闭';

      const enrichedPatch: Partial<WorkItem> = { ...patch };
      if (!wasDone && willBeDone) {
        enrichedPatch.prevStatus = target.status;
        enrichedPatch.doneDate = patch.doneDate ?? todayStr;
      } else if (wasDone && patch.status && !willBeDone) {
        enrichedPatch.doneDate = undefined;
      }

      const nextItemCandidate: WorkItem = {
        ...target,
        ...enrichedPatch,
        updatedAt: nowIso,
      };
      const syncPreview = syncWorkspaceOnWorkItemUpdate(
        dataRef.current,
        target,
        nextItemCandidate,
        todayStr,
        nowIso
      );

      commitData((prev) => {
        const currentTarget = prev.workItems.find((it) => it.id === id);
        if (!currentTarget) return prev;
        const nextItem: WorkItem = {
          ...currentTarget,
          ...enrichedPatch,
          updatedAt: nowIso,
        };
        const synced = syncWorkspaceOnWorkItemUpdate(
          prev,
          currentTarget,
          nextItem,
          todayStr,
          nowIso
        );
        const nextPending =
          !wasDone && willBeDone
            ? Array.from(new Set([id, ...(prev.pendingKnowledgeIds ?? [])]))
            : wasDone && patch.status && !willBeDone
            ? (prev.pendingKnowledgeIds ?? []).filter((pid) => pid !== id)
            : prev.pendingKnowledgeIds;
        return {
          ...synced.nextData,
          pendingKnowledgeIds: nextPending,
        };
      });

      if (!wasDone && willBeDone) {
        setCompletionPrompt({ item: nextItemCandidate });
        if (syncPreview.syncedSummary.length > 0 || syncPreview.unblockedTitles.length > 0) {
          const extras = [
            ...syncPreview.syncedSummary,
            ...(syncPreview.unblockedTitles.length > 0
              ? [`已自动解除阻塞：${syncPreview.unblockedTitles.join('、')}`]
              : []),
          ];
          showNotice(`已完成「${target.title}」（${extras.join('；')}）`);
        }
      }
      return true;
    },
    [commitData, showNotice]
  );

  const deleteWorkItem = useCallback(
    (id: string) => {
      const idx = dataRef.current.workItems.findIndex((it) => it.id === id);
      if (idx === -1) return;
      const deletedItem = dataRef.current.workItems[idx];

      // Capture cross-references for referential undo restore
      const focusDates = Object.entries(dataRef.current.dailyPlans)
        .filter(([, plan]) => plan.focusIds.includes(id))
        .map(([date]) => date);
      const dependentBlockedIds = dataRef.current.workItems
        .filter((it) => it.id !== id && it.blockedByIds?.includes(id))
        .map((it) => it.id);
      const childParentIds = dataRef.current.workItems
        .filter((it) => it.id !== id && it.parentId === id)
        .map((it) => it.id);
      const wasPendingKnowledge = (dataRef.current.pendingKnowledgeIds ?? []).includes(id);

      if (selectedItemId === id) setSelectedItemId(null);
      commitData(
        (prev) => {
          const nextPlans = { ...prev.dailyPlans };
          for (const d of focusDates) {
            const p = nextPlans[d];
            if (p) {
              nextPlans[d] = {
                ...p,
                focusIds: p.focusIds.filter((fid) => fid !== id),
              };
            }
          }
          return {
            ...prev,
            workItems: prev.workItems
              .filter((it) => it.id !== id)
              .map((it) => {
                let nextIt = it;
                if (it.blockedByIds?.includes(id)) {
                  nextIt = {
                    ...nextIt,
                    blockedByIds: it.blockedByIds.filter((bid) => bid !== id),
                  };
                }
                if (it.parentId === id) {
                  nextIt = { ...nextIt, parentId: undefined };
                }
                return nextIt;
              }),
            dailyPlans: nextPlans,
            pendingKnowledgeIds: (prev.pendingKnowledgeIds ?? []).filter(
              (pid) => pid !== id
            ),
          };
        },
        true
      );
      showNotice(`已删除「${deletedItem.title}」`, 'info', {
        durationMs: 6000,
        action: {
          label: '撤销',
          onClick: () => {
            commitData((prev) => {
              if (prev.workItems.some((it) => it.id === deletedItem.id)) return prev;
              const nextItems = prev.workItems.map((it) => {
                let restored = it;
                if (
                  dependentBlockedIds.includes(it.id) &&
                  !it.blockedByIds?.includes(deletedItem.id)
                ) {
                  restored = {
                    ...restored,
                    blockedByIds: [...(it.blockedByIds ?? []), deletedItem.id],
                  };
                }
                if (childParentIds.includes(it.id) && !it.parentId) {
                  restored = { ...restored, parentId: deletedItem.id };
                }
                return restored;
              });
              nextItems.splice(Math.min(idx, nextItems.length), 0, deletedItem);

              const nextPlans = { ...prev.dailyPlans };
              for (const d of focusDates) {
                const p = nextPlans[d] ?? { date: d, focusIds: [] };
                if (!p.focusIds.includes(deletedItem.id)) {
                  nextPlans[d] = { ...p, focusIds: [...p.focusIds, deletedItem.id] };
                }
              }
              return {
                ...prev,
                workItems: nextItems,
                dailyPlans: nextPlans,
                pendingKnowledgeIds: wasPendingKnowledge
                  ? Array.from(
                      new Set([deletedItem.id, ...(prev.pendingKnowledgeIds ?? [])])
                    )
                  : prev.pendingKnowledgeIds,
              };
            }, true);
            showNotice(`已恢复「${deletedItem.title}」`);
          },
        },
      });
    },
    [commitData, selectedItemId, showNotice]
  );

  const toggleCompleteWorkItem = useCallback(
    (id: string): boolean => {
      const target = dataRef.current.workItems.find((it) => it.id === id);
      if (!target) return false;
      const isDone = target.status === '已完成' || target.status === '已关闭';
      const prevStatus = target.status;
      const prevDoneDate = target.doneDate;
      const nowIso = new Date().toISOString();
      const todayStr = formatDateISO(new Date());

      const nextStatus = isDone
        ? target.prevStatus &&
          target.prevStatus !== '已完成' &&
          target.prevStatus !== '已关闭'
          ? target.prevStatus
          : '进行中'
        : target.kind === 'issue'
        ? '已关闭'
        : '已完成';

      // Enforce Issue verification gate at store layer
      if (!isDone) {
        const gate = canTransitionWorkItemStatus(target, nextStatus);
        if (!gate.allowed) {
          setSelectedItemId(id);
          setFocusFieldRequest({
            itemId: id,
            field: 'verificationEvidence',
            ts: Date.now(),
          });
          showNotice(gate.reason || '问题关闭前请先填写验证证据', 'warning');
          return false;
        }
      }

      // Compute idempotent next recurring occurrence when completing
      let spawnedItem: WorkItem | null = null;
      if (!isDone && target.recurrence) {
        const nextId = generateWorkItemId(target.kind, dataRef.current.workItems);
        spawnedItem = buildNextRecurringWorkItem(
          target,
          dataRef.current.workItems,
          nextId,
          todayStr,
          nowIso
        );
      }

      const updatedItem: WorkItem = {
        ...target,
        status: nextStatus,
        prevStatus: isDone ? undefined : prevStatus,
        doneDate: isDone ? undefined : todayStr,
        generatedNextId: spawnedItem ? spawnedItem.id : target.generatedNextId,
        updatedAt: nowIso,
      };

      const syncPreview = syncWorkspaceOnWorkItemUpdate(
        dataRef.current,
        target,
        updatedItem,
        todayStr,
        nowIso
      );

      commitData(
        (prev) => {
          const currentTarget = prev.workItems.find((it) => it.id === id);
          if (!currentTarget) return prev;
          const nextItem: WorkItem = {
            ...currentTarget,
            status: nextStatus,
            prevStatus: isDone ? undefined : currentTarget.status,
            doneDate: isDone ? undefined : todayStr,
            generatedNextId: spawnedItem ? spawnedItem.id : currentTarget.generatedNextId,
            updatedAt: nowIso,
          };
          const synced = syncWorkspaceOnWorkItemUpdate(
            prev,
            currentTarget,
            nextItem,
            todayStr,
            nowIso
          );
          const nextItems = spawnedItem
            ? [spawnedItem, ...synced.nextData.workItems]
            : synced.nextData.workItems;
          const nextPending = !isDone
            ? Array.from(new Set([id, ...(prev.pendingKnowledgeIds ?? [])]))
            : (prev.pendingKnowledgeIds ?? []).filter((pid) => pid !== id);
          return {
            ...synced.nextData,
            workItems: nextItems,
            pendingKnowledgeIds: nextPending,
          };
        },
        true
      );

      if (!isDone) {
        setCompletionPrompt({ item: updatedItem });
        const spawnedId = spawnedItem?.id;
        const extras: string[] = [];
        if (spawnedItem) extras.push(`已生成下期（${spawnedItem.dueDate}）`);
        if (syncPreview.syncedSummary.length > 0) extras.push(...syncPreview.syncedSummary);
        if (syncPreview.unblockedTitles.length > 0) {
          extras.push(`已自动解除阻塞：${syncPreview.unblockedTitles.join('、')}`);
        }
        const msg =
          extras.length > 0
            ? `已完成「${target.title}」（${extras.join('；')}）`
            : `已完成「${target.title}」`;
        showNotice(msg, 'info', {
          durationMs: 6000,
          action: {
            label: '撤销',
            onClick: () => {
              const undoIso = new Date().toISOString();
              const undoToday = formatDateISO(new Date());
              commitData((prev) => {
                const currentCompleted = prev.workItems.find((it) => it.id === id);
                if (!currentCompleted) return prev;
                const restoredItem: WorkItem = {
                  ...currentCompleted,
                  status: prevStatus,
                  prevStatus: target.prevStatus,
                  doneDate: prevDoneDate,
                  generatedNextId: target.generatedNextId,
                  updatedAt: undoIso,
                };
                const filteredPrev: WorkspaceData = {
                  ...prev,
                  workItems: prev.workItems.filter(
                    (it) => !spawnedId || it.id !== spawnedId
                  ),
                };
                const syncedUndo = syncWorkspaceOnWorkItemUpdate(
                  filteredPrev,
                  currentCompleted,
                  restoredItem,
                  undoToday,
                  undoIso
                );
                return {
                  ...syncedUndo.nextData,
                  pendingKnowledgeIds: (prev.pendingKnowledgeIds ?? []).filter(
                    (pid) => pid !== id
                  ),
                };
              }, true);
              setCompletionPrompt((cp) => (cp?.item.id === id ? null : cp));
              showNotice(`已撤销完成「${target.title}」`);
            },
          },
        });
      }
      return true;
    },
    [commitData, showNotice]
  );

  const convertWorkItemKind = useCallback(
    (id: string, targetKind: Extract<WorkItemKind, 'task' | 'issue'>) => {
      const target = dataRef.current.workItems.find((it) => it.id === id);
      if (!target || target.kind === targetKind) return;
      const beforeSnapshot = { ...target };
      const converted = convertWorkItemKindPure(target, targetKind);
      commitData(
        (prev) => ({
          ...prev,
          workItems: prev.workItems.map((it) => (it.id === id ? converted : it)),
        }),
        true
      );
      showNotice(
        `已无损转为${targetKind === 'issue' ? '问题' : '任务'}「${target.title}」`,
        'info',
        {
          durationMs: 6000,
          action: {
            label: '撤销',
            onClick: () => {
              commitData(
                (prev) => ({
                  ...prev,
                  workItems: prev.workItems.map((it) =>
                    it.id === id ? beforeSnapshot : it
                  ),
                }),
                true
              );
              showNotice(`已还原原类型「${target.title}」`);
            },
          },
        }
      );
    },
    [commitData, showNotice]
  );

  const createLinkedWorkItem = useCallback(
    (
      parentId: string,
      kind: Extract<WorkItemKind, 'task' | 'issue'>
    ): WorkItem | null => {
      const parent = dataRef.current.workItems.find((it) => it.id === parentId);
      if (!parent) return null;
      const label = kind === 'issue' ? '关联问题' : '关联任务';
      const created = createWorkItem({
        kind,
        title: `${parent.title} — ${label}`,
        project: parent.project,
        category: parent.category,
        projectPhase: parent.projectPhase,
        priority: parent.priority,
        parentId: parent.id,
        description: kind === 'task' ? `关联自 ${parent.id}：${parent.title}` : '',
        symptom: kind === 'issue' ? `关联自 ${parent.id}：${parent.title}` : undefined,
      });
      setSelectedItemId(created.id);
      showNotice(`已创建${label}（${created.id}）并与 ${parent.id} 双向关联`);
      return created;
    },
    [createWorkItem, showNotice]
  );

  const addWorkItemLog = useCallback(
    (itemId: string, text: string) => {
      const clean = text.trim();
      if (!clean) return;
      const nowIso = new Date().toISOString();
      commitData(
        (prev) => ({
          ...prev,
          workItems: prev.workItems.map((it) =>
            it.id === itemId
              ? {
                  ...it,
                  logs: [
                    {
                      id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                      text: clean,
                      createdAt: nowIso,
                    },
                    ...it.logs,
                  ],
                  updatedAt: nowIso,
                }
              : it
          ),
        }),
        true
      );
    },
    [commitData]
  );

  const setFocusIdsForDate = useCallback(
    (date: string, ids: string[]) => {
      commitData((prev) => {
        const plan = prev.dailyPlans[date] ?? { date, focusIds: [] };
        return {
          ...prev,
          dailyPlans: {
            ...prev.dailyPlans,
            [date]: { ...plan, focusIds: Array.from(new Set(ids)) },
          },
        };
      }, true);
    },
    [commitData]
  );

  const toggleFocusForDate = useCallback(
    (date: string, itemId: string, mode: 'toggle' | 'current' | 'add' = 'toggle') => {
      const snapshot = dataRef.current;
      const before = snapshot.dailyPlans[date]?.focusIds ?? [];
      const active = new Map(snapshot.workItems.filter(w =>
        !w.archived && w.status !== '已完成' && w.status !== '已关闭'
      ).map(w => [w.id, w]));
      if (!active.has(itemId)) return;
      const exists = before.includes(itemId);
      if (exists && mode === 'add') return;
      const ids = before.filter(id => id !== itemId);
      if (exists && mode === 'toggle') {
        setFocusIdsForDate(date, ids);
        return;
      }
      const visible = ids.filter(id => active.has(id));
      const displaced = !exists && visible.length >= 3 ? active.get(visible[2]) : undefined;
      if (displaced) ids.splice(ids.indexOf(displaced.id), 1, itemId);
      else ids.push(itemId);
      if (mode === 'current') {
        ids.splice(ids.indexOf(itemId), 1);
        ids.unshift(itemId);
      }
      setFocusIdsForDate(date, ids);
      showNotice(displaced ? '「'+displaced.title+'」已移回全部事项' :
        mode === 'current' ? '已设为当前重点' : '已加入今日重点', 'info', {
        action: { label: '撤销', onClick: () => {
          const latest = dataRef.current.dailyPlans[date]?.focusIds;
          if (latest?.length === ids.length && latest.every((id,i) => id === ids[i])) {
            setFocusIdsForDate(date, before);
          } else showNotice('重点已更新，已保留最新安排');
        } }
      });
    },
    [setFocusIdsForDate, showNotice]
  );

  const markEveningChecked = useCallback(
    (date: string) => {
      commitData((prev) => {
        const plan = prev.dailyPlans[date] ?? { date, focusIds: [] };
        return {
          ...prev,
          dailyPlans: {
            ...prev.dailyPlans,
            [date]: { ...plan, eveningCheckedAt: new Date().toISOString() },
          },
        };
      }, true);
    },
    [commitData]
  );

  // Pending knowledge inbox helpers
  const removePendingKnowledge = useCallback(
    (itemId: string) => {
      commitData(
        (prev) => ({
          ...prev,
          pendingKnowledgeIds: (prev.pendingKnowledgeIds ?? []).filter(
            (id) => id !== itemId
          ),
        }),
        true
      );
    },
    [commitData]
  );

  const startExperienceFromWorkItem = useCallback((item: WorkItem) => {
    setPrefillExperienceSource(item);
    setCompletionPrompt(null);
    setActiveTab('knowledge');
  }, []);

  const pendingKnowledgeItems = useMemo(() => {
    const ids = data.pendingKnowledgeIds ?? [];
    if (ids.length === 0) return [];
    const byId = new Map(data.workItems.map((it) => [it.id, it]));
    return ids
      .map((id) => byId.get(id))
      .filter((it): it is WorkItem => Boolean(it));
  }, [data.pendingKnowledgeIds, data.workItems]);

  // Reminders actions
  const addReminder = useCallback(
    (
      itemId: string,
      triggerAt: string,
      level: ReminderLevel,
      note?: string,
      repeat?: ReminderRepeat
    ) => {
      const nowIso = new Date().toISOString();
      const newRem: ReminderItem = {
        id: `rem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        triggerAt,
        level,
        note: note?.trim() || undefined,
        repeat: repeat && repeat !== 'none' ? repeat : undefined,
        status: 'scheduled',
        createdAt: nowIso,
      };
      commitData(
        (prev) => ({
          ...prev,
          workItems: prev.workItems.map((it) =>
            it.id === itemId
              ? { ...it, reminders: [...it.reminders, newRem], updatedAt: nowIso }
              : it
          ),
        }),
        true
      );
    },
    [commitData]
  );

  const acknowledgeReminder = useCallback(
    (itemId: string, reminderId: string, nextFollowUpAt?: string) => {
      commitData(
        (prev) => ({
          ...prev,
          workItems: prev.workItems.map((it) =>
            it.id === itemId
              ? acknowledgeReminderOnItem(it, reminderId, { nextFollowUpAt })
              : it
          ),
        }),
        true
      );
    },
    [commitData]
  );

  const snoozeReminder = useCallback(
    (itemId: string, reminderId: string, newTriggerAt: string) => {
      commitData(
        (prev) => ({
          ...prev,
          workItems: prev.workItems.map((it) =>
            it.id === itemId
              ? snoozeReminderOnItem(it, reminderId, newTriggerAt)
              : it
          ),
        }),
        true
      );
    },
    [commitData]
  );

  const cancelReminder = useCallback(
    (itemId: string, reminderId: string) => {
      commitData(
        (prev) => ({
          ...prev,
          workItems: prev.workItems.map((it) =>
            it.id === itemId ? cancelReminderOnItem(it, reminderId) : it
          ),
        }),
        true
      );
    },
    [commitData]
  );

  // Projects & V-Model
  const addProject = useCallback(
    (
      name: string,
      phase: ProjectProfile['phase'],
      goal: string,
      color?: ProjectColorKey
    ) => {
      const clean = name.trim();
      if (!clean) return;
      const nowIso = new Date().toISOString();
      commitData((prev) => {
        if (prev.projects.some((p) => p.name === clean)) return prev;
        const stages = resolveVModelStages(prev.customConfig);
        return {
          ...prev,
          projects: [
            ...prev.projects,
            {
              id: `proj_${Date.now()}`,
              name: clean,
              phase,
              color: color ?? pickNextProjectColor(prev.projects),
              goal: goal.trim() || `推进 ${clean} 阶段交付`,
              milestones: [],
              updatedAt: nowIso,
            },
          ],
          vmProjects: {
            ...prev.vmProjects,
            [clean]: createDefaultVModelMap({}, stages),
          },
          settings: { ...prev.settings, activeProject: clean },
        };
      }, true);
    },
    [commitData]
  );

  const updateProject = useCallback(
    (projectName: string, patch: Partial<ProjectProfile>) => {
      const nowIso = new Date().toISOString();
      commitData((prev) => ({
        ...prev,
        projects: prev.projects.map((p) =>
          p.name === projectName ? { ...p, ...patch, updatedAt: nowIso } : p
        ),
      }));
    },
    [commitData]
  );

  const renameAndUpdateProject = useCallback(
    (oldName: string, patch: Partial<ProjectProfile>) => {
      const res = renameProjectCascadePure(dataRef.current, oldName, patch);
      if (!res.ok || !res.nextData) {
        if (res.error) showNotice(res.error, 'warning');
        return { ok: false, error: res.error };
      }
      commitData(() => res.nextData!, true);
      const nextName = (patch.name ?? oldName).trim();
      showNotice(
        nextName !== oldName
          ? `已将项目「${oldName}」更名为「${nextName}」，并级联同步全部关联记录`
          : `已更新项目「${oldName}」设置`
      );
      return { ok: true };
    },
    [commitData, showNotice]
  );

  const deleteProject = useCallback(
    (projectName: string, strategy: DeleteProjectStrategy) => {
      const snapshotBefore = dataRef.current;
      const res = deleteProjectWithStrategyPure(snapshotBefore, projectName, strategy);
      if (!res.ok || !res.nextData) {
        if (res.error) showNotice(res.error, 'warning');
        return { ok: false, error: res.error };
      }
      if (
        selectedItemId &&
        !res.nextData.workItems.some((w) => w.id === selectedItemId)
      ) {
        setSelectedItemId(null);
      }
      commitData(() => res.nextData!, true);
      showNotice(
        strategy.mode === 'migrate'
          ? `已删除项目「${projectName}」，名下记录已迁移至「${strategy.targetProject}」`
          : `已删除项目「${projectName}」及其名下全部关联记录`,
        'info',
        {
          durationMs: 6000,
          action: {
            label: '撤销',
            onClick: () => {
              commitData(() => snapshotBefore, true);
              showNotice(`已恢复项目「${projectName}」及全部关联记录`);
            },
          },
        }
      );
      return { ok: true };
    },
    [commitData, selectedItemId, showNotice]
  );

  const setActiveProject = useCallback(
    (name: string) => {
      commitData((prev) => ({
        ...prev,
        settings: { ...prev.settings, activeProject: name },
      }));
    },
    [commitData]
  );

  const toggleVModelItem = useCallback(
    (projectName: string, stageId: string, itemId: string) => {
      const nowIso = new Date().toISOString();
      const todayStr = formatDateISO(new Date());
      commitData((prev) => {
        const stages = resolveVModelStages(prev.customConfig);
        const projMap = prev.vmProjects[projectName] ?? createDefaultVModelMap({}, stages);
        const list = projMap[stageId] ?? [];
        let nextState: VModelCheckItem['state'] | undefined;
        const nextList = list.map((x) => {
          if (x.id !== itemId) return x;
          const nextDone = !x.done;
          nextState = nextDone ? 'done' : 'todo';
          return { ...x, done: nextDone, state: nextState };
        });
        const nextWs: WorkspaceData = {
          ...prev,
          vmProjects: {
            ...prev.vmProjects,
            [projectName]: {
              ...projMap,
              [stageId]: nextList,
            },
          },
        };
        return nextState
          ? syncWorkspaceOnVModelItemChange(
              nextWs,
              projectName,
              stageId,
              itemId,
              nextState,
              todayStr,
              nowIso
            )
          : nextWs;
      }, true);
    },
    [commitData]
  );

  const cycleVModelItemState = useCallback(
    (projectName: string, stageId: string, itemId: string) => {
      const nowIso = new Date().toISOString();
      const todayStr = formatDateISO(new Date());
      commitData((prev) => {
        const stages = resolveVModelStages(prev.customConfig);
        const projMap = prev.vmProjects[projectName] ?? createDefaultVModelMap({}, stages);
        const list = projMap[stageId] ?? [];
        let nextState: VModelCheckItem['state'] | undefined;
        const nextList = list.map((x) => {
          if (x.id !== itemId) return x;
          nextState = cycleVModelState(getVModelItemState(x));
          return { ...x, state: nextState, done: nextState === 'done' };
        });
        const nextWs: WorkspaceData = {
          ...prev,
          vmProjects: {
            ...prev.vmProjects,
            [projectName]: {
              ...projMap,
              [stageId]: nextList,
            },
          },
        };
        return nextState
          ? syncWorkspaceOnVModelItemChange(
              nextWs,
              projectName,
              stageId,
              itemId,
              nextState,
              todayStr,
              nowIso
            )
          : nextWs;
      }, true);
    },
    [commitData]
  );

  const updateVModelItem = useCallback(
    (
      projectName: string,
      stageId: string,
      itemId: string,
      patch: Partial<VModelCheckItem>
    ) => {
      const nowIso = new Date().toISOString();
      const todayStr = formatDateISO(new Date());
      commitData((prev) => {
        const stages = resolveVModelStages(prev.customConfig);
        const projMap = prev.vmProjects[projectName] ?? createDefaultVModelMap({}, stages);
        const list = projMap[stageId] ?? [];
        let nextState: VModelCheckItem['state'] | undefined;
        const nextList = list.map((x) => {
          if (x.id !== itemId) return x;
          const merged = { ...x, ...patch };
          if (patch.state) {
            merged.done = patch.state === 'done';
            nextState = patch.state;
          } else if (typeof patch.done === 'boolean') {
            merged.state = patch.done ? 'done' : 'todo';
            nextState = merged.state;
          }
          return merged;
        });
        const nextWs: WorkspaceData = {
          ...prev,
          vmProjects: {
            ...prev.vmProjects,
            [projectName]: {
              ...projMap,
              [stageId]: nextList,
            },
          },
        };
        return nextState
          ? syncWorkspaceOnVModelItemChange(
              nextWs,
              projectName,
              stageId,
              itemId,
              nextState,
              todayStr,
              nowIso
            )
          : nextWs;
      }, true);
    },
    [commitData]
  );

  const addVModelItem = useCallback(
    (projectName: string, stageId: string, text: string) => {
      const clean = text.trim();
      if (!clean) return;
      commitData((prev) => {
        const stages = resolveVModelStages(prev.customConfig);
        const projMap = prev.vmProjects[projectName] ?? createDefaultVModelMap({}, stages);
        const list: VModelCheckItem[] = projMap[stageId] ?? [];
        return {
          ...prev,
          vmProjects: {
            ...prev.vmProjects,
            [projectName]: {
              ...projMap,
              [stageId]: [
                ...list,
                {
                  id: `vm_${stageId}_${Date.now()}`,
                  text: clean,
                  done: false,
                  state: 'todo',
                },
              ],
            },
          },
        };
      }, true);
    },
    [commitData]
  );

  const deleteVModelItem = useCallback(
    (projectName: string, stageId: string, itemId: string) => {
      const projMap = dataRef.current.vmProjects[projectName];
      const list = projMap?.[stageId] ?? [];
      const idx = list.findIndex((x) => x.id === itemId);
      if (idx === -1) return;
      const deleted = list[idx];
      commitData((prev) => {
        const stages = resolveVModelStages(prev.customConfig);
        const pm = prev.vmProjects[projectName] ?? createDefaultVModelMap({}, stages);
        const ls = pm[stageId] ?? [];
        return {
          ...prev,
          vmProjects: {
            ...prev.vmProjects,
            [projectName]: {
              ...pm,
              [stageId]: ls.filter((x) => x.id !== itemId),
            },
          },
        };
      }, true);
      showNotice(`已删除检查项「${deleted.text}」`, 'info', {
        durationMs: 6000,
        action: {
          label: '撤销',
          onClick: () => {
            commitData((prev) => {
              const stages = resolveVModelStages(prev.customConfig);
              const pm = prev.vmProjects[projectName] ?? createDefaultVModelMap({}, stages);
              const ls = [...(pm[stageId] ?? [])];
              if (ls.some((x) => x.id === deleted.id)) return prev;
              ls.splice(Math.min(idx, ls.length), 0, deleted);
              return {
                ...prev,
                vmProjects: {
                  ...prev.vmProjects,
                  [projectName]: { ...pm, [stageId]: ls },
                },
              };
            }, true);
          },
        },
      });
    },
    [commitData, showNotice]
  );

  // Configurable Rules Layer & Sample Data Cleanup
  const updateCustomConfig = useCallback(
    (updater: (prev: WorkspaceCustomConfig) => WorkspaceCustomConfig) => {
      commitData(
        (prev) => ({
          ...prev,
          customConfig: updater(prev.customConfig ?? {}),
        }),
        true
      );
    },
    [commitData]
  );

  const resetEcrConfigToDefault = useCallback(() => {
    commitData(
      (prev) => ({
        ...prev,
        customConfig: {
          ...(prev.customConfig ?? {}),
          ecr: undefined,
        },
      }),
      true
    );
    showNotice('已恢复车规默认 ECR 阶段、触发事件与交付物影响矩阵预设');
  }, [commitData, showNotice]);

  const clearSampleData = useCallback(() => {
    const snapshotBefore = dataRef.current;
    const { nextData, removedTotal, removedProjects } = clearSampleDataPure(snapshotBefore);
    if (removedTotal === 0 && removedProjects === 0) {
      showNotice('当前工作区没有需要清除的内置示例数据');
      return;
    }
    if (selectedItemId && !nextData.workItems.some((w) => w.id === selectedItemId)) {
      setSelectedItemId(null);
    }
    commitData(() => nextData, true);
    showNotice(
      `已清除 ${removedTotal} 条内置示例记录${
        removedProjects > 0 ? `及 ${removedProjects} 个空示例项目` : ''
      }，你的个人录入已完整保留`,
      'info',
      {
        durationMs: 6000,
        action: {
          label: '撤销',
          onClick: () => {
            commitData(() => snapshotBefore, true);
            showNotice('已恢复示例数据');
          },
        },
      }
    );
  }, [commitData, selectedItemId, showNotice]);

  // Prototypes & ECR
  const addPrototype = useCallback(
    (proto: Omit<PrototypeRecord, 'id' | 'updatedAt'>) => {
      commitData(
        (prev) => ({
          ...prev,
          prototypes: [
            {
              ...proto,
              id: `proto_${Date.now()}`,
              updatedAt: new Date().toISOString(),
            },
            ...prev.prototypes,
          ],
        }),
        true
      );
    },
    [commitData]
  );

  const updatePrototype = useCallback(
    (id: string, patch: Partial<PrototypeRecord>) => {
      commitData((prev) => ({
        ...prev,
        prototypes: prev.prototypes.map((p) =>
          p.id === id ? { ...p, ...patch, updatedAt: new Date().toISOString() } : p
        ),
      }));
    },
    [commitData]
  );

  const deletePrototype = useCallback(
    (id: string) => {
      const idx = dataRef.current.prototypes.findIndex((p) => p.id === id);
      if (idx === -1) return;
      const deleted = dataRef.current.prototypes[idx];
      commitData(
        (prev) => ({
          ...prev,
          prototypes: prev.prototypes.filter((p) => p.id !== id),
        }),
        true
      );
      showNotice(`已删除样机「${deleted.version} #${deleted.serialNo}」`, 'info', {
        durationMs: 6000,
        action: {
          label: '撤销',
          onClick: () => {
            commitData((prev) => {
              if (prev.prototypes.some((p) => p.id === deleted.id)) return prev;
              const next = [...prev.prototypes];
              next.splice(Math.min(idx, next.length), 0, deleted);
              return { ...prev, prototypes: next };
            }, true);
          },
        },
      });
    },
    [commitData, showNotice]
  );

  const addEcrHistory = useCallback(
    (entry: Omit<EcrHistoryEntry, 'id' | 'createdAt'>) => {
      commitData(
        (prev) => ({
          ...prev,
          ecrHistory: [
            {
              ...entry,
              id: `ecrh_${Date.now()}`,
              createdAt: new Date().toISOString(),
            },
            ...prev.ecrHistory,
          ],
        }),
        true
      );
    },
    [commitData]
  );

  const toggleEcrChecklist = useCallback(
    (key: string) => {
      const nowIso = new Date().toISOString();
      const todayStr = formatDateISO(new Date());
      commitData(
        (prev) => syncWorkspaceOnEcrChecklistToggle(prev, key, todayStr, nowIso),
        true
      );
    },
    [commitData]
  );

  // Guides & Contacts (with referential undo!)
  const saveGuideRun = useCallback((run: GuideRun) => {
    commitData((prev) => {
      if (!prev.projects.some(p => p.id === run.projectId)) return prev;
      const runs = prev.guideRuns ?? [];
      const existing = runs.find(r => r.id === run.id);
      if (existing && (existing.projectId !== run.projectId || existing.guideId !== run.guideId)) return prev;
      return {
        ...prev,
        guideRuns: existing ? runs.map(r => r.id === run.id ? run : r) : [run, ...runs],
      };
    }, true);
  }, [commitData]);

  const upsertSceneGuide = useCallback(
    (guide: SceneGuide) => {
      commitData((prev) => {
        const exists = prev.sceneGuides.some((g) => g.id === guide.id);
        return {
          ...prev,
          sceneGuides: exists
            ? prev.sceneGuides.map((g) => (g.id === guide.id ? guide : g))
            : [guide, ...prev.sceneGuides],
        };
      }, true);
    },
    [commitData]
  );

  const deleteSceneGuide = useCallback(
    (id: string) => {
      const idx = dataRef.current.sceneGuides.findIndex((g) => g.id === id);
      if (idx === -1) return;
      const deleted = dataRef.current.sceneGuides[idx];
      commitData(
        (prev) => ({
          ...prev,
          sceneGuides: prev.sceneGuides.filter((g) => g.id !== id),
        }),
        true
      );
      showNotice(`已删除场景指南「${deleted.title}」`, 'info', {
        durationMs: 6000,
        action: {
          label: '撤销',
          onClick: () => {
            commitData((prev) => {
              if (prev.sceneGuides.some((g) => g.id === deleted.id)) return prev;
              const next = [...prev.sceneGuides];
              next.splice(Math.min(idx, next.length), 0, deleted);
              return { ...prev, sceneGuides: next };
            }, true);
          },
        },
      });
    },
    [commitData, showNotice]
  );

  const reorderSceneGuide = useCallback(
    (id: string, direction: 'up' | 'down') => {
      commitData((prev) => {
        const idx = prev.sceneGuides.findIndex((g) => g.id === id);
        if (idx === -1) return prev;
        const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
        if (targetIdx < 0 || targetIdx >= prev.sceneGuides.length) return prev;
        const next = [...prev.sceneGuides];
        const [moved] = next.splice(idx, 1);
        next.splice(targetIdx, 0, moved);
        return { ...prev, sceneGuides: next };
      }, true);
    },
    [commitData]
  );

  const upsertContact = useCallback(
    (contact: CollabContact) => {
      commitData((prev) => {
        const exists = prev.contacts.some((c) => c.id === contact.id);
        return {
          ...prev,
          contacts: exists
            ? prev.contacts.map((c) => (c.id === contact.id ? contact : c))
            : [contact, ...prev.contacts],
        };
      }, true);
    },
    [commitData]
  );

  const deleteContact = useCallback(
    (id: string) => {
      const idx = dataRef.current.contacts.findIndex((c) => c.id === id);
      if (idx === -1) return;
      const deleted = dataRef.current.contacts[idx];
      // Snapshot workItems linked via waitingContactId
      const linkedWorkItemIds = dataRef.current.workItems
        .filter((it) => it.waitingContactId === id)
        .map((it) => it.id);

      commitData(
        (prev) => ({
          ...prev,
          contacts: prev.contacts.filter((c) => c.id !== id),
          workItems: prev.workItems.map((it) =>
            it.waitingContactId === id ? { ...it, waitingContactId: undefined } : it
          ),
        }),
        true
      );
      showNotice(`已删除协作人「${deleted.primaryPerson}」`, 'info', {
        durationMs: 6000,
        action: {
          label: '撤销',
          onClick: () => {
            commitData((prev) => {
              if (prev.contacts.some((c) => c.id === deleted.id)) return prev;
              const nextContacts = [...prev.contacts];
              nextContacts.splice(Math.min(idx, nextContacts.length), 0, deleted);
              return {
                ...prev,
                contacts: nextContacts,
                workItems: prev.workItems.map((it) =>
                  linkedWorkItemIds.includes(it.id)
                    ? { ...it, waitingContactId: deleted.id }
                    : it
                ),
              };
            }, true);
          },
        },
      });
    },
    [commitData, showNotice]
  );

  // Knowledge CRUD (with undo!)
  const upsertDecision = useCallback(
    (
      dec: Omit<EngineeringDecision, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
    ): EngineeringDecision => {
      const nowIso = new Date().toISOString();
      const existing = dec.id
        ? dataRef.current.decisions.find((d) => d.id === dec.id)
        : undefined;
      const full: EngineeringDecision = {
        ...dec,
        id: dec.id || `edr_${Date.now()}`,
        createdAt: existing?.createdAt ?? nowIso,
        updatedAt: nowIso,
      };
      commitData(
        (prev) => ({
          ...prev,
          decisions: existing
            ? prev.decisions.map((d) => (d.id === full.id ? full : d))
            : [full, ...prev.decisions],
          pendingKnowledgeIds: dec.sourceItemId
            ? (prev.pendingKnowledgeIds ?? []).filter((pid) => pid !== dec.sourceItemId)
            : prev.pendingKnowledgeIds,
        }),
        true
      );
      return full;
    },
    [commitData]
  );

  const deleteDecision = useCallback(
    (id: string) => {
      const idx = dataRef.current.decisions.findIndex((d) => d.id === id);
      if (idx === -1) return;
      const deleted = dataRef.current.decisions[idx];
      commitData(
        (prev) => ({
          ...prev,
          decisions: prev.decisions.filter((d) => d.id !== id),
        }),
        true
      );
      showNotice(`已删除工程决策「${deleted.title}」`, 'info', {
        durationMs: 6000,
        action: {
          label: '撤销',
          onClick: () => {
            commitData((prev) => {
              if (prev.decisions.some((d) => d.id === deleted.id)) return prev;
              const next = [...prev.decisions];
              next.splice(Math.min(idx, next.length), 0, deleted);
              return { ...prev, decisions: next };
            }, true);
          },
        },
      });
    },
    [commitData, showNotice]
  );

  const upsertExperience = useCallback(
    (
      exp: Omit<ExperienceRecord, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
    ): ExperienceRecord => {
      const nowIso = new Date().toISOString();
      const existing = exp.id
        ? dataRef.current.experiences.find((e) => e.id === exp.id)
        : undefined;
      const full: ExperienceRecord = {
        ...exp,
        id: exp.id || `exp_${Date.now()}`,
        createdAt: existing?.createdAt ?? nowIso,
        updatedAt: nowIso,
      };
      commitData(
        (prev) => ({
          ...prev,
          experiences: existing
            ? prev.experiences.map((e) => (e.id === full.id ? full : e))
            : [full, ...prev.experiences],
          pendingKnowledgeIds: exp.sourceItemId
            ? (prev.pendingKnowledgeIds ?? []).filter((pid) => pid !== exp.sourceItemId)
            : prev.pendingKnowledgeIds,
        }),
        true
      );
      return full;
    },
    [commitData]
  );

  const toggleExperienceStar = useCallback(
    (id: string) => {
      commitData(
        (prev) => ({
          ...prev,
          experiences: prev.experiences.map((e) =>
            e.id === id
              ? { ...e, starred: !e.starred, updatedAt: new Date().toISOString() }
              : e
          ),
        }),
        true
      );
    },
    [commitData]
  );

  const deleteExperience = useCallback(
    (id: string) => {
      const idx = dataRef.current.experiences.findIndex((e) => e.id === id);
      if (idx === -1) return;
      const deleted = dataRef.current.experiences[idx];
      commitData(
        (prev) => ({
          ...prev,
          experiences: prev.experiences.filter((e) => e.id !== id),
        }),
        true
      );
      showNotice(`已删除工程经验「${deleted.title}」`, 'info', {
        durationMs: 6000,
        action: {
          label: '撤销',
          onClick: () => {
            commitData((prev) => {
              if (prev.experiences.some((e) => e.id === deleted.id)) return prev;
              const next = [...prev.experiences];
              next.splice(Math.min(idx, next.length), 0, deleted);
              return { ...prev, experiences: next };
            }, true);
          },
        },
      });
    },
    [commitData, showNotice]
  );

  const upsertNote = useCallback(
    (
      note: Omit<QuickNote, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
    ): QuickNote => {
      const nowIso = new Date().toISOString();
      const existing = note.id
        ? dataRef.current.notes.find((n) => n.id === note.id)
        : undefined;
      const full: QuickNote = {
        ...note,
        id: note.id || `note_${Date.now()}`,
        createdAt: existing?.createdAt ?? nowIso,
        updatedAt: nowIso,
      };
      commitData(
        (prev) => ({
          ...prev,
          notes: existing
            ? prev.notes.map((n) => (n.id === full.id ? full : n))
            : [full, ...prev.notes],
        }),
        true
      );
      return full;
    },
    [commitData]
  );

  const deleteNote = useCallback(
    (id: string) => {
      const idx = dataRef.current.notes.findIndex((n) => n.id === id);
      if (idx === -1) return;
      const deleted = dataRef.current.notes[idx];
      commitData(
        (prev) => ({
          ...prev,
          notes: prev.notes.filter((n) => n.id !== id),
        }),
        true
      );
      showNotice(`已删除笔记「${deleted.title}」`, 'info', {
        durationMs: 6000,
        action: {
          label: '撤销',
          onClick: () => {
            commitData((prev) => {
              if (prev.notes.some((n) => n.id === deleted.id)) return prev;
              const next = [...prev.notes];
              next.splice(Math.min(idx, next.length), 0, deleted);
              return { ...prev, notes: next };
            }, true);
          },
        },
      });
    },
    [commitData, showNotice]
  );

  // Principles
  const togglePrincipleFavorite = useCallback(
    (id: string) => {
      commitData(
        (prev) => ({
          ...prev,
          principles: prev.principles.map((p) =>
            p.id === id ? { ...p, favorite: !p.favorite } : p
          ),
        }),
        true
      );
    },
    [commitData]
  );

  const addCustomPrinciple = useCallback(
    (title: string, content: string, favorite = true) => {
      const clean = content.trim();
      if (!clean) return;
      const item: PrincipleItem = {
        id: `pr_custom_${Date.now()}`,
        group: 'custom',
        title: title.trim() || undefined,
        content: clean,
        favorite,
        isBuiltin: false,
        createdAt: new Date().toISOString(),
      };
      commitData(
        (prev) => ({
          ...prev,
          principles: [item, ...prev.principles],
        }),
        true
      );
    },
    [commitData]
  );

  const deletePrinciple = useCallback(
    (id: string) => {
      const idx = dataRef.current.principles.findIndex((p) => p.id === id);
      if (idx === -1) return;
      const deleted = dataRef.current.principles[idx];
      commitData(
        (prev) => ({
          ...prev,
          principles: prev.principles.filter((p) => p.id !== id),
        }),
        true
      );
      showNotice(`已删除准则「${deleted.title || deleted.content.slice(0, 14)}」`, 'info', {
        durationMs: 6000,
        action: {
          label: '撤销',
          onClick: () => {
            commitData((prev) => {
              if (prev.principles.some((p) => p.id === deleted.id)) return prev;
              const next = [...prev.principles];
              next.splice(Math.min(idx, next.length), 0, deleted);
              return { ...prev, principles: next };
            }, true);
          },
        },
      });
    },
    [commitData, showNotice]
  );

  // Settings
  const updateSettings = useCallback(
    (patch: Partial<WorkspaceSettings>) => {
      commitData(
        (prev) => ({
          ...prev,
          settings: { ...prev.settings, ...patch },
        }),
        true
      );
    },
    [commitData]
  );

  const toggleTheme = useCallback(() => {
    commitData(
      (prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          theme: prev.settings.theme === 'dark' ? 'light' : 'dark',
        },
      }),
      true
    );
  }, [commitData]);

  // Migration confirm, JSON import & CSV batch import
  const confirmMigration = useCallback(() => {
    if (!migrationPreview) return;
    const prevSnapshot = dataRef.current;
    try {
      exportPreMigrationSnapshot(migrationPreview.rawSnapshot);
      const check = verifyMigrationIntegrity(migrationPreview);
      if (!check.ok) {
        showNotice(`迁移校验失败，已自动回滚：${check.reason}`, 'error');
        return;
      }
      const nextData: WorkspaceData = {
        ...migrationPreview.migratedData,
        revision: (prevSnapshot.revision ?? 0) + 1,
      };
      const ok = persistenceRef.current.flushNow(nextData);
      if (!ok) {
        persistenceRef.current.flushNow(prevSnapshot);
        showNotice('写入迁移数据时存储异常，已保留原始数据。', 'error');
        return;
      }
      setData(nextData);
      dataRef.current = nextData;
      setMigrationPreview(null);
      setWorkspaceGeneration(value => value + 1);
      showNotice('旧版数据无损迁移完成，原始快照已自动备份下载。');
    } catch (err) {
      persistenceRef.current.flushNow(prevSnapshot);
      showNotice(
        `迁移异常已回滚：${err instanceof Error ? err.message : '未知错误'}`,
        'error'
      );
    }
  }, [migrationPreview, showNotice]);

  const importJsonFile = useCallback(
    async (file: File) => {
      if (isReadOnlyRef.current) {
        showNotice('当前窗口处于只读保护模式，请接管编辑权后再导入', 'warning');
        return;
      }
      const text = await file.text();
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        showNotice('JSON 文件格式无法解析，请确认备份文件完整性。', 'error');
        return;
      }

      if (isLegacyBackupPayload(parsed)) {
        const report = buildMigrationPreview(parsed, 'jsonFile', 0);
        setMigrationPreview(report);
        setSettingsModalOpen(false);
        return;
      }

      const v26 = parsed as WorkspaceBackupV26;
      if (v26 && v26.schemaVersion === 26 && Array.isArray(v26.workItems)) {
        const restoredFiles = await restoreAttachmentsFromBackup(v26);
        const { attachmentsData: _discard, ...cleanData } = v26;
        void _discard;
        const normalizedBackup = normalizeLoadedWorkspace(cleanData);
        setSelectedItemId(null);
        setCompletionPrompt(null);
        setPrefillExperienceSource(null);
        setPreviewAttachment(null);
        commitData(() => normalizedBackup, true);
        setWorkspaceGeneration(value => value + 1);
        setSettingsModalOpen(false);
        showNotice(
          `已恢复 V26 备份（${normalizedBackup.workItems.length} 条事项${
            restoredFiles > 0 ? `，${restoredFiles} 个附件` : ''
          }）`
        );
        return;
      }

      showNotice('未识别的备份文件格式。', 'error');
    },
    [commitData, showNotice]
  );

  const applyCsvImport = useCallback(
    (preview: CsvImportPreview): { inserted: number; updated: number } => {
      let inserted = 0;
      let updated = 0;
      const nowIso = new Date().toISOString();

      commitData((prev) => {
        const nextItems = [...prev.workItems];
        for (const row of preview.rows) {
          if (row.action === 'update' && row.id) {
            const idx = nextItems.findIndex((it) => it.id === row.id);
            if (idx !== -1) {
              nextItems[idx] = {
                ...nextItems[idx],
                ...row.patch,
                id: nextItems[idx].id,
                updatedAt: nowIso,
              };
              updated += 1;
              continue;
            }
          }
          const id =
            row.patch.id && !nextItems.some((it) => it.id === row.patch.id)
              ? row.patch.id
              : generateWorkItemId(row.patch.kind, nextItems);
          const created: WorkItem = {
            id,
            kind: row.patch.kind,
            title: row.patch.title,
            project: row.patch.project || prev.settings.activeProject || 'E68',
            category: row.patch.category || '综合事务',
            status: row.patch.status || '未开始',
            priority: row.patch.priority || 'P2',
            risk: row.patch.risk || 'Medium',
            projectPhase: row.patch.projectPhase,
            ecrStage: row.patch.ecrStage,
            dueDate: row.patch.dueDate,
            doneDate: row.patch.doneDate,
            waitingOn: row.patch.waitingOn,
            verificationEvidence: row.patch.verificationEvidence,
            resume: row.patch.resume ?? {
              stoppedAt: '',
              ruledOut: '',
              firstStepBack: '',
              updatedAt: nowIso,
            },
            hypotheses: row.patch.kind === 'issue' ? [] : undefined,
            experiments: row.patch.kind === 'issue' ? [] : undefined,
            reminders: [],
            attachments: [],
            logs: [],
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          nextItems.unshift(created);
          inserted += 1;
        }
        return { ...prev, workItems: nextItems };
      }, true);

      showNotice(
        `CSV 导入完成：新增 ${inserted} 条，更新 ${updated} 条${
          preview.downgradedCount > 0
            ? `（${preview.downgradedCount} 条缺验证证据问题已保持「进行中」）`
            : ''
        }`
      );
      return { inserted, updated };
    },
    [commitData, showNotice]
  );

  const resetDemoData = useCallback(() => {
    const fresh = createDemoSeedData();
    commitData(() => fresh, true);
    setWorkspaceGeneration(value => value + 1);
    setSelectedItemId(null);
    showNotice('已恢复默认示例数据');
  }, [commitData, showNotice]);

  // Safe Reset: exports verified full JSON backup (including attachments) first, aborts on error, then clears IDB attachments & seeds demo
  const resetDemoDataWithBackup = useCallback(async () => {
    if (isReadOnlyRef.current) {
      return { ok: false, error: '当前窗口处于只读模式，请先接管编辑权' };
    }
    try {
      const { filename } = await exportFullBackupJson(dataRef.current);
      await clearAllFileRecords();
      await persistenceRef.current.clearAllStores();
      const fresh: WorkspaceData = {
        ...createDemoSeedData(),
        revision: (dataRef.current.revision ?? 0) + 1,
      };
      dataRef.current = fresh;
      setData(fresh);
      setWorkspaceGeneration(value => value + 1);
      persistenceRef.current.flushNow(fresh);
      setSelectedItemId(null);
      setCompletionPrompt(null);
      showNotice(`已先自动备份 ${filename}，并完成演示数据重置`);
      return { ok: true, backupFilename: filename };
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : '自动备份失败或被浏览器拦截，已中止重置';
      showNotice(`重置已中止：${msg}`, 'error');
      return { ok: false, error: msg };
    }
  }, [showNotice]);

  const backupOverdue = useMemo(
    () => isBackupOverdue(data.settings.lastBackupAt, 7),
    [data.settings.lastBackupAt]
  );

  const latestNotice = notices.length > 0 ? notices[notices.length - 1] : null;

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      data,
      todayDate,
      activeTab,
      setActiveTab,
      lastLibraryTab,
      mindModeRequest,
      openMindQuickMode,
      clearMindModeRequest,
      quickCaptureTrigger,
      requestQuickCapture,
      selectedItemId,
      selectItem,
      focusFieldRequest,
      requestFocusField,
      clearFocusFieldRequest: () => setFocusFieldRequest(null),
      flushNow,
      lastSavedAt,
      storageError,
      dismissStorageError: () => {
        persistenceRef.current.clearError();
        setStorageError(null);
      },
      backupOverdue,
      isReadOnlyTab,
      readOnlyReason,
      takeoverWriteLock,
      commandPaletteOpen,
      setCommandPaletteOpen,
      shortcutHelpOpen,
      setShortcutHelpOpen,
      eveningReviewOpen,
      setEveningReviewOpen,
      meetingModalOpen,
      setMeetingModalOpen,
      settingsModalOpen,
      setSettingsModalOpen,
      guideQuickDrawerOpen,
      setGuideQuickDrawerOpen,
      previewAttachment,
      setPreviewAttachment,
      migrationPreview,
      dismissMigrationPreview: () => setMigrationPreview(null),
      confirmMigration,
      importJsonFile,
      applyCsvImport,
      firedReminders,
      missedWhileAwayCount,
      reminderCenterOpen,
      setReminderCenterOpen,
      addReminder,
      acknowledgeReminder,
      snoozeReminder,
      cancelReminder,
      createWorkItem,
      removeAttachment,
      updateWorkItem,
      deleteWorkItem,
      toggleCompleteWorkItem,
      convertWorkItemKind,
      createLinkedWorkItem,
      addWorkItemLog,
      toggleFocusForDate,
      setFocusIdsForDate,
      markEveningChecked,
      completionPrompt,
      dismissCompletionPrompt: () => setCompletionPrompt(null),
      pendingKnowledgeItems,
      removePendingKnowledge,
      prefillExperienceSource,
      startExperienceFromWorkItem,
      clearPrefillExperienceSource: () => setPrefillExperienceSource(null),
      addProject,
      updateProject,
      renameAndUpdateProject,
      deleteProject,
      setActiveProject,
      toggleVModelItem,
      cycleVModelItemState,
      updateVModelItem,
      addVModelItem,
      deleteVModelItem,
      addPrototype,
      updatePrototype,
      deletePrototype,
      addEcrHistory,
      toggleEcrChecklist,
      updateCustomConfig,
      resetEcrConfigToDefault,
      clearSampleData,
      saveGuideRun,
      upsertSceneGuide,
      deleteSceneGuide,
      reorderSceneGuide,
      upsertContact,
      deleteContact,
      upsertDecision,
      deleteDecision,
      upsertExperience,
      toggleExperienceStar,
      deleteExperience,
      upsertNote,
      deleteNote,
      togglePrincipleFavorite,
      addCustomPrinciple,
      deletePrinciple,
      updateSettings,
      toggleTheme,
      notice: latestNotice,
      notices,
      dismissNotice,
      showNotice,
      resetDemoData,
      resetDemoDataWithBackup,
    }),
    [
      data,
      todayDate,
      activeTab,
      setActiveTab,
      lastLibraryTab,
      mindModeRequest,
      openMindQuickMode,
      clearMindModeRequest,
      quickCaptureTrigger,
      requestQuickCapture,
      selectedItemId,
      selectItem,
      focusFieldRequest,
      requestFocusField,
      flushNow,
      lastSavedAt,
      storageError,
      backupOverdue,
      isReadOnlyTab,
      readOnlyReason,
      takeoverWriteLock,
      commandPaletteOpen,
      shortcutHelpOpen,
      eveningReviewOpen,
      meetingModalOpen,
      settingsModalOpen,
      guideQuickDrawerOpen,
      previewAttachment,
      migrationPreview,
      confirmMigration,
      importJsonFile,
      applyCsvImport,
      firedReminders,
      missedWhileAwayCount,
      reminderCenterOpen,
      addReminder,
      acknowledgeReminder,
      snoozeReminder,
      cancelReminder,
      createWorkItem,
      removeAttachment,
      updateWorkItem,
      deleteWorkItem,
      toggleCompleteWorkItem,
      convertWorkItemKind,
      createLinkedWorkItem,
      addWorkItemLog,
      toggleFocusForDate,
      setFocusIdsForDate,
      markEveningChecked,
      completionPrompt,
      pendingKnowledgeItems,
      removePendingKnowledge,
      prefillExperienceSource,
      startExperienceFromWorkItem,
      addProject,
      updateProject,
      renameAndUpdateProject,
      deleteProject,
      setActiveProject,
      toggleVModelItem,
      cycleVModelItemState,
      updateVModelItem,
      addVModelItem,
      deleteVModelItem,
      addPrototype,
      updatePrototype,
      deletePrototype,
      addEcrHistory,
      toggleEcrChecklist,
      updateCustomConfig,
      resetEcrConfigToDefault,
      clearSampleData,
      saveGuideRun,
      upsertSceneGuide,
      deleteSceneGuide,
      reorderSceneGuide,
      upsertContact,
      deleteContact,
      upsertDecision,
      deleteDecision,
      upsertExperience,
      toggleExperienceStar,
      deleteExperience,
      upsertNote,
      deleteNote,
      togglePrincipleFavorite,
      addCustomPrinciple,
      deletePrinciple,
      updateSettings,
      toggleTheme,
      latestNotice,
      notices,
      dismissNotice,
      showNotice,
      resetDemoData,
      resetDemoDataWithBackup,
    ]
  );

  return (
    <WorkspaceContext.Provider value={value}>
      <React.Fragment key={workspaceGeneration}>{children}</React.Fragment>
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used within WorkspaceProvider');
  return ctx;
}
