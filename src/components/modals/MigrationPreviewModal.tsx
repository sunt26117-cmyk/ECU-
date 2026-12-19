import React from 'react';
import { Database, ShieldCheck, X } from 'lucide-react';
import { useWorkspace } from '../../store/useWorkspaceStore';

export function MigrationPreviewModal() {
  const { migrationPreview, dismissMigrationPreview, confirmMigration } =
    useWorkspace();

  if (!migrationPreview) return null;

  const { detectedVersion, sourceType, counts, fieldMappings } = migrationPreview;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="旧版数据无损迁移预览"
        className="w-full max-w-xl rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-modal)] space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Database className="h-5 w-5 text-[var(--accent)] shrink-0" />
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                检测到旧版 ECU 工作台数据（{detectedVersion}）
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                来源：{sourceType === 'localStorage' ? '浏览器本地存储' : '导入的旧版 JSON 备份'} · 确认前将自动下载原始快照防丢
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={dismissMigrationPreview}
            aria-label="暂不迁移"
            className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-center">
          {[
            { label: '任务', value: counts.tasks },
            { label: '问题', value: counts.issues },
            { label: '随手办', value: counts.quickMemos },
            { label: '复盘经验', value: counts.experiences },
            { label: '流程指南', value: counts.workflows },
            { label: 'V模型项目', value: counts.vmodelProjects },
            { label: '关键笔记', value: counts.notes },
            { label: 'ECR日志', value: counts.ecrHistory },
            { label: '聚焦记录', value: counts.focusDates },
            { label: '本地附件', value: counts.attachments },
          ].map((stat) => (
            <div key={stat.label} className="py-1">
              <div className="text-base font-semibold font-mono-num text-[var(--text-primary)]">
                {stat.value}
              </div>
              <div className="text-xs text-[var(--text-muted)]">{stat.label}</div>
            </div>
          ))}
        </div>

        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-[var(--text-primary)]">
            无损字段映射摘要
          </div>
          <ul className="space-y-1 text-xs text-[var(--text-secondary)] leading-relaxed">
            {fieldMappings.map((m) => (
              <li key={m}>· {m}</li>
            ))}
          </ul>
        </div>

        <div className="flex items-start gap-2 rounded-lg bg-[var(--sem-green-soft)] px-3 py-2.5 text-xs text-[var(--text-primary)]">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--sem-green)]" />
          <span>
            点击「备份原快照并无损迁移」后，系统会先自动下载未修改的原始 JSON 备份，再执行迁移与条数校验；若出现异常将自动回滚。
          </span>
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={dismissMigrationPreview}
            className="rounded-lg px-3.5 py-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
          >
            暂不迁移
          </button>
          <button
            type="button"
            onClick={confirmMigration}
            className="rounded-lg bg-[var(--accent-solid)] px-4 py-2 text-xs font-medium text-[var(--on-accent)] hover:brightness-[0.92]"
          >
            备份原快照并无损迁移
          </button>
        </div>
      </div>
    </div>
  );
}
