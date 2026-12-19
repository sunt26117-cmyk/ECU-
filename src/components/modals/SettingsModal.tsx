import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Download,
  Eraser,
  FileSpreadsheet,
  FolderSync,
  Info,
  Moon,
  Plus,
  RotateCcw,
  Sun,
  Upload,
  X,
} from 'lucide-react';
import {
  decodeCsvBytes,
  previewWorkItemsCsvImport,
  type CsvImportPreview,
} from '../../engines/csvCodec';
import {
  countSampleRecords,
  resolveProjectPhases,
  resolveWorkCategories,
} from '../../engines/workspaceConfigEngine';
import { useOfflineDownload } from '../../hooks/useOfflineDownload';
import {
  exportFullBackupJson,
  exportWorkItemsCsv,
  exportWorkItemsIcsFile,
  pickBackupDirectory,
  supportsDirectoryBackup,
  syncBackupToBoundDirectory,
} from '../../storage/backup';
import { useWorkspace } from '../../store/useWorkspaceStore';

export function SettingsModal() {
  const {
    data,
    settingsModalOpen,
    setSettingsModalOpen,
    updateSettings,
    updateCustomConfig,
    clearSampleData,
    toggleTheme,
    importJsonFile,
    applyCsvImport,
    showNotice,
    resetDemoDataWithBackup,
    backupOverdue,
  } = useWorkspace();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const csvInputRef = useRef<HTMLInputElement | null>(null);
  const { downloading: downloadingOffline, downloadOffline } = useOfflineDownload();

  // Settings modal segmented tab navigation
  const [settingsTab, setSettingsTab] = useState<'offline' | 'vocab' | 'backup' | 'cleanup'>(
    'offline'
  );

  // Danger Zone Reset confirmation state
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [resetTypedText, setResetTypedText] = useState('');
  const [resetting, setResetting] = useState(false);

  // Custom vocabulary editor
  const [newCategory, setNewCategory] = useState('');
  const [newPhase, setNewPhase] = useState('');

  // CSV Import Preview state
  const [csvPreview, setCsvPreview] = useState<{
    filename: string;
    encoding: 'utf-8' | 'gb18030';
    preview: CsvImportPreview;
  } | null>(null);

  const sampleCount = useMemo(() => countSampleRecords(data), [data]);
  const workCategories = useMemo(
    () => resolveWorkCategories(data.customConfig),
    [data.customConfig]
  );
  const projectPhases = useMemo(
    () => resolveProjectPhases(data.customConfig),
    [data.customConfig]
  );

  if (!settingsModalOpen) return null;

  const canUseDirBackup = supportsDirectoryBackup();

  const handleExportJson = async () => {
    const { filename, attachmentCount } = await exportFullBackupJson(data);
    updateSettings({ lastBackupAt: new Date().toISOString() });
    showNotice(
      `已导出全量离线备份（含 ${attachmentCount} 个附件）：${filename}`
    );
  };

  const handleExportCsv = () => {
    const filename = exportWorkItemsCsv(data);
    showNotice(`已导出工作项表格（已防公式注入）：${filename}`);
  };

  const handleExportIcs = () => {
    const { filename, eventCount } = exportWorkItemsIcsFile(data);
    if (eventCount === 0) {
      showNotice('当前没有包含截止日、承诺日或已排程提醒的未完成事项', 'warning');
      return;
    }
    showNotice(`已导出 ${eventCount} 条日历日程快照（${filename}）`);
  };

  const handleCsvFileSelected = async (file: File) => {
    try {
      const buf = await file.arrayBuffer();
      const { text, encoding } = decodeCsvBytes(new Uint8Array(buf));
      const preview = previewWorkItemsCsvImport(
        text,
        data.workItems,
        data.settings.activeProject || data.projects[0]?.name || 'E68'
      );
      if (preview.totalRows === 0) {
        showNotice('CSV 文件为空或缺少表头，请检查后重试', 'warning');
        return;
      }
      setCsvPreview({ filename: file.name, encoding, preview });
    } catch {
      showNotice('CSV 文件解析失败，请确认文件编码与格式', 'error');
    }
  };

  const handleConfirmCsvImport = () => {
    if (!csvPreview) return;
    applyCsvImport(csvPreview.preview);
    setCsvPreview(null);
    setSettingsModalOpen(false);
  };

  const handleBindDir = async () => {
    try {
      const name = await pickBackupDirectory();
      if (name) {
        updateSettings({ backupDirName: name });
        showNotice(`已绑定本地备份目录：${name}`);
      }
    } catch {
      showNotice('已取消目录绑定');
    }
  };

  const handleSyncDir = async () => {
    try {
      const filename = await syncBackupToBoundDirectory(data);
      updateSettings({ lastBackupAt: new Date().toISOString() });
      showNotice(`已直接写入本地目录：${filename}`);
    } catch (err) {
      showNotice(
        err instanceof Error ? err.message : '请先点击「绑定目录」选择本地备份文件夹',
        'warning'
      );
    }
  };

  const handleToggleNotification = async () => {
    if (!data.settings.browserNotificationsEnabled) {
      if (typeof Notification !== 'undefined' && Notification.permission !== 'granted') {
        const perm = await Notification.requestPermission().catch(() => 'denied');
        if (perm !== 'granted') {
          showNotice(
            '浏览器未授予桌面通知权限，强提醒仍会通过页面弹窗和声音提示。',
            'warning'
          );
          return;
        }
      }
      updateSettings({ browserNotificationsEnabled: true });
    } else {
      updateSettings({ browserNotificationsEnabled: false });
    }
  };

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const val = newCategory.trim();
    if (!val || workCategories.includes(val)) return;
    updateCustomConfig((prev) => ({
      ...prev,
      workCategories: [...workCategories, val],
    }));
    setNewCategory('');
  };

  const handleRemoveCategory = (cat: string) => {
    if (workCategories.length <= 1) return;
    updateCustomConfig((prev) => ({
      ...prev,
      workCategories: workCategories.filter((c) => c !== cat),
    }));
  };

  const handleAddPhase = (e: React.FormEvent) => {
    e.preventDefault();
    const val = newPhase.trim();
    if (!val || projectPhases.includes(val)) return;
    updateCustomConfig((prev) => ({
      ...prev,
      projectPhases: [...projectPhases, val],
    }));
    setNewPhase('');
  };

  const handleRemovePhase = (ph: string) => {
    if (projectPhases.length <= 1) return;
    updateCustomConfig((prev) => ({
      ...prev,
      projectPhases: projectPhases.filter((p) => p !== ph),
    }));
  };

  const handleExecuteReset = async () => {
    if (resetTypedText.trim() !== '重置' || resetting) return;
    setResetting(true);
    try {
      const res = await resetDemoDataWithBackup();
      if (res.ok) {
        setResetConfirmOpen(false);
        setResetTypedText('');
        setSettingsModalOpen(false);
      }
    } finally {
      setResetting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={() => setSettingsModalOpen(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="设置与离线数据管理"
        className="flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[var(--shadow-modal)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="border-b border-[var(--border-hairline)] px-5 pt-4 pb-3 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              设置与离线数据管理
            </h2>
            <button
              type="button"
              onClick={() => setSettingsModalOpen(false)}
              aria-label="关闭设置"
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div
            role="tablist"
            aria-label="设置分类"
            className="flex items-center gap-1 rounded-lg bg-[var(--bg-subtle)] p-1 overflow-x-auto"
          >
            {(
              [
                { id: 'offline', label: '离线与外观' },
                { id: 'vocab', label: '词表与阈值' },
                {
                  id: 'backup',
                  label: backupOverdue ? '备份与导入导出 · 建议备份' : '备份与导入导出',
                },
                { id: 'cleanup', label: '维护与重置' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                role="tab"
                type="button"
                aria-selected={settingsTab === t.id}
                onClick={() => setSettingsTab(t.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  settingsTab === t.id
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          {/* TAB 1: Offline HTML + Theme & Reminder Preferences */}
          {settingsTab === 'offline' && (
            <>
              {/* Standalone Offline HTML Download */}
              <section className="rounded-lg border border-[var(--accent)]/25 bg-[var(--bg-active)]/50 p-4 space-y-2.5">
            <div>
              <h3 className="text-[13px] font-semibold text-[var(--text-primary)]">
                下载本软件离线单文件（V26 HTML）
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                下载单个 HTML 文件到本地电脑，无需安装、无需联网，直接用 Chrome / Edge 双击即可 100% 离线长期使用，并支持无损导入 V12–V25 旧备份。
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={downloadingOffline}
                onClick={() => downloadOffline(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-solid)] px-3.5 py-2 font-medium text-[var(--on-accent)] hover:brightness-[0.92] disabled:opacity-60 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                {downloadingOffline ? '正在生成下载…' : '下载离线单文件（含当前数据）'}
              </button>
              <button
                type="button"
                disabled={downloadingOffline}
                onClick={() => downloadOffline(false)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] px-3.5 py-2 text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-60 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                下载纯净离线版
              </button>
            </div>
            <p className="text-xs leading-relaxed text-[var(--text-muted)]">
              提示：离线单文件通过 <span className="font-mono-num">file://</span> 打开时，浏览器本地存储绑定在当前文件路径上；移动或重命名 HTML 文件前请先导出 JSON 备份，以免看起来“数据消失”。
            </p>
          </section>

          {/* Theme & Reminder settings */}
          <section className="space-y-3 border-t border-[var(--border-hairline)] pt-4">
            <h3 className="text-[13px] font-semibold text-[var(--text-primary)]">
              外观与提醒偏好
            </h3>

            <div className="flex items-center justify-between py-1">
              <div>
                <div className="font-medium text-[var(--text-primary)]">界面主题</div>
                <div className="text-xs text-[var(--text-muted)]">
                  亮色深岩侧栏 + 分层冷灰卡片 / 深色深邃蓝灰护眼层次
                </div>
              </div>
              <button
                type="button"
                onClick={toggleTheme}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-control)] px-3 py-1.5 font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] whitespace-nowrap"
              >
                {data.settings.theme === 'dark' ? (
                  <>
                    <Sun className="h-3.5 w-3.5" />
                    切换亮色
                  </>
                ) : (
                  <>
                    <Moon className="h-3.5 w-3.5" />
                    切换深色
                  </>
                )}
              </button>
            </div>

            <div className="flex items-center justify-between py-1">
              <div>
                <div className="font-medium text-[var(--text-primary)]">
                  底部静默准则条
                </div>
                <div className="text-xs text-[var(--text-muted)]">
                  在桌面端底部显示收藏准则，仅点击切换（不自动轮播打扰）
                </div>
              </div>
              <input
                type="checkbox"
                checked={data.settings.showPrincipleBar !== false}
                onChange={(e) => updateSettings({ showPrincipleBar: e.target.checked })}
                aria-label="显示底部静默准则条"
                className="h-4 w-4 accent-[var(--accent)]"
              />
            </div>

            <div className="flex items-center justify-between py-1">
              <div>
                <div className="font-medium text-[var(--text-primary)]">
                  离线双音提示（Web Audio）
                </div>
                <div className="text-xs text-[var(--text-muted)]">
                  重要/强提醒到期时本地合成短促正弦双音，零外部音频文件
                </div>
              </div>
              <input
                type="checkbox"
                checked={data.settings.soundEnabled}
                onChange={(e) => updateSettings({ soundEnabled: e.target.checked })}
                aria-label="开启离线双音提示"
                className="h-4 w-4 accent-[var(--accent)]"
              />
            </div>

            <div className="flex items-center justify-between py-1">
              <div>
                <div className="font-medium text-[var(--text-primary)]">
                  浏览器系统通知（可选）
                </div>
                <div className="text-xs text-[var(--text-muted)]">
                  仅对强提醒生效，用于标签页退到后台时提示
                </div>
              </div>
              <input
                type="checkbox"
                checked={data.settings.browserNotificationsEnabled}
                onChange={handleToggleNotification}
                aria-label="开启浏览器系统通知"
                className="h-4 w-4 accent-[var(--accent)]"
              />
            </div>

            <div className="flex items-start gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-xs leading-relaxed text-[var(--text-secondary)]">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
              <span>
                <strong>纯前端离线提醒运行边界说明：</strong>
                本工具 100% 本地离线运行，需保持页面打开才能在运行期准时弹窗。页面关闭或电脑休眠期间无法后台推送；切回或重新打开页面时会自动补偿汇总离开期间的到期提醒。如需手机端离线强提醒，请切换到「备份与导入导出」导出 .ics 日历。
              </span>
            </div>
          </section>
            </>
          )}

          {/* TAB 2: Custom Vocabularies & Engineering Thresholds */}
          {settingsTab === 'vocab' && (
            <>
              <section className="space-y-3">
                <div>
                  <h3 className="text-[13px] font-semibold text-[var(--text-primary)]">
                    自定义工作词表（无硬编码分类与阶段）
                  </h3>
                  <p className="text-xs text-[var(--text-muted)]">
                    工作分类（{workCategories.length} 项）· 项目阶段（{projectPhases.length} 项），修改后实时生效于任务抽屉、知识库与项目看板。
                  </p>
                </div>

                <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5 space-y-4">
                <div className="space-y-2">
                  <div className="font-medium text-[var(--text-primary)]">工作分类标签</div>
                  <div className="flex flex-wrap gap-1.5">
                    {workCategories.map((cat) => (
                      <span
                        key={cat}
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] px-2 py-1 text-xs text-[var(--text-primary)]"
                      >
                        {cat}
                        {workCategories.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveCategory(cat)}
                            aria-label={`移除分类 ${cat}`}
                            className="text-[var(--text-muted)] hover:text-[var(--sem-red-text)]"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                  <form onSubmit={handleAddCategory} className="flex gap-1.5">
                    <input
                      type="text"
                      value={newCategory}
                      onChange={(e) => setNewCategory(e.target.value)}
                      placeholder="新增工作分类（如：热设计 / 产线支持）…"
                      className="workbench-input flex-1 !py-1"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1 rounded-md bg-[var(--accent-solid)] px-2.5 py-1 text-xs font-medium text-[var(--on-accent)]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      添加
                    </button>
                  </form>
                </div>

                <div className="space-y-2 border-t border-[var(--border-hairline)] pt-3">
                  <div className="font-medium text-[var(--text-primary)]">项目阶段词表</div>
                  <div className="flex flex-wrap gap-1.5">
                    {projectPhases.map((ph) => (
                      <span
                        key={ph}
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] px-2 py-1 text-xs text-[var(--text-primary)]"
                      >
                        {ph}
                        {projectPhases.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemovePhase(ph)}
                            aria-label={`移除阶段 ${ph}`}
                            className="text-[var(--text-muted)] hover:text-[var(--sem-red-text)]"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                  <form onSubmit={handleAddPhase} className="flex gap-1.5">
                    <input
                      type="text"
                      value={newPhase}
                      onChange={(e) => setNewPhase(e.target.value)}
                      placeholder="新增项目阶段（如：C样 / OTS）…"
                      className="workbench-input flex-1 !py-1"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1 rounded-md bg-[var(--accent-solid)] px-2.5 py-1 text-xs font-medium text-[var(--on-accent)]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      添加
                    </button>
                  </form>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      updateCustomConfig((prev) => ({
                        ...prev,
                        workCategories: undefined,
                        projectPhases: undefined,
                      }));
                      showNotice('已恢复默认工作分类与项目阶段词表');
                    }}
                    className="text-xs text-[var(--text-muted)] hover:text-[var(--accent)]"
                  >
                    恢复默认词表
                  </button>
                </div>
              </div>
          </section>

          {/* Thresholds */}
          <section className="space-y-3 border-t border-[var(--border-hairline)] pt-4">
            <h3 className="text-[13px] font-semibold text-[var(--text-primary)]">
              主动工程辅助阈值
            </h3>
            <div className="grid grid-cols-3 gap-3">
              <label className="block">
                <span className="block text-xs text-[var(--text-muted)] mb-1">
                  止损实验次数
                </span>
                <input
                  type="number"
                  min={2}
                  max={10}
                  value={data.settings.stopLossExperimentThreshold}
                  onChange={(e) =>
                    updateSettings({
                      stopLossExperimentThreshold: Math.max(
                        2,
                        Number(e.target.value) || 3
                      ),
                    })
                  }
                  className="workbench-input font-mono-num"
                />
              </label>
              <label className="block">
                <span className="block text-xs text-[var(--text-muted)] mb-1">
                  催办升级次数
                </span>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={data.settings.escalationFollowUpThreshold}
                  onChange={(e) =>
                    updateSettings({
                      escalationFollowUpThreshold: Math.max(
                        1,
                        Number(e.target.value) || 2
                      ),
                    })
                  }
                  className="workbench-input font-mono-num"
                />
              </label>
              <label className="block">
                <span className="block text-xs text-[var(--text-muted)] mb-1">
                  里程碑预警天数
                </span>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={data.settings.milestoneWarnDays}
                  onChange={(e) =>
                    updateSettings({
                      milestoneWarnDays: Math.max(1, Number(e.target.value) || 7),
                    })
                  }
                  className="workbench-input font-mono-num"
                />
              </label>
            </div>
          </section>
            </>
          )}

          {/* TAB 3: Data Backup, ICS Calendar & CSV Interop */}
          {settingsTab === 'backup' && (
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[13px] font-semibold text-[var(--text-primary)]">
                全量备份、日历快照与表格互通
              </h3>
              <span
                className={`text-xs font-mono-num ${
                  backupOverdue
                    ? 'text-[var(--sem-amber-text)] font-medium'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                {data.settings.lastBackupAt
                  ? `上次备份：${data.settings.lastBackupAt.slice(0, 16).replace('T', ' ')}`
                  : '尚未备份（建议定期导出）'}
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleExportJson}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-solid)] px-3.5 py-2 font-medium text-[var(--on-accent)] hover:brightness-[0.92] whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                导出全量 JSON（含附件）
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) importJsonFile(file);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-control)] px-3.5 py-2 text-[var(--text-primary)] hover:bg-[var(--bg-hover)] whitespace-nowrap"
              >
                <Upload className="h-3.5 w-3.5" />
                导入 V12–V26 JSON 备份
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleExportIcs}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-control)] px-3 py-1.5 text-[var(--text-primary)] hover:bg-[var(--bg-hover)] whitespace-nowrap"
              >
                <Calendar className="h-3.5 w-3.5 text-[var(--accent)]" />
                导出 .ics 手机日历提醒
              </button>

              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-control)] px-3 py-1.5 text-[var(--text-primary)] hover:bg-[var(--bg-hover)] whitespace-nowrap"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-[var(--sem-green)]" />
                导出任务 CSV
              </button>

              <input
                ref={csvInputRef}
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleCsvFileSelected(file);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => csvInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-control)] px-3 py-1.5 text-[var(--text-primary)] hover:bg-[var(--bg-hover)] whitespace-nowrap"
              >
                <Upload className="h-3.5 w-3.5" />
                导入问题/任务 CSV
              </button>
            </div>

            <p className="text-xs text-[var(--text-muted)]">
              .ics 为一次性离线日程快照（含稳定 UID 与 VALARM 闹钟），后续在工作台修改不会自动同步到手机日历；CSV 导入支持国内 Excel GBK 与 UTF-8 自动识别，按 ID 列匹配更新。
            </p>

            {csvPreview && (
              <div className="rounded-lg border border-[var(--accent)]/35 bg-[var(--bg-canvas)] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-semibold text-[var(--text-primary)] truncate">
                    CSV 导入预览：{csvPreview.filename}
                  </div>
                  <span className="font-mono-num text-[var(--text-muted)] uppercase shrink-0">
                    {csvPreview.encoding}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] py-1.5">
                    <div className="font-mono-num text-sm font-semibold text-[var(--accent)]">
                      {csvPreview.preview.insertCount}
                    </div>
                    <div className="text-xs text-[var(--text-muted)]">将新增</div>
                  </div>
                  <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] py-1.5">
                    <div className="font-mono-num text-sm font-semibold text-[var(--sem-green-text)]">
                      {csvPreview.preview.updateCount}
                    </div>
                    <div className="text-xs text-[var(--text-muted)]">按 ID 更新</div>
                  </div>
                  <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] py-1.5">
                    <div className="font-mono-num text-sm font-semibold text-[var(--sem-amber-text)]">
                      {csvPreview.preview.downgradedCount}
                    </div>
                    <div className="text-xs text-[var(--text-muted)]">缺证据降级</div>
                  </div>
                </div>
                {csvPreview.preview.downgradedCount > 0 && (
                  <p className="text-xs text-[var(--sem-amber-text)]">
                    有 {csvPreview.preview.downgradedCount} 条已关闭的问题缺少「验证证据」，按工程纪律将自动保持为「进行中」。
                  </p>
                )}
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setCsvPreview(null)}
                    className="rounded-md border border-[var(--border-control)] px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmCsvImport}
                    className="rounded-md bg-[var(--accent-solid)] px-3 py-1.5 text-xs font-medium text-[var(--on-accent)] hover:brightness-[0.92]"
                  >
                    确认导入 {csvPreview.preview.rows.length} 条
                  </button>
                </div>
              </div>
            )}

            {canUseDirBackup && (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3">
                <div className="min-w-0">
                  <div className="font-medium text-[var(--text-primary)]">
                    本地备份目录直写（Chrome / Edge）
                  </div>
                  <div className="text-xs text-[var(--text-muted)] truncate">
                    {data.settings.backupDirName
                      ? `上次目录：${data.settings.backupDirName}`
                      : '绑定后可一键同步写入本地文件夹'}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleBindDir}
                    className="rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs hover:bg-[var(--bg-hover)] whitespace-nowrap"
                  >
                    绑定目录
                  </button>
                  <button
                    type="button"
                    onClick={handleSyncDir}
                    className="inline-flex items-center gap-1 rounded-md bg-[var(--bg-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] whitespace-nowrap"
                  >
                    <FolderSync className="h-3.5 w-3.5" />
                    一键同步
                  </button>
                </div>
              </div>
            )}
          </section>
          )}

          {/* TAB 4: Cleanup & Reset */}
          {settingsTab === 'cleanup' && (
            <>
              {/* Safe Sample Data Cleanup */}
              <section className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--sem-teal)]/35 bg-[var(--sem-teal-soft)]/50 p-4">
            <div className="space-y-0.5 max-w-sm">
              <div className="text-[13px] font-semibold text-[var(--text-primary)]">
                一键清除内置示例数据（保留个人录入）
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                {sampleCount > 0
                  ? `当前检测到 ${sampleCount} 条内置演示记录；清除后仅保留你新建的项目与真实数据，6 秒内可撤销。`
                  : '当前已无内置示例数据，工作台均为你的个人真实记录。'}
              </p>
            </div>
            <button
              type="button"
              disabled={sampleCount === 0}
              onClick={() => clearSampleData()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--sem-teal)]/45 bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--sem-teal-text)] hover:bg-[var(--sem-teal-soft)] disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
            >
              <Eraser className="h-3.5 w-3.5" />
              清除示例数据 ({sampleCount})
            </button>
          </section>

          {/* Danger Zone: Isolated Reset with Typed Confirmation + Verified Auto-Backup */}
          <section className="space-y-3 rounded-lg border border-[var(--sem-red)]/35 bg-[var(--sem-red-soft)]/50 p-4">
            <div className="flex items-center gap-2 text-[var(--sem-red-text)]">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <h3 className="text-[13px] font-semibold">危险操作区</h3>
            </div>
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              重置会清空当前所有工作项、知识库以及 IndexedDB 中的本地附件文件，并恢复为演示示例数据。执行前系统将<strong>先自动下载一份包含全部结构化数据与附件的完整 JSON 备份</strong>（若备份下载失败则自动中止重置）。
            </p>

            {!resetConfirmOpen ? (
              <button
                type="button"
                onClick={() => {
                  setResetTypedText('');
                  setResetConfirmOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--sem-red)]/40 bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--sem-red-text)] hover:bg-[var(--sem-red-soft)] whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                重置为演示示例数据…
              </button>
            ) : (
              <div className="space-y-2.5 rounded-lg border border-[var(--sem-red)]/30 bg-[var(--bg-surface)] p-3">
                <label className="block">
                  <span className="block text-xs font-medium text-[var(--text-primary)] mb-1">
                    请输入「<strong className="text-[var(--sem-red-text)]">重置</strong>」两字以确认（将先自动下载完整 JSON 含附件备份）：
                  </span>
                  <input
                    type="text"
                    value={resetTypedText}
                    onChange={(e) => setResetTypedText(e.target.value)}
                    placeholder="输入：重置"
                    aria-label="输入重置确认"
                    className="workbench-input"
                  />
                </label>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setResetConfirmOpen(false);
                      setResetTypedText('');
                    }}
                    className="rounded-md border border-[var(--border-control)] px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    disabled={resetTypedText.trim() !== '重置' || resetting}
                    onClick={handleExecuteReset}
                    className="rounded-md bg-[var(--sem-red-solid)] px-3 py-1.5 text-xs font-medium text-[var(--on-accent)] hover:brightness-[0.92] disabled:opacity-40 whitespace-nowrap"
                  >
                    {resetting ? '正在备份并重置…' : '自动备份并确认重置'}
                  </button>
                </div>
              </div>
            )}
          </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
