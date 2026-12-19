import React from 'react';
import {
  BarChart3,
  Bell,
  BookOpen,
  FolderKanban,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
  Sun,
} from 'lucide-react';
import { useWorkspace } from '../../store/useWorkspaceStore';
import type { NavTab } from '../../types/schema';

type SidebarNavId = 'today' | 'project' | 'library' | 'outcome';

const LIBRARY_TABS: NavTab[] = ['guide', 'knowledge', 'mind'];

const NAV_ITEMS: Array<{
  id: SidebarNavId;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'today', label: '今天', shortLabel: '今天', icon: Sun },
  { id: 'project', label: '项目', shortLabel: '项目', icon: FolderKanban },
  { id: 'library', label: '知识库', shortLabel: '知识库', icon: BookOpen },
  { id: 'outcome', label: '成果', shortLabel: '成果', icon: BarChart3 },
];

export function Sidebar() {
  const {
    data,
    activeTab,
    setActiveTab,
    lastLibraryTab,
    requestQuickCapture,
    setSettingsModalOpen,
    updateSettings,
    toggleTheme,
    backupOverdue,
    firedReminders,
    setReminderCenterOpen,
    isReadOnlyTab,
    pendingKnowledgeItems,
  } = useWorkspace();

  const [viewport, setViewport] = React.useState(() => window.innerWidth);
  React.useEffect(() => {
    const resize = () => setViewport(window.innerWidth);
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);

  // Older workspaces persisted false both for the default and for manual expansion.
  const [manual, setManual] = React.useState(() => {
    try { return localStorage.getItem('ecu_sidebar_manual') === '1'; }
    catch { return false; }
  });
  const [preview, setPreview] = React.useState<boolean>();
  const collapsed = isReadOnlyTab && preview !== undefined ? preview :
    data.settings.sidebarCollapsed || (!manual && viewport < 1200);
  const toggleRail = () => {
    if (isReadOnlyTab) {
      setPreview(!collapsed);
      return;
    }
    setManual(true);
    try { localStorage.setItem('ecu_sidebar_manual', '1'); } catch { /* session only */ }
    updateSettings({ sidebarCollapsed: !collapsed });
  };
  const firedCount = firedReminders.length;
  const reminderLabel = firedCount ? `提醒中心，${firedCount} 条待处理` : '提醒中心';
  const badge = firedCount > 0 && (
    <span className={`absolute -right-2.5 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-xs font-semibold font-mono-num ${firedReminders.some(f => f.reminder.level === 'urgent') ? 'bg-[var(--rail-badge-red)] text-[var(--on-accent)]' : 'bg-[var(--rail-badge-amber)] text-[var(--rail-badge-amber-fg)]'}`}>
      {firedCount > 99 ? '99+' : firedCount}
    </span>
  );
  const pendingKnowledgeCount = pendingKnowledgeItems.length;

  const isItemActive = (id: SidebarNavId): boolean => {
    if (id === 'library') return LIBRARY_TABS.includes(activeTab);
    return activeTab === id;
  };

  const handleSelectNav = (id: SidebarNavId) => {
    if (id === 'library') {
      setActiveTab(lastLibraryTab);
    } else {
      setActiveTab(id);
    }
  };

  return (
    <>
      {/* Desktop navigation */}
      <aside
        aria-label="主导航栏"
        className={`workbench-rail hidden md:flex flex-col border-r border-[var(--rail-border)] bg-[var(--rail-bg)] text-[var(--rail-text)] shrink-0 transition-[width] duration-150 ${
          collapsed ? 'w-[56px]' : viewport >= 1360 ? 'w-[208px]' : 'w-[176px]'
        }`}
      >
        {/* Minimal Brand Header */}
        <div
          className={`flex items-center ${
            collapsed ? 'justify-center px-2' : 'justify-between px-4'
          } h-16`}
        >
          {!collapsed && (
            <div className="min-w-0">
              <div className="text-base font-semibold tracking-tight text-[var(--rail-text)] whitespace-nowrap truncate">
                ECU 工作台
              </div>
              <div className="text-[13px] text-[var(--rail-text-subtle)] whitespace-nowrap truncate">
                纯离线硬件工程版
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={toggleRail}
            aria-label={collapsed ? '展开侧边栏' : '折叠侧边栏'}
            title={collapsed ? '展开侧边栏' : '折叠侧边栏'}
            className="rounded-md p-1.5 text-[var(--rail-text-subtle)] hover:bg-[var(--rail-hover)] hover:text-[var(--rail-text)] transition-colors"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        </div>

        {/* 4 Main Navigation Entries */}
        <nav className="flex-1 overflow-y-auto px-2 py-2 space-y-1">
          {NAV_ITEMS.map((nav) => {
            const Icon = nav.icon;
            const active = isItemActive(nav.id);
            return (
              <button
                key={nav.id}
                type="button"
                onClick={() => handleSelectNav(nav.id)}
                aria-label={collapsed ? nav.label : undefined}
                title={collapsed ? nav.label : undefined}
                aria-current={active ? 'page' : undefined}
                className={`relative flex w-full items-center ${
                  collapsed ? 'justify-center px-2' : 'gap-2.5 px-3'
                } min-h-10 py-2 rounded-lg text-sm transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[var(--rail-active)] text-[var(--rail-accent)] font-semibold'
                    : 'text-[var(--rail-text-muted)] hover:bg-[var(--rail-hover)] hover:text-[var(--rail-text)]'
                }`}
              >
                <Icon className="h-[18px] w-[18px] shrink-0" />
                {!collapsed && <span className="truncate">{nav.label}</span>}
                {nav.id === 'library' && pendingKnowledgeCount > 0 && (
                  <span
                    title={`有 ${pendingKnowledgeCount} 条已闭环高风险事项待沉淀经验`}
                    className={`${
                      collapsed ? 'absolute right-1 top-1' : 'ml-auto'
                    } inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-xs font-semibold font-mono-num bg-[var(--rail-badge-amber)] text-[var(--rail-badge-amber-fg)]`}
                  >
                    {pendingKnowledgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={() => setReminderCenterOpen(true)}
          aria-label={reminderLabel}
          title={reminderLabel}
          aria-haspopup="dialog"
          className={`mx-2 mb-2 flex items-center rounded-lg py-3 text-sm text-[var(--rail-text-muted)] hover:bg-[var(--rail-hover)] hover:text-[var(--rail-text)] ${collapsed ? 'justify-center' : 'gap-3 px-3'}`}
        >
          <span className="relative"><Bell size={18} />{badge}</span>
          {!collapsed && '提醒中心'}
        </button>

        {/* Bottom Quiet Utility Controls (Settings + Single Theme Icon Button) */}
        <div
          className={`border-t border-[var(--rail-border)] p-2.5 ${
            collapsed ? 'flex flex-col items-center gap-1' : 'flex items-center gap-1'
          }`}
        >
          <button
            type="button"
            onClick={() => setSettingsModalOpen(true)}
            title={
              backupOverdue
                ? '设置与数据（超过 7 天未备份）'
                : '设置与数据'
            }
            aria-label="设置与数据"
            className={`relative flex items-center ${
              collapsed ? 'w-full justify-center px-2' : 'flex-1 gap-2.5 px-3 min-w-0'
            } py-2 rounded-lg text-sm text-[var(--rail-text-muted)] hover:bg-[var(--rail-hover)] hover:text-[var(--rail-text)] transition-colors whitespace-nowrap`}
          >
            <span className="relative inline-flex shrink-0">
              <Settings className="h-4 w-4" />
              {backupOverdue && (
                <span
                  aria-label="建议备份"
                  className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-[var(--rail-badge-amber)]"
                />
              )}
            </span>
            {!collapsed && <span className="truncate">设置与数据</span>}
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            title={data.settings.theme === 'dark' ? '切换浅色模式' : '切换深色模式'}
            aria-label={data.settings.theme === 'dark' ? '切换浅色模式' : '切换深色模式'}
            className={`flex items-center justify-center rounded-lg p-2 text-[var(--rail-text-muted)] hover:bg-[var(--rail-hover)] hover:text-[var(--rail-text)] transition-colors shrink-0 ${
              collapsed ? 'w-full' : ''
            }`}
          >
            {data.settings.theme === 'dark' ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>
        </div>
      </aside>

      {/* Mobile Floating Quick-Add Button */}
      <button
        type="button"
        onClick={requestQuickCapture}
        aria-label="快速记一件事"
        title="快速记一件事"
        className="fixed right-4 bottom-20 z-[var(--z-sticky)] flex md:hidden h-11 w-11 items-center justify-center rounded-full bg-[var(--accent-solid)] text-[var(--on-accent)] shadow-[var(--shadow-modal)] hover:bg-[var(--accent-solid-hover)] active:scale-95 transition-transform"
      >
        <Plus className="h-5 w-5" />
      </button>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="移动端导航"
        className="workbench-rail fixed bottom-0 inset-x-0 z-[var(--z-sticky)] flex md:hidden items-center justify-around border-t border-[var(--rail-border)] bg-[var(--rail-bg)] px-1 py-1.5"
      >
        {NAV_ITEMS.map((nav) => {
          const Icon = nav.icon;
          const active = isItemActive(nav.id);
          return (
            <button
              key={nav.id}
              type="button"
              onClick={() => handleSelectNav(nav.id)}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded-md text-[13px] whitespace-nowrap ${
                active
                  ? 'bg-[var(--rail-active)] text-[var(--rail-accent)] font-semibold'
                  : 'text-[var(--rail-text-subtle)]'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{nav.shortLabel}</span>
            </button>
          );
        })}
        <button
          type="button"
          aria-label={reminderLabel}
          aria-haspopup="dialog"
          onClick={() => setReminderCenterOpen(true)}
          className="flex flex-col items-center gap-0.5 py-1 text-[13px] text-[var(--rail-text-subtle)]"
        >
          <span className="relative"><Bell size={16} />{badge}</span>
          提醒
        </button>
        <button
          type="button"
          onClick={() => setSettingsModalOpen(true)}
          aria-label="设置与数据"
          className="relative flex flex-col items-center gap-0.5 px-2 py-1 rounded-md text-[13px] text-[var(--rail-text-subtle)] whitespace-nowrap"
        >
          <Settings className="h-4 w-4" />
          <span>设置</span>
          {backupOverdue && (
            <span className="absolute right-1.5 top-1 h-1.5 w-1.5 rounded-full bg-[var(--rail-badge-amber)]" />
          )}
        </button>
      </nav>
    </>
  );
}
