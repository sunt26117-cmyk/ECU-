import React from 'react';
import { AlertTriangle, Lock, X } from 'lucide-react';
import { AttachmentPreviewModal } from './components/common/AttachmentPreviewModal';
import { WorkItemDrawer } from './components/common/WorkItemDrawer';
import { BottomPrincipleBar } from './components/layout/BottomPrincipleBar';
import { CompletionPromptBar } from './components/layout/CompletionPromptBar';
import { QuickGuideDrawer } from './components/layout/QuickGuideDrawer';
import { Sidebar } from './components/layout/Sidebar';
import { CommandPaletteModal } from './components/modals/CommandPaletteModal';
import { EveningReviewModal } from './components/modals/EveningReviewModal';
import { MeetingModeModal } from './components/modals/MeetingModeModal';
import { MigrationPreviewModal } from './components/modals/MigrationPreviewModal';
import { SettingsModal } from './components/modals/SettingsModal';
import { ShortcutHelpModal } from './components/modals/ShortcutHelpModal';
import { FiredReminderModal, UrgentReminderBar } from './components/reminders/FiredReminderModal';
import { useDrawerLayout } from './hooks/useDrawerLayout';
import { GateNavigation } from './navigation/GateNavigation';
import { LibraryNavigation } from './navigation/LibraryNavigation';
import { WorkspacePages } from './navigation/WorkspacePages';
import { WorkspaceProvider, useWorkspace } from './store/useWorkspaceStore';
import './styles/detail-drawer.css';

function WorkbenchShell() {
  const {
    data,
    selectedItemId,
    selectItem,
    storageError,
    dismissStorageError,
    isReadOnlyTab,
    readOnlyReason,
    takeoverWriteLock,
    setSettingsModalOpen,
    previewAttachment,
    setPreviewAttachment,
    notices,
    dismissNotice,
  } = useWorkspace();

  const drawerOpen = !!selectedItemId && data.workItems.some(item => item.id === selectedItemId);
  const drawer = useDrawerLayout(drawerOpen ? selectedItemId : null);

  return (
    <div
      ref={drawer.shell}
      className="flex h-full w-full overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]"
    >
      <div ref={drawer.background} className={`flex flex-1 min-w-0 ${drawer.push ? 'detail-push' : ''}`}>
        <Sidebar />
        <div className="flex flex-1 min-w-0 flex-col overflow-hidden">
          <UrgentReminderBar />
          {/* Cross-Tab Read-Only Protection Guard Banner */}
          {isReadOnlyTab && (
            <div
              role="status"
              aria-live="polite"
              className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--sem-amber)]/35 bg-[var(--sem-amber-soft)] px-5 py-2 text-xs text-[var(--text-primary)]"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Lock className="h-3.5 w-3.5 shrink-0 text-[var(--sem-amber)]" />
                <span className="truncate">
                  {readOnlyReason || '检测到已在另一标签页打开，当前处于只读保护模式以防覆盖'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => takeoverWriteLock()}
                className="shrink-0 rounded-md bg-[var(--accent-solid)] px-2.5 py-1 text-xs font-medium text-[var(--on-accent)] hover:brightness-[0.92] whitespace-nowrap"
              >
                接管编辑权
              </button>
            </div>
          )}

          {/* QuotaExceededError / Storage Failure Protection Banner */}
          {storageError && (
            <div
              role="alert"
              className="flex items-center justify-between gap-3 border-b border-[var(--sem-red)]/30 bg-[var(--sem-red-soft)] px-5 py-2.5 text-xs text-[var(--text-primary)]"
            >
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--sem-red)]" />
                <span>{storageError}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setSettingsModalOpen(true)}
                  className="rounded-md bg-[var(--sem-red-solid)] px-2.5 py-1 text-[var(--on-accent)] hover:brightness-[0.92] font-medium whitespace-nowrap"
                >
                  立即导出备份
                </button>
                <button
                  type="button"
                  onClick={dismissStorageError}
                  aria-label="关闭存储警告"
                  className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Completion -> EDR / Experience Light Prompt */}
          <CompletionPromptBar />

          <WorkspacePages />

          {/* Quiet 32px Bottom Principle Bar (optional via Settings, static click-to-cycle) */}
          <BottomPrincipleBar />
        </div>
      </div>

      {drawer.overlay && (
        <div
          aria-hidden="true"
          onClick={() => selectItem(null)}
          className="fixed inset-0 z-[calc(var(--z-drawer)-1)] bg-black/25"
        />
      )}
      <WorkItemDrawer layout={drawer} />

      {/* Slide-Over Non-Disruptive Quick Guide & Offline Docs Reference Drawer */}
      <QuickGuideDrawer />

      {/* Modals */}
      <CommandPaletteModal />
      <ShortcutHelpModal />
      <EveningReviewModal />
      <MeetingModeModal />
      <SettingsModal />
      <MigrationPreviewModal />
      <FiredReminderModal />
      <AttachmentPreviewModal
        attachment={previewAttachment}
        onClose={() => setPreviewAttachment(null)}
      />

      {/* Multi-Slot Undo Toast Stack (supports independent undo for back-to-back deletions) */}
      {notices.length > 0 && (
        <div
          aria-live="polite"
          className={`fixed bottom-16 md:bottom-11 z-[var(--z-toast)] flex max-w-[92vw] flex-col gap-2 transition-all ${
            drawerOpen && !drawer.expanded
              ? 'detail-toast'
              : 'left-1/2 -translate-x-1/2 md:left-auto md:translate-x-0 md:right-5'
          }`}
        >
          {notices.map((n) => (
            <div
              key={n.id}
              role="status"
              className={`flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2 text-xs shadow-[var(--shadow-modal)] ${
                n.tone === 'error'
                  ? 'border-[var(--sem-red)]/40 bg-[var(--sem-red-soft)] text-[var(--sem-red-text)]'
                  : n.tone === 'warning'
                  ? 'border-[var(--sem-amber)]/40 bg-[var(--sem-amber-soft)] text-[var(--sem-amber-text)]'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
              }`}
            >
              <span className="leading-snug">{n.message}</span>
              <div className="flex items-center gap-1.5 shrink-0">
                {n.action && (
                  <button
                    type="button"
                    onClick={n.action.onClick}
                    className="rounded-md bg-[var(--accent-solid)] px-2.5 py-1 text-xs font-medium text-[var(--on-accent)] hover:brightness-[0.92] transition-colors whitespace-nowrap"
                  >
                    {n.action.label}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => dismissNotice(n.id)}
                  aria-label="关闭通知"
                  className="p-0.5 opacity-60 hover:opacity-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <WorkspaceProvider>
      <LibraryNavigation>
        <GateNavigation>
          <WorkbenchShell />
        </GateNavigation>
      </LibraryNavigation>
    </WorkspaceProvider>
  );
}
