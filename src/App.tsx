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
import { FiredReminderModal } from './components/reminders/FiredReminderModal';
import { GuideView } from './components/views/GuideView';
import { KnowledgeView } from './components/views/KnowledgeView';
import { MindActionView } from './components/views/MindActionView';
import { OutcomeView } from './components/views/OutcomeView';
import { ProjectView } from './components/views/ProjectView';
import { TodayView } from './components/views/TodayView';
import { WorkspaceProvider, useWorkspace } from './store/useWorkspaceStore';

function WorkbenchShell() {
  const {
    activeTab,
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

  return (
    <div className="flex h-full w-full overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* 6-Entry Left Sidebar */}
      <Sidebar />

      {/* Main Content Column (push drawer only on xl >= 1280px so 1024px laptops stay spacious) */}
      <div
        className={`flex flex-1 min-w-0 flex-col overflow-hidden transition-[padding-right] duration-150 ${
          selectedItemId ? 'xl:pr-[460px]' : ''
        }`}
      >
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

        {/* Active Module Scroll Viewport */}
        <main
          className="flex-1 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget && selectedItemId) {
              selectItem(null);
            }
          }}
        >
          {activeTab === 'today' && <TodayView />}
          {activeTab === 'project' && <ProjectView />}
          {activeTab === 'guide' && <GuideView />}
          {activeTab === 'knowledge' && <KnowledgeView />}
          {activeTab === 'outcome' && <OutcomeView />}
          {activeTab === 'mind' && <MindActionView />}
        </main>

        {/* Quiet 32px Bottom Principle Bar (optional via Settings, static click-to-cycle) */}
        <BottomPrincipleBar />
      </div>

      {/* Overlay Scrim for Drawer on viewports < xl (1280px) */}
      {selectedItemId && (
        <div
          aria-hidden="true"
          onClick={() => selectItem(null)}
          className="fixed inset-0 z-[calc(var(--z-drawer)-1)] bg-black/25 xl:hidden"
        />
      )}

      {/* Right 460px On-Demand Detail Drawer */}
      <WorkItemDrawer />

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
            selectedItemId
              ? 'left-1/2 -translate-x-1/2 xl:left-auto xl:translate-x-0 xl:right-[480px]'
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
      <WorkbenchShell />
    </WorkspaceProvider>
  );
}
