import React, { useState } from 'react';
import { FileText } from 'lucide-react';
import { addDays, formatDateISO } from '../../data/demoSeed';
import { useWorkspace } from '../../store/useWorkspaceStore';
import { AutoResizeTextarea } from '../common/AutoResizeTextarea';
import { Dialog } from '../common/Dialog';

export function MeetingModeModal() {
  const {
    data,
    meetingModalOpen,
    setMeetingModalOpen,
    createWorkItem,
    upsertDecision,
    upsertNote,
    showNotice,
  } = useWorkspace();

  const [project, setProject] = useState(
    data.settings.activeProject || data.projects[0]?.name || 'E68'
  );
  const [title, setTitle] = useState('');
  const [confirmedText, setConfirmedText] = useState('');
  const [myActionsText, setMyActionsText] = useState('');
  const [waitingText, setWaitingText] = useState('');
  const [openQuestionsText, setOpenQuestionsText] = useState('');

  const [genEdr, setGenEdr] = useState(true);
  const [genMyTasks, setGenMyTasks] = useState(true);
  const [genWaiting, setGenWaiting] = useState(true);

  if (!meetingModalOpen) return null;

  const parseLines = (raw: string) =>
    raw
      .split('\n')
      .map((l) => l.replace(/^[-*•\d.\s]+/, '').trim())
      .filter(Boolean);

  const handleGenerate = (e: React.FormEvent) => {
    e.preventDefault();
    const meetingTitle =
      title.trim() || `${project} 会议纪要 ${formatDateISO(new Date())}`;
    const confirmedLines = parseLines(confirmedText);
    const myLines = parseLines(myActionsText);
    const waitLines = parseLines(waitingText);
    const openLines = parseLines(openQuestionsText);

    const dueIn3 = addDays(new Date(), 3);
    let createdCount = 0;

    if (genMyTasks) {
      for (const line of myLines) {
        createWorkItem({
          kind: 'task',
          title: line,
          project,
          dueDate: dueIn3,
          commitment: {
            owner: 'mine',
            counterparty: '会议同步方',
            promisedDate: dueIn3,
            summary: `源自会议：${meetingTitle}`,
          },
          resume: {
            stoppedAt: `源自会议「${meetingTitle}」`,
            ruledOut: '',
            firstStepBack: line,
          },
        });
        createdCount++;
      }
    }

    if (genWaiting) {
      for (const line of waitLines) {
        const [personPart, taskPart] = line.includes('：')
          ? line.split('：')
          : line.includes(':')
          ? line.split(':')
          : ['', line];
        const waitingPerson = taskPart ? personPart.trim() : '协作成员';
        const cleanTitle = (taskPart || personPart).trim();
        createWorkItem({
          kind: 'task',
          title: cleanTitle,
          project,
          status: '等待外部',
          waitingOn: waitingPerson,
          followUpDate: dueIn3,
          commitment: {
            owner: 'theirs',
            counterparty: waitingPerson,
            promisedDate: dueIn3,
            summary: `源自会议：${meetingTitle}`,
          },
          resume: {
            stoppedAt: `源自会议「${meetingTitle}」`,
            ruledOut: '',
            firstStepBack: `跟进 ${waitingPerson} 反馈：${cleanTitle}`,
          },
        });
        createdCount++;
      }
    }

    if (genEdr && confirmedLines.length > 0) {
      upsertDecision({
        title: `${meetingTitle} — 关键确认结论`,
        project,
        domain: '需求/评审',
        finalDecision: confirmedLines.join('；'),
        alternativesRejected: '（会议决议草稿，可补充舍弃方案）',
        rationaleAndApprovers: `源自会议「${meetingTitle}」`,
        attachments: [],
      });
      createdCount++;
    }

    // Always archive full meeting minutes as a note under '会议结论'
    const noteBody = [
      confirmedLines.length ? `【今天确认了什么】\n${confirmedLines.map((l) => `- ${l}`).join('\n')}` : '',
      myLines.length ? `【我需要做什么】\n${myLines.map((l) => `- ${l}`).join('\n')}` : '',
      waitLines.length ? `【谁需要给我反馈】\n${waitLines.map((l) => `- ${l}`).join('\n')}` : '',
      openLines.length ? `【还有什么没有结论】\n${openLines.map((l) => `- ${l}`).join('\n')}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    if (noteBody) {
      upsertNote({
        title: meetingTitle,
        project,
        category: '会议结论',
        content: noteBody,
      });
    }

    setTitle('');
    setConfirmedText('');
    setMyActionsText('');
    setWaitingText('');
    setOpenQuestionsText('');
    setMeetingModalOpen(false);
    showNotice(`会议纪要已归档，并批量生成 ${createdCount} 条事项/决策`);
  };

  return (
    <Dialog
      open={meetingModalOpen}
      onClose={() => setMeetingModalOpen(false)}
      title="会议速记与批量拆解"
      size="lg"
      dismissOnScrim={false}
      headerIcon={<FileText className="h-4 w-4 text-[var(--accent)]" />}
      closeLabel="关闭会议模式"
    >
      <form onSubmit={handleGenerate} className="flex flex-1 min-h-0 flex-col">
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="block">
              <span className="block text-xs text-[var(--text-muted)] mb-1">项目</span>
              <select
                value={project}
                onChange={(e) => setProject(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-control)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
              >
                {data.projects.map((p) => (
                  <option key={p.id} value={p.name}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block sm:col-span-2">
              <span className="block text-xs text-[var(--text-muted)] mb-1">会议主题</span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="例如：E68 B样 Pre-EMC 对齐会"
                className="w-full rounded-lg border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="block">
              <span className="block text-xs font-medium text-[var(--text-primary)] mb-1">
                1. 今天确认了什么（每行一条）
              </span>
              <AutoResizeTextarea
                rows={4}
                value={confirmedText}
                onChange={(e) => setConfirmedText(e.target.value)}
                placeholder="确认下桥驱动电阻暂定 68R…"
                className="w-full rounded-lg border border-[var(--border-control)] bg-[var(--bg-canvas)] p-2.5 text-xs leading-relaxed focus:border-[var(--accent)] focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-[var(--text-primary)] mb-1">
                2. 我需要做什么（每行一条 → 我的承诺任务）
              </span>
              <AutoResizeTextarea
                rows={4}
                value={myActionsText}
                onChange={(e) => setMyActionsText(e.target.value)}
                placeholder="周四前补齐 85℃ 温升测试波形…"
                className="w-full rounded-lg border border-[var(--border-control)] bg-[var(--bg-canvas)] p-2.5 text-xs leading-relaxed focus:border-[var(--accent)] focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-[var(--text-primary)] mb-1">
                3. 谁需要给我反馈（可写「角色或姓名：xxx」→ 等待事项）
              </span>
              <AutoResizeTextarea
                rows={4}
                value={waitingText}
                onChange={(e) => setWaitingText(e.target.value)}
                placeholder="EMC 实验室：确认下周三 BCI 槽位&#10;采购：反馈二供样品到货日"
                className="w-full rounded-lg border border-[var(--border-control)] bg-[var(--bg-canvas)] p-2.5 text-xs leading-relaxed focus:border-[var(--accent)] focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-[var(--text-primary)] mb-1">
                4. 还有什么没有结论（归档留痕）
              </span>
              <AutoResizeTextarea
                rows={4}
                value={openQuestionsText}
                onChange={(e) => setOpenQuestionsText(e.target.value)}
                placeholder="客户对静态电流 85℃ 限值是否接受放宽至 250uA 待定…"
                className="w-full rounded-lg border border-[var(--border-control)] bg-[var(--bg-canvas)] p-2.5 text-xs leading-relaxed focus:border-[var(--accent)] focus:outline-none"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-[var(--text-secondary)]">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={genMyTasks}
                onChange={(e) => setGenMyTasks(e.target.checked)}
                className="rounded accent-[var(--accent)]"
              />
              <span>拆分「我需要做什么」为任务</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={genWaiting}
                onChange={(e) => setGenWaiting(e.target.checked)}
                className="rounded accent-[var(--accent)]"
              />
              <span>拆分「谁需要给我反馈」为等待项</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={genEdr}
                onChange={(e) => setGenEdr(e.target.checked)}
                className="rounded accent-[var(--accent)]"
              />
              <span>将「今天确认了什么」生成 EDR 草稿</span>
            </label>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-[var(--border-hairline)] px-5 py-3.5">
          <span className="text-xs text-[var(--text-muted)]">
            完整纪要将自动存入「知识 → 快速笔记（会议结论）」
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMeetingModalOpen(false)}
              className="rounded-lg px-3.5 py-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
            >
              取消
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[var(--accent-solid)] px-4 py-2 text-xs font-medium text-[var(--on-accent)] hover:brightness-[0.92]"
            >
              批量生成并归档
            </button>
          </div>
        </div>
      </form>
    </Dialog>
  );
}
