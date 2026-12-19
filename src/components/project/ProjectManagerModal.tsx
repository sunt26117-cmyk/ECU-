import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, Trash2, X } from 'lucide-react';
import {
  countProjectLinkedEntities,
  getProjectColorKey,
  PROJECT_COLOR_PALETTE,
  resolveProjectPhases,
  type DeleteProjectStrategy,
} from '../../engines/workspaceConfigEngine';
import { useWorkspace } from '../../store/useWorkspaceStore';
import type { ProjectColorKey, ProjectProfile } from '../../types/schema';

interface ProjectManagerModalProps {
  open: boolean;
  project: ProjectProfile;
  onClose: () => void;
}

export function ProjectManagerModal({
  open,
  project,
  onClose,
}: ProjectManagerModalProps) {
  const { data, renameAndUpdateProject, deleteProject, showNotice } = useWorkspace();

  const phases = useMemo(
    () => resolveProjectPhases(data.customConfig),
    [data.customConfig]
  );

  const [name, setName] = useState(project.name);
  const [phase, setPhase] = useState<string>(project.phase);
  const [goal, setGoal] = useState(project.goal);
  const [color, setColor] = useState<ProjectColorKey>(() =>
    getProjectColorKey(project.name, data.projects)
  );
  const [formError, setFormError] = useState<string | null>(null);

  // Safe Delete state
  const [deletePanelOpen, setDeletePanelOpen] = useState(false);
  const [deleteMode, setDeleteMode] = useState<'migrate' | 'deleteAll'>('migrate');
  const otherProjects = useMemo(
    () => data.projects.filter((p) => p.name !== project.name),
    [data.projects, project.name]
  );
  const [targetProject, setTargetProject] = useState<string>(
    otherProjects[0]?.name ?? ''
  );
  const [confirmDeleteArmed, setConfirmDeleteArmed] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(project.name);
    setPhase(project.phase);
    setGoal(project.goal);
    setColor(getProjectColorKey(project.name, data.projects));
    setFormError(null);
    setDeletePanelOpen(false);
    setConfirmDeleteArmed(false);
    setDeleteMode('migrate');
    const firstOther = data.projects.find((p) => p.name !== project.name);
    setTargetProject(firstOther?.name ?? '');
  }, [open, project, data.projects]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const counts = useMemo(
    () => countProjectLinkedEntities(data, project.name),
    [data, project.name]
  );

  if (!open) return null;

  const canDelete = data.projects.length > 1;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const res = renameAndUpdateProject(project.name, {
      name: name.trim(),
      phase,
      goal: goal.trim(),
      color,
    });
    if (!res.ok) {
      setFormError(res.error ?? '保存失败');
      return;
    }
    showNotice(
      name.trim() !== project.name
        ? `已将项目「${project.name}」级联重命名为「${name.trim()}」`
        : `已更新项目「${project.name}」配置`
    );
    onClose();
  };

  const handleExecuteDelete = () => {
    if (!canDelete) return;
    if (!confirmDeleteArmed) {
      setConfirmDeleteArmed(true);
      return;
    }
    const strategy: DeleteProjectStrategy =
      deleteMode === 'migrate'
        ? { mode: 'migrate', targetProject }
        : { mode: 'deleteAll' };
    const res = deleteProject(project.name, strategy);
    if (!res.ok) {
      setFormError(res.error ?? '删除失败');
      setConfirmDeleteArmed(false);
      return;
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`管理项目 ${project.name}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[540px] max-h-[88vh] overflow-y-auto rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-xl">
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              项目管理 · {project.name}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              修改名称会自动级联更新所有任务、问题、决策、样机与 V 模型记录
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭项目管理窗口"
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-4">
          {formError && (
            <div className="rounded-lg border border-[var(--sem-red)]/30 bg-[var(--sem-red-soft)] px-3 py-2 text-xs text-[var(--sem-red-text)]">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="block space-y-1">
              <span className="font-medium text-[var(--text-secondary)]">项目代号 / 名称</span>
              <input
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setFormError(null);
                }}
                className="workbench-input"
                required
              />
            </label>

            <label className="block space-y-1">
              <span className="font-medium text-[var(--text-secondary)]">当前所处阶段</span>
              <select
                value={phase}
                onChange={(e) => setPhase(e.target.value)}
                className="workbench-select"
              >
                {!phases.includes(phase) && <option value={phase}>{phase}</option>}
                {phases.map((ph) => (
                  <option key={ph} value={ph}>
                    {ph}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="space-y-1.5 text-xs">
            <span className="block font-medium text-[var(--text-secondary)]">项目标识色</span>
            <div className="flex flex-wrap items-center gap-2">
              {PROJECT_COLOR_PALETTE.map((c) => {
                const selected = color === c.key;
                return (
                  <button
                    key={c.key}
                    type="button"
                    onClick={() => setColor(c.key)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs transition-colors ${
                      selected
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)] font-medium'
                        : 'border-[var(--border-control)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: c.cssVar }}
                    />
                    <span>{c.label}</span>
                    {selected && <Check className="h-3 w-3 text-[var(--accent)]" />}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="block space-y-1 text-xs">
            <span className="font-medium text-[var(--text-secondary)]">当前阶段核心目标</span>
            <textarea
              rows={2}
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              placeholder="例如：完成 B 样原理图冻结与 Pre-EMC 摸底整改"
              className="workbench-textarea"
            />
          </label>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[var(--border-control)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
            >
              取消
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[var(--accent-solid)] px-4 py-1.5 text-xs font-medium text-[var(--on-accent)] hover:brightness-[0.92]"
            >
              保存修改
            </button>
          </div>
        </form>

        {/* Safe Delete Zone */}
        <div className="border-t border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70 px-5 py-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-[var(--text-primary)]">
                删除该项目
              </div>
              <p className="text-xs text-[var(--text-muted)]">
                当前关联：{counts.workItems} 条工作项 · {counts.decisions} 条决策 ·{' '}
                {counts.experiences} 条复盘 · {counts.notes} 条笔记 · {counts.prototypes}{' '}
                台样机 · {counts.ecrHistory} 条 ECR
              </p>
            </div>
            {!deletePanelOpen && (
              <button
                type="button"
                disabled={!canDelete}
                onClick={() => setDeletePanelOpen(true)}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--sem-red)]/40 bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--sem-red-text)] hover:bg-[var(--sem-red-soft)] disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
                title={canDelete ? '配置删除或迁移策略' : '至少保留 1 个项目'}
              >
                <Trash2 className="h-3.5 w-3.5" />
                删除项目
              </button>
            )}
          </div>

          {!canDelete && (
            <p className="text-xs text-[var(--text-muted)]">
              工作台至少需要保留 1 个活跃项目；若需替换当前项目，可先新建项目或直接重命名。
            </p>
          )}

          {deletePanelOpen && canDelete && (
            <div className="rounded-xl border border-[var(--sem-red)]/35 bg-[var(--bg-surface)] p-4 space-y-3 text-xs">
              <div className="flex items-start gap-2 text-[var(--sem-red-text)]">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  请选择该项目名下 <strong>{counts.total}</strong> 条关联记录的处理方式（删除后 6 秒内可通过底部提示一键撤销）：
                </span>
              </div>

              <div className="space-y-2">
                <label className="flex items-start gap-2 rounded-lg border border-[var(--border-hairline)] p-2.5 cursor-pointer hover:bg-[var(--bg-hover)]">
                  <input
                    type="radio"
                    name="delete-strategy"
                    checked={deleteMode === 'migrate'}
                    onChange={() => {
                      setDeleteMode('migrate');
                      setConfirmDeleteArmed(false);
                    }}
                    className="mt-0.5 accent-[var(--accent)]"
                  />
                  <div className="flex-1 space-y-1.5">
                    <div className="font-medium text-[var(--text-primary)]">
                      将所有关联记录迁移到其他项目后再删除（推荐）
                    </div>
                    {deleteMode === 'migrate' && (
                      <div className="flex items-center gap-2">
                        <span className="text-[var(--text-muted)]">迁往项目：</span>
                        <select
                          aria-label="选择目标迁移项目"
                          value={targetProject}
                          onChange={(e) => setTargetProject(e.target.value)}
                          className="workbench-select workbench-select-auto"
                        >
                          {otherProjects.map((op) => (
                            <option key={op.id} value={op.name}>
                              {op.name}（{op.phase}）
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                </label>

                <label className="flex items-start gap-2 rounded-lg border border-[var(--border-hairline)] p-2.5 cursor-pointer hover:bg-[var(--bg-hover)]">
                  <input
                    type="radio"
                    name="delete-strategy"
                    checked={deleteMode === 'deleteAll'}
                    onChange={() => {
                      setDeleteMode('deleteAll');
                      setConfirmDeleteArmed(false);
                    }}
                    className="mt-0.5 accent-[var(--sem-red)]"
                  />
                  <div className="flex-1">
                    <div className="font-medium text-[var(--sem-red-text)]">
                      连同该项目名下的所有任务、决策、复盘、样机与 V 模型一并删除
                    </div>
                    <p className="mt-0.5 text-[var(--text-muted)]">
                      同时自动清理今日计划与跨项阻塞中的悬空引用。
                    </p>
                  </div>
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setDeletePanelOpen(false);
                    setConfirmDeleteArmed(false);
                  }}
                  className="rounded-lg border border-[var(--border-control)] px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                >
                  取消
                </button>
                <button
                  type="button"
                  onClick={handleExecuteDelete}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-medium text-[var(--on-accent)] transition-colors ${
                    confirmDeleteArmed
                      ? 'bg-[var(--sem-red)] hover:brightness-95'
                      : 'bg-[var(--sem-red-text)] hover:brightness-95'
                  }`}
                >
                  {confirmDeleteArmed
                    ? `确认删除「${project.name}」`
                    : deleteMode === 'migrate'
                    ? `迁移至 ${targetProject} 并删除`
                    : '确认彻底删除项目'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
