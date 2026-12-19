import React from 'react';
import {
  BarChart3,
  BookOpen,
  Compass,
  Download,
  FolderKanban,
  Lightbulb,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
  Sun,
} from 'lucide-react';
import { useOfflineDownload } from '../../hooks/useOfflineDownload';
import { useWorkspace } from '../../store/useWorkspaceStore';
import type { NavTab } from '../../types/schema';

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'today', label: '今天', shortLabel: '今天', icon: Sun },
  { id: 'project', label: '项目', shortLabel: '项目', icon: FolderKanban },
  { id: 'guide', label: '流程与指南', shortLabel: '流程', icon: Compass },
  { id: 'knowledge', label: '知识', shortLabel: '知识', icon: Lightbulb },
  { id: 'outcome', label: '成果', shortLabel: '成果', icon: BarChart3 },
  { id: 'mind', label: '思考与行动', shortLabel: '思考', icon: BookOpen },
];

export function Sidebar() {
  const {
    data,
    activeTab,
    setActiveTab,
    requestQuickCapture,
    setSettingsModalOpen,
    updateSettings,
    toggleTheme,
    backupOverdue,
    firedReminders,
    pendingKnowledgeItems,
  } = useWorkspace();

  const { downloading, downloadOffline } = useOfflineDownload();

  const collapsed = data.settings.sidebarCollapsed;
  const firedCount = firedReminders.length;
  const pendingKnowledgeCount = pendingKnowledgeItems.length;

  return (
    <>
      {/* Desktop High-Contrast Dark Slate Sidebar (V24 Spatial Anchor) */}
      <aside
        aria-label="主导航栏"
        className={`hidden md:flex flex-col border-r border-[var(--rail-border)] bg-gradient-to-b from-[var(--rail-bg)] to-[var(--rail-bg-end)] text-[var(--rail-text)] shrink-0 transition-[width] duration-150 ${
          collapsed ? 'w-[64px]' : 'w-[196px]'
        }`}
      >
        {/* Minimal Brand Header */}
        <div
          className={`flex items-center ${
            collapsed ? 'justify-center px-2' : 'justify-between px-4'
          } h-14 border-b border-[var(--rail-border)]`}
        >
          {!collapsed && (
            <div className="min-w-0">
              <div className="text-[14px] font-semibold tracking-tight text-[var(--rail-text)] whitespace-nowrap truncate">
                ECU 工作台
              </div>
              <div className="text-[12px] text-[var(--rail-text-subtle)] whitespace-nowrap truncate">
                纯离线硬件工程版
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={() => updateSettings({ sidebarCollapsed: !collapsed })}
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

        {/* 6 Main Navigation Entries */}
        <nav className="flex-1 p-2.5 space-y-1">
          {NAV_ITEMS.map((nav) => {
            const Icon = nav.icon;
            const active = activeTab === nav.id;
            return (
              <button
                key={nav.id}
                type="button"
                onClick={() => setActiveTab(nav.id)}
                title={collapsed ? nav.label : undefined}
                aria-current={active ? 'page' : undefined}
                className={`relative flex w-full items-center ${
                  collapsed ? 'justify-center px-2' : 'gap-2.5 px-3'
                } py-2 rounded-lg text-[13px] transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[var(--rail-active)] text-[var(--on-accent)] font-semibold shadow-sm'
                    : 'text-[var(--rail-text-muted)] hover:bg-[var(--rail-hover)] hover:text-[var(--rail-text)]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="truncate">{nav.label}</span>}
                {nav.id === 'today' && firedCount > 0 && (
                  <span
                    className={`${
                      collapsed ? 'absolute right-1.5 top-1.5' : 'ml-auto'
                    } text-xs font-mono-num font-semibold ${
                      active ? 'text-[var(--on-accent)]' : 'text-[#fca5a5]'
                    }`}
                  >
                    {firedCount}
                  </span>
                )}
                {nav.id === 'knowledge' && pendingKnowledgeCount > 0 && (
                  <span
                    title={`有 ${pendingKnowledgeCount} 条已闭环高风险事项待沉淀经验`}
                    className={`${
                      collapsed ? 'absolute right-1.5 top-1.5' : 'ml-auto'
                    } text-xs font-mono-num font-semibold ${
                      active ? 'text-[var(--on-accent)]' : 'text-[#fcd34d]'
                    }`}
                  >
                    {pendingKnowledgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Quiet Utility Controls */}
        <div className="border-t border-[var(--rail-border)] p-2.5 space-y-1">
          <button
            type="button"
            onClick={() => downloadOffline(true)}
            disabled={downloading}
            title="下载可双击 100% 离线运行的单文件 HTML（含当前数据）"
            aria-label="下载离线单文件版"
            className={`flex w-full items-center ${
              collapsed ? 'justify-center px-2' : 'gap-2.5 px-3'
            } py-2 rounded-lg text-[13px] text-[#93c5fd] hover:bg-[var(--rail-hover)] hover:text-[var(--rail-text)] transition-colors whitespace-nowrap disabled:opacity-60`}
          >
            <Download className="h-4 w-4 shrink-0" />
            {!collapsed && <span>{downloading ? '打包下载中…' : '下载离线版'}</span>}
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            title={data.settings.theme === 'dark' ? '切换浅色模式' : '切换深色模式'}
            aria-label={data.settings.theme === 'dark' ? '切换浅色模式' : '切换深色模式'}
            className={`flex w-full items-center ${
              collapsed ? 'justify-center px-2' : 'gap-2.5 px-3'
            } py-2 rounded-lg text-[13px] text-[var(--rail-text-muted)] hover:bg-[var(--rail-hover)] hover:text-[var(--rail-text)] transition-colors whitespace-nowrap`}
          >
            {data.settings.theme === 'dark' ? (
              <Sun className="h-4 w-4 shrink-0" />
            ) : (
              <Moon className="h-4 w-4 shrink-0" />
            )}
            {!collapsed && (
              <span>{data.settings.theme === 'dark' ? '浅色主题' : '深色主题'}</span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setSettingsModalOpen(true)}
            title={
              backupOverdue
                ? '设置与数据（超过 7 天未备份）'
                : '设置与数据'
            }
            aria-label="设置与数据"
            className={`relative flex w-full items-center ${
              collapsed ? 'justify-center px-2' : 'gap-2.5 px-3'
            } py-2 rounded-lg text-[13px] text-[var(--rail-text-muted)] hover:bg-[var(--rail-hover)] hover:text-[var(--rail-text)] transition-colors whitespace-nowrap`}
          >
            <span className="relative inline-flex">
              <Settings className="h-4 w-4 shrink-0" />
              {backupOverdue && (
                <span
                  aria-label="建议备份"
                  className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-[#fbbf24]"
                />
              )}
            </span>
            {!collapsed && <span>设置与数据</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Floating Quick-Add Button */}
      <button
        type="button"
        onClick={requestQuickCapture}
        aria-label="快速记一件事"
        title="快速记一件事"
        className="fixed right-4 bottom-16 z-30 flex md:hidden h-11 w-11 items-center justify-center rounded-full bg-[var(--accent-solid)] text-[var(--on-accent)] shadow-[var(--shadow-modal)] hover:bg-[var(--accent-hover)] active:scale-95 transition-transform"
      >
        <Plus className="h-5 w-5" />
      </button>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="移动端导航"
        className="fixed bottom-0 inset-x-0 z-30 flex md:hidden items-center justify-around border-t border-[var(--rail-border)] bg-[var(--rail-bg)] px-1 py-1.5"
      >
        {NAV_ITEMS.map((nav) => {
          const Icon = nav.icon;
          const active = activeTab === nav.id;
          return (
            <button
              key={nav.id}
              type="button"
              onClick={() => setActiveTab(nav.id)}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-col items-center gap-0.5 px-1.5 py-1 rounded-md text-xs whitespace-nowrap ${
                active
                  ? 'text-[#93c5fd] font-semibold'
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
          onClick={() => setSettingsModalOpen(true)}
          aria-label="设置与数据"
          className="relative flex flex-col items-center gap-0.5 px-1.5 py-1 rounded-md text-xs text-[var(--rail-text-subtle)] whitespace-nowrap"
        >
          <Settings className="h-4 w-4" />
          <span>设置</span>
          {backupOverdue && (
            <span className="absolute right-1.5 top-1 h-1.5 w-1.5 rounded-full bg-[#fbbf24]" />
          )}
        </button>
      </nav>
    </>
  );
}
