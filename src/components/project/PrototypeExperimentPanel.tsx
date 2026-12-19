import React, { useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useWorkspace } from '../../store/useWorkspaceStore';
import type { ProjectProfile } from '../../types/schema';

interface PrototypeExperimentPanelProps {
  project: ProjectProfile;
}

const PROTO_STATUSES = ['在手调试', '实验室测试', '已借出', '返修中', '已报废'] as const;

export function PrototypeExperimentPanel({ project }: PrototypeExperimentPanelProps) {
  const {
    data,
    addPrototype,
    updatePrototype,
    deletePrototype,
    selectItem,
    showNotice,
  } = useWorkspace();

  const [protoVersion, setProtoVersion] = useState('B1');
  const [protoSerial, setProtoSerial] = useState('');
  const [protoMod, setProtoMod] = useState('');
  const [protoLoc, setProtoLoc] = useState('工位示波器台');

  const projectProtos = useMemo(
    () => data.prototypes.filter((p) => p.project === project.name),
    [data.prototypes, project.name]
  );

  const projectExperiments = useMemo(
    () =>
      data.workItems
        .filter((w) => w.project === project.name && (w.experiments?.length ?? 0) > 0)
        .flatMap((w) =>
          (w.experiments ?? []).map((ex) => ({
            ...ex,
            issueId: w.id,
            issueTitle: w.title,
          }))
        ),
    [data.workItems, project.name]
  );

  const handleAddProto = (e: React.FormEvent) => {
    e.preventDefault();
    if (!protoSerial.trim()) return;
    addPrototype({
      project: project.name,
      version: protoVersion.trim() || 'A1',
      serialNo: protoSerial.trim(),
      status: '在手调试',
      modifications: protoMod.trim() || '原始出厂状态',
      location: protoLoc.trim() || '工位',
    });
    setProtoSerial('');
    setProtoMod('');
    showNotice('已登记样机台账');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* Prototype Ledger */}
      <section className="workbench-card p-4 sm:p-5 space-y-3.5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            样机台账与飞线改件履历（{projectProtos.length}）
          </h3>
        </div>

        <form onSubmit={handleAddProto} className="grid grid-cols-2 gap-2 text-xs">
          <input
            type="text"
            value={protoVersion}
            onChange={(e) => setProtoVersion(e.target.value)}
            placeholder="版本（如 B1）"
            className="workbench-input"
          />
          <input
            type="text"
            value={protoSerial}
            onChange={(e) => setProtoSerial(e.target.value)}
            placeholder="编号（如 E68-B1-#04）"
            className="workbench-input"
            required
          />
          <input
            type="text"
            value={protoMod}
            onChange={(e) => setProtoMod(e.target.value)}
            placeholder="改件 / 飞线记录…"
            className="workbench-input"
          />
          <div className="flex gap-1.5">
            <input
              type="text"
              value={protoLoc}
              onChange={(e) => setProtoLoc(e.target.value)}
              placeholder="位置 / 借用人"
              className="workbench-input flex-1"
            />
            <button
              type="submit"
              className="rounded-lg bg-[var(--accent-solid)] px-3 py-1.5 font-medium text-[var(--on-accent)] hover:brightness-[0.92] whitespace-nowrap"
            >
              登记
            </button>
          </div>
        </form>

        <div className="divide-y divide-[var(--border-hairline)] text-xs">
          {projectProtos.length === 0 ? (
            <p className="py-5 text-center text-[var(--text-muted)]">
              暂无样机台账，可在上方快速登记硬件编号与改件状态。
            </p>
          ) : (
            projectProtos.map((pr) => (
              <div
                key={pr.id}
                className="flex items-start justify-between gap-2 py-2.5"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5 font-medium text-[var(--text-primary)] font-mono-num">
                    <span>{pr.serialNo}</span>
                    <span className="font-sans font-normal text-[var(--text-muted)]">
                      · {pr.version} · {pr.location}
                    </span>
                  </div>
                  <div className="text-[var(--text-secondary)]">
                    改件：{pr.modifications}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <select
                    aria-label={`更新样机 ${pr.serialNo} 状态`}
                    value={pr.status}
                    onChange={(e) =>
                      updatePrototype(pr.id, { status: e.target.value })
                    }
                    className="workbench-select workbench-select-auto !py-1"
                  >
                    {!PROTO_STATUSES.includes(pr.status as (typeof PROTO_STATUSES)[number]) && (
                      <option value={pr.status}>{pr.status}</option>
                    )}
                    {PROTO_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => deletePrototype(pr.id)}
                    aria-label={`删除样机 ${pr.serialNo}`}
                    className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--sem-red-soft)] hover:text-[var(--sem-red-text)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Experiment Trials Summary */}
      <section className="workbench-card p-4 sm:p-5 space-y-3.5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            关联实验验证台账（{projectExperiments.length}）
          </h3>
          <span className="text-xs text-[var(--text-muted)]">
            源自各问题单的实验轮次记录
          </span>
        </div>

        {projectExperiments.length === 0 ? (
          <p className="py-5 text-center text-xs text-[var(--text-muted)]">
            该项目尚未在问题单中记录实验轮次；打开任意问题单抽屉的「排查」标签即可添加。
          </p>
        ) : (
          <div className="divide-y divide-[var(--border-hairline)] text-xs">
            {projectExperiments.map((ex) => (
              <button
                key={ex.id}
                type="button"
                onClick={() => selectItem(ex.issueId)}
                className="w-full py-2.5 text-left hover:bg-[var(--bg-hover)] rounded-lg px-2 -mx-2 transition-colors space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-num font-semibold text-[var(--accent)]">
                    {ex.planCode} · {ex.protoVersion}
                  </span>
                  <span className="truncate text-[var(--text-muted)]">
                    {ex.issueId} {ex.issueTitle}
                  </span>
                </div>
                <div className="text-[var(--text-primary)]">
                  改动：{ex.variableChanged}
                </div>
                <div className="text-[var(--text-secondary)]">
                  结论：{ex.conclusion || ex.result}
                </div>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
