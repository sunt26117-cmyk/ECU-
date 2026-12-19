import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Compass,
  CornerDownLeft,
  Download,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  Keyboard,
  Moon,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { parseQuickCaptureInput } from '../../engines/reminderEngine';
import {
  exportFullBackupJson,
  exportWorkItemsCsv,
  exportWorkItemsIcsFile,
} from '../../storage/backup';
import { useWorkspace } from '../../store/useWorkspaceStore';
import type { WorkItemKind } from '../../types/schema';
import { Dialog } from '../common/Dialog';

interface QuickCommand {
  id: string;
  label: string;
  hint: string;
  keywords: string;
  icon: React.ComponentType<{ className?: string }>;
  run: () => void;
}

export function CommandPaletteModal() {
  const {
    data,
    commandPaletteOpen,
    setCommandPaletteOpen,
    createWorkItem,
    selectItem,
    setActiveTab,
    openMindQuickMode,
    setActiveProject,
    setEveningReviewOpen,
    setMeetingModalOpen,
    setShortcutHelpOpen,
    updateSettings,
    showNotice,
  } = useWorkspace();

  const [query, setQuery] = useState('');
  const [captureKind, setCaptureKind] = useState<WorkItemKind>('quickMemo');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (commandPaletteOpen) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [commandPaletteOpen]);

  const parsedCapture = useMemo(() => parseQuickCaptureInput(query), [query]);

  const quickCommands = useMemo<QuickCommand[]>(() => {
    const activeProj = data.settings.activeProject || data.projects[0]?.name || 'E68';
    const base: QuickCommand[] = [
      {
        id: 'cmd_new_issue',
        label: '新建硬件问题（Issue）',
        hint: activeProj,
        keywords: '新建问题 issue bug 异常 失效',
        icon: Plus,
        run: () => {
          const created = createWorkItem({
            kind: 'issue',
            title: '新硬件问题（待补充）',
            project: activeProj,
          });
          setCommandPaletteOpen(false);
          selectItem(created.id);
        },
      },
      {
        id: 'cmd_new_task',
        label: '新建工程任务（Task）',
        hint: activeProj,
        keywords: '新建任务 task 待办',
        icon: Plus,
        run: () => {
          const created = createWorkItem({
            kind: 'task',
            title: '新工程任务（待补充）',
            project: activeProj,
          });
          setCommandPaletteOpen(false);
          selectItem(created.id);
        },
      },
      {
        id: 'cmd_stuck',
        label: '卡住了（30 秒快速理清）',
        hint: '思考与行动',
        keywords: '卡住了 理清 思考 焦虑 梳理 stuck mind quick',
        icon: Compass,
        run: () => {
          setCommandPaletteOpen(false);
          openMindQuickMode();
        },
      },
      {
        id: 'cmd_evening',
        label: '打开下班核查',
        hint: '收尾',
        keywords: '下班核查 收尾 复盘 evening',
        icon: Moon,
        run: () => {
          setCommandPaletteOpen(false);
          setEveningReviewOpen(true);
        },
      },
      {
        id: 'cmd_meeting',
        label: '打开会议记录模式',
        hint: '纪要',
        keywords: '会议 纪要 meeting',
        icon: FileText,
        run: () => {
          setCommandPaletteOpen(false);
          setMeetingModalOpen(true);
        },
      },
      {
        id: 'cmd_export_json',
        label: '导出完整 JSON 备份',
        hint: '含附件',
        keywords: '导出 备份 json backup',
        icon: Download,
        run: async () => {
          setCommandPaletteOpen(false);
          const { filename } = await exportFullBackupJson(data);
          updateSettings({ lastBackupAt: new Date().toISOString() });
          showNotice(`已导出备份：${filename}`);
        },
      },
      {
        id: 'cmd_export_ics',
        label: '导出 .ics 日历提醒文件',
        hint: '手机/Outlook',
        keywords: '导出 日历 ics calendar 提醒',
        icon: Calendar,
        run: () => {
          setCommandPaletteOpen(false);
          const { filename, eventCount } = exportWorkItemsIcsFile(data);
          showNotice(
            eventCount > 0
              ? `已导出 ${eventCount} 条日程至 ${filename}`
              : '当前无未完成的截止日或定时提醒'
          );
        },
      },
      {
        id: 'cmd_export_csv',
        label: '导出任务与问题 CSV 表格',
        hint: 'Excel 兼容',
        keywords: '导出 csv excel 表格',
        icon: FileSpreadsheet,
        run: () => {
          setCommandPaletteOpen(false);
          const filename = exportWorkItemsCsv(data);
          showNotice(`已导出表格：${filename}`);
        },
      },
      {
        id: 'cmd_shortcuts',
        label: '查看键盘快捷键速查',
        hint: '?',
        keywords: '快捷键 帮助 help shortcut',
        icon: Keyboard,
        run: () => {
          setCommandPaletteOpen(false);
          setShortcutHelpOpen(true);
        },
      },
    ];

    const projectSwitches: QuickCommand[] = data.projects.map((p) => ({
      id: `cmd_proj_${p.id}`,
      label: `切换到项目 ${p.name}`,
      hint: p.phase,
      keywords: `切换项目 project ${p.name} ${p.phase}`,
      icon: FolderKanban,
      run: () => {
        setCommandPaletteOpen(false);
        setActiveProject(p.name);
        setActiveTab('project');
      },
    }));

    return [...base, ...projectSwitches];
  }, [
    data,
    createWorkItem,
    selectItem,
    setCommandPaletteOpen,
    setEveningReviewOpen,
    setMeetingModalOpen,
    setShortcutHelpOpen,
    setActiveProject,
    setActiveTab,
    openMindQuickMode,
    updateSettings,
    showNotice,
  ]);

  const filteredCommands = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return quickCommands.slice(0, 8);
    return quickCommands
      .filter(
        (c) =>
          c.label.toLowerCase().includes(q) ||
          c.keywords.toLowerCase().includes(q)
      )
      .slice(0, 5);
  }, [query, quickCommands]);

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return { items: [], decisions: [], experiences: [], guides: [] };
    return {
      items: data.workItems
        .filter(
          (w) =>
            w.title.toLowerCase().includes(q) ||
            w.id.toLowerCase().includes(q) ||
            w.project.toLowerCase().includes(q) ||
            w.resume.firstStepBack.toLowerCase().includes(q)
        )
        .slice(0, 6),
      decisions: data.decisions
        .filter(
          (d) =>
            d.title.toLowerCase().includes(q) ||
            d.finalDecision.toLowerCase().includes(q)
        )
        .slice(0, 3),
      experiences: data.experiences
        .filter(
          (e) =>
            e.title.toLowerCase().includes(q) ||
            e.oneLiner.toLowerCase().includes(q)
        )
        .slice(0, 3),
      guides: data.sceneGuides
        .filter(
          (g) =>
            g.title.toLowerCase().includes(q) ||
            g.keywords.some((k) => k.toLowerCase().includes(q))
        )
        .slice(0, 3),
    };
  }, [query, data]);

  if (!commandPaletteOpen) return null;

  const handleQuickCreate = () => {
    const clean = query.trim();
    if (!clean) return;
    const nowIso = new Date().toISOString();
    const created = createWorkItem({
      kind: captureKind,
      title: parsedCapture.title,
      project: data.settings.activeProject || data.projects[0]?.name || 'E68',
      reminders: parsedCapture.reminderAt
        ? [
            {
              id: `rem_${Date.now()}`,
              triggerAt: parsedCapture.reminderAt,
              level: parsedCapture.reminderLevel ?? 'important',
              status: 'scheduled',
              createdAt: nowIso,
            },
          ]
        : [],
    });
    setCommandPaletteOpen(false);
    showNotice(
      parsedCapture.timeLabel
        ? `已入箱并设 ${parsedCapture.timeLabel} 提醒：${created.title}`
        : `已极速入箱：${created.title}`
    );
  };

  const totalHits =
    filteredCommands.length +
    searchResults.items.length +
    searchResults.decisions.length +
    searchResults.experiences.length +
    searchResults.guides.length;

  return (
    <Dialog
      open={commandPaletteOpen}
      onClose={() => setCommandPaletteOpen(false)}
      title="极速录入与全库搜索"
      size="md"
      hideHeader
      initialFocusRef={inputRef}
      containerClassName="items-start justify-center pt-[12vh] px-4"
    >
      <div className="flex items-center gap-3 border-b border-[var(--border-hairline)] px-4 py-3">
        <Search className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && query.trim()) {
              e.preventDefault();
              handleQuickCreate();
            }
          }}
          placeholder='输入新事直接回车（如 "16:00 催测试反馈BCI排期"），或搜索命令与全库…'
          className="flex-1 bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
        />
        <button
          type="button"
          onClick={() => setCommandPaletteOpen(false)}
          aria-label="关闭命令面板"
          className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

        {/* Instant capture action bar */}
        {query.trim() && (
          <div className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-2.5 text-xs">
            <div className="min-w-0 flex-1">
              <span className="font-medium text-[var(--text-primary)]">
                回车入箱：{parsedCapture.title}
              </span>
              {parsedCapture.timeLabel && (
                <span className="ml-2 font-mono-num text-[var(--sem-amber-text)]">
                  自动设 {parsedCapture.timeLabel} 重要提醒
                </span>
              )}
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {(
                [
                  { id: 'quickMemo', label: '随手办' },
                  { id: 'task', label: '任务' },
                  { id: 'issue', label: '问题' },
                ] as const
              ).map((k) => (
                <button
                  key={k.id}
                  type="button"
                  onClick={() => setCaptureKind(k.id)}
                  className={`rounded px-2 py-0.5 text-xs ${
                    captureKind === k.id
                      ? 'bg-[var(--accent-solid)] text-[var(--on-accent)]'
                      : 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  {k.label}
                </button>
              ))}
              <button
                type="button"
                onClick={handleQuickCreate}
                className="ml-1 inline-flex items-center gap-1 rounded bg-[var(--accent-solid)] px-2.5 py-1 text-xs font-medium text-[var(--on-accent)] hover:brightness-[0.92]"
              >
                <CornerDownLeft className="h-3 w-3" />
                保存
              </button>
            </div>
          </div>
        )}

        {/* Quick commands & Cross-library search results */}
        <div className="max-h-96 overflow-y-auto p-2">
          {!query.trim() ? (
            <div className="space-y-2 p-1">
              <div className="px-2 pb-0.5 text-xs font-medium text-[var(--text-muted)]">
                快捷操作
              </div>
              {filteredCommands.map((cmd) => {
                const Icon = cmd.icon;
                return (
                  <button
                    key={cmd.id}
                    type="button"
                    onClick={cmd.run}
                    className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs hover:bg-[var(--bg-hover)]"
                  >
                    <span className="inline-flex items-center gap-2 font-medium text-[var(--text-primary)]">
                      <Icon className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                      {cmd.label}
                    </span>
                    <span className="text-xs font-mono-num text-[var(--text-muted)]">
                      {cmd.hint}
                    </span>
                  </button>
                );
              })}
              <div className="border-t border-[var(--border-hairline)] px-2.5 pt-2.5 text-xs text-[var(--text-muted)]">
                提示：直接输入文字回车即可入箱，支持自然语言时间（如「16:00 催样品」「明早9:30 温箱复测」）。
              </div>
            </div>
          ) : totalHits === 0 ? (
            <div className="px-3 py-5 text-center text-xs text-[var(--text-muted)]">
              全库未匹配到已有条目，按 Enter 可直接作为新事项入箱。
            </div>
          ) : (
            <div className="space-y-3 p-1">
              {filteredCommands.length > 0 && (
                <div>
                  <div className="px-2 pb-1 text-xs font-medium text-[var(--text-muted)]">
                    快捷命令
                  </div>
                  {filteredCommands.map((cmd) => {
                    const Icon = cmd.icon;
                    return (
                      <button
                        key={cmd.id}
                        type="button"
                        onClick={cmd.run}
                        className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs hover:bg-[var(--bg-hover)]"
                      >
                        <span className="inline-flex items-center gap-2 font-medium text-[var(--text-primary)]">
                          <Icon className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                          {cmd.label}
                        </span>
                        <span className="text-xs font-mono-num text-[var(--text-muted)]">
                          {cmd.hint}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {searchResults.items.length > 0 && (
                <div>
                  <div className="px-2 pb-1 text-xs font-medium text-[var(--text-muted)]">
                    任务与问题
                  </div>
                  {searchResults.items.map((it) => (
                    <button
                      key={it.id}
                      type="button"
                      onClick={() => {
                        setCommandPaletteOpen(false);
                        setActiveTab('today');
                        selectItem(it.id);
                      }}
                      className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs hover:bg-[var(--bg-hover)]"
                    >
                      <span className="truncate font-medium text-[var(--text-primary)]">
                        {it.title}
                      </span>
                      <span className="ml-2 shrink-0 text-xs text-[var(--text-muted)]">
                        {it.project} · {it.status}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {searchResults.decisions.length > 0 && (
                <div>
                  <div className="px-2 pb-1 text-xs font-medium text-[var(--text-muted)]">
                    工程决策（EDR）
                  </div>
                  {searchResults.decisions.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => {
                        setCommandPaletteOpen(false);
                        setActiveTab('knowledge');
                      }}
                      className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs hover:bg-[var(--bg-hover)]"
                    >
                      <span className="truncate text-[var(--text-primary)]">{d.title}</span>
                      <span className="ml-2 shrink-0 text-xs text-[var(--text-muted)]">
                        {d.project}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {searchResults.experiences.length > 0 && (
                <div>
                  <div className="px-2 pb-1 text-xs font-medium text-[var(--text-muted)]">
                    工程经验
                  </div>
                  {searchResults.experiences.map((e) => (
                    <button
                      key={e.id}
                      type="button"
                      onClick={() => {
                        setCommandPaletteOpen(false);
                        setActiveTab('knowledge');
                      }}
                      className="block w-full rounded-lg px-2.5 py-2 text-left text-xs hover:bg-[var(--bg-hover)]"
                    >
                      <div className="truncate font-medium text-[var(--text-primary)]">
                        {e.oneLiner}
                      </div>
                      <div className="text-xs text-[var(--text-muted)]">
                        {e.project} · {e.title}
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {searchResults.guides.length > 0 && (
                <div>
                  <div className="px-2 pb-1 text-xs font-medium text-[var(--text-muted)]">
                    工程场景指南
                  </div>
                  {searchResults.guides.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => {
                        setCommandPaletteOpen(false);
                        setActiveTab('guide');
                      }}
                      className="block w-full rounded-lg px-2.5 py-2 text-left text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                    >
                      {g.title}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
    </Dialog>
  );
}

