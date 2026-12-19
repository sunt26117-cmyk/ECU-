import type {
  EcrStageCode,
  PriorityLevel,
  ProjectPhase,
  RiskLevel,
  WorkItem,
  WorkItemKind,
  WorkItemStatus,
} from '../types/schema';
import { canTransitionWorkItemStatus } from './recurrenceEngine';

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

/**
 * Neutralizes Excel CSV formula injection (DDE / spreadsheet formulas).
 */
export function neutralizeCsvFormula(raw: string): string {
  if (!raw) return '';
  return FORMULA_PREFIX_RE.test(raw) ? `'${raw}` : raw;
}

function escapeCsvCell(raw: string): string {
  const safe = neutralizeCsvFormula(raw);
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export const CSV_HEADERS = [
  'ID',
  '类型',
  '项目',
  '标题',
  '分类',
  '状态',
  '优先级',
  '风险',
  '项目阶段',
  'ECR阶段',
  '截止日期',
  '等待对象',
  '切回第一步',
  '验证证据',
  '完成日期',
] as const;

export function serializeWorkItemsToCsv(workItems: WorkItem[]): string {
  const rows = workItems.map((it) =>
    [
      it.id,
      it.kind === 'issue' ? '问题' : it.kind === 'quickMemo' ? '随手办' : '任务',
      it.project,
      it.title,
      it.category,
      it.status,
      it.priority,
      it.risk,
      it.projectPhase ?? '',
      it.ecrStage ?? '',
      it.dueDate ?? '',
      it.waitingOn ?? '',
      it.resume.firstStepBack ?? '',
      it.verificationEvidence ?? '',
      it.doneDate ?? '',
    ]
      .map((cell) => escapeCsvCell(String(cell)))
      .join(',')
  );
  return '\uFEFF' + [CSV_HEADERS.join(','), ...rows].join('\r\n');
}

/**
 * Decodes uploaded CSV bytes with automatic UTF-8 / GB18030(GBK) detection
 * so CSVs exported from Chinese Excel never garble.
 */
export function decodeCsvBytes(bytes: Uint8Array): {
  text: string;
  encoding: 'utf-8' | 'gb18030';
} {
  // Strip UTF-8 BOM if present
  const hasUtf8Bom =
    bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
  try {
    const decoder = new TextDecoder('utf-8', { fatal: true });
    const decoded = decoder.decode(hasUtf8Bom ? bytes.subarray(3) : bytes);
    return { text: decoded, encoding: 'utf-8' };
  } catch {
    try {
      const gbkDecoder = new TextDecoder('gb18030');
      return { text: gbkDecoder.decode(bytes), encoding: 'gb18030' };
    } catch {
      return {
        text: new TextDecoder('utf-8').decode(bytes),
        encoding: 'utf-8',
      };
    }
  }
}

/**
 * RFC 4180 CSV parser supporting quoted fields, escaped quotes (""), and multiline values.
 */
export function parseCsvRows(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (clean[i + 1] === '\n') i += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

const VALID_STATUSES: WorkItemStatus[] = [
  '未开始',
  '进行中',
  '等待外部',
  '已阻塞',
  '已完成',
  '已关闭',
];
const VALID_PRIORITIES: PriorityLevel[] = ['P0', 'P1', 'P2', 'P3', 'P4'];
const VALID_RISKS: RiskLevel[] = ['Critical', 'High', 'Medium', 'Low', 'NA'];
const VALID_PHASES: ProjectPhase[] = [
  '需求',
  '设计',
  'A样',
  'B样/DVT',
  'DV',
  'PV',
  'SOP',
];
const VALID_ECR_STAGES: EcrStageCode[] = [
  'S0',
  'S1',
  'S2',
  'S3',
  'S4',
  'S5',
  'S6',
  'S7',
  'S8',
];

function stripFormulaGuard(val: string): string {
  const t = val.trim();
  if (t.length >= 2 && t[0] === "'" && FORMULA_PREFIX_RE.test(t[1])) {
    return t.slice(1);
  }
  return t;
}

function parseKind(raw: string): WorkItemKind {
  const t = raw.trim().toLowerCase();
  if (t === '问题' || t === 'issue') return 'issue';
  if (t === '随手办' || t === 'quickmemo' || t === 'memo') return 'quickMemo';
  return 'task';
}

function parseEcrStage(raw: string): EcrStageCode | undefined {
  const t = raw.trim().toUpperCase();
  if (VALID_ECR_STAGES.includes(t as EcrStageCode)) return t as EcrStageCode;
  const legacyMatch = t.match(/^P([0-8])$/);
  if (legacyMatch) return `S${legacyMatch[1]}` as EcrStageCode;
  return undefined;
}

export interface CsvImportRowPlan {
  action: 'insert' | 'update';
  id?: string;
  patch: Partial<WorkItem> & { title: string; kind: WorkItemKind };
  downgradedMissingEvidence: boolean;
}

export interface CsvImportPreview {
  totalRows: number;
  insertCount: number;
  updateCount: number;
  downgradedCount: number;
  skippedCount: number;
  rows: CsvImportRowPlan[];
}

/**
 * Deterministic ID-matched CSV import preview.
 * - Matches existing WorkItems strictly by `ID` column; rows without matching ID are inserts.
 * - Enforces Issue verification gate: closed issues lacking verificationEvidence are downgraded to 进行中.
 */
export function previewWorkItemsCsvImport(
  csvText: string,
  existingItems: WorkItem[],
  defaultProject = 'E68'
): CsvImportPreview {
  const rawRows = parseCsvRows(csvText);
  if (rawRows.length < 2) {
    return {
      totalRows: 0,
      insertCount: 0,
      updateCount: 0,
      downgradedCount: 0,
      skippedCount: 0,
      rows: [],
    };
  }

  const headerMap = new Map<string, number>();
  rawRows[0].forEach((h, idx) => {
    headerMap.set(h.trim().toLowerCase(), idx);
  });

  const col = (...names: string[]) => {
    for (const n of names) {
      const idx = headerMap.get(n.toLowerCase());
      if (idx !== undefined) return idx;
    }
    return -1;
  };

  const idxId = col('id', '编号');
  const idxKind = col('类型', 'kind');
  const idxProject = col('项目', 'project');
  const idxTitle = col('标题', 'title', '名称', '问题描述');
  const idxCategory = col('分类', 'category');
  const idxStatus = col('状态', 'status');
  const idxPriority = col('优先级', 'priority');
  const idxRisk = col('风险', 'risk');
  const idxPhase = col('项目阶段', 'projectphase');
  const idxEcr = col('ecr阶段', 'ecrstage');
  const idxDue = col('截止日期', 'duedate');
  const idxWaiting = col('等待对象', 'waitingon');
  const idxNext = col('切回第一步', '下一步行动', 'firststepback');
  const idxEvidence = col('验证证据', 'verificationevidence');
  const idxDone = col('完成日期', 'donedate');

  const existingById = new Map(existingItems.map((it) => [it.id, it]));
  const plans: CsvImportRowPlan[] = [];
  let insertCount = 0;
  let updateCount = 0;
  let downgradedCount = 0;
  let skippedCount = 0;

  for (let i = 1; i < rawRows.length; i++) {
    const cells = rawRows[i];
    const get = (idx: number) =>
      idx >= 0 && idx < cells.length ? stripFormulaGuard(cells[idx]) : '';

    const idVal = get(idxId);
    const titleVal = get(idxTitle);
    const existing = idVal ? existingById.get(idVal) : undefined;

    if (!titleVal && !existing) {
      skippedCount += 1;
      continue;
    }

    const kind: WorkItemKind = get(idxKind)
      ? parseKind(get(idxKind))
      : existing?.kind ?? 'task';
    const rawStatus = get(idxStatus);
    let status: WorkItemStatus = VALID_STATUSES.includes(rawStatus as WorkItemStatus)
      ? (rawStatus as WorkItemStatus)
      : existing?.status ?? '未开始';

    const evidence = get(idxEvidence) || existing?.verificationEvidence;
    let downgradedMissingEvidence = false;
    const gate = canTransitionWorkItemStatus({ kind, verificationEvidence: evidence }, status);
    if (!gate.allowed) {
      status = '进行中';
      downgradedMissingEvidence = true;
      downgradedCount += 1;
    }

    const rawPri = get(idxPriority).toUpperCase();
    const priority: PriorityLevel = VALID_PRIORITIES.includes(rawPri as PriorityLevel)
      ? (rawPri as PriorityLevel)
      : existing?.priority ?? 'P2';

    const rawRisk = get(idxRisk);
    const risk: RiskLevel = VALID_RISKS.includes(rawRisk as RiskLevel)
      ? (rawRisk as RiskLevel)
      : existing?.risk ?? 'Medium';

    const rawPhase = get(idxPhase);
    const projectPhase = VALID_PHASES.includes(rawPhase as ProjectPhase)
      ? (rawPhase as ProjectPhase)
      : existing?.projectPhase;

    const ecrStage = parseEcrStage(get(idxEcr)) ?? existing?.ecrStage;
    const nextStep = get(idxNext);

    const patch: Partial<WorkItem> & { title: string; kind: WorkItemKind } = {
      ...(idVal ? { id: idVal } : {}),
      kind,
      title: titleVal || existing!.title,
      project: get(idxProject) || existing?.project || defaultProject,
      category: get(idxCategory) || existing?.category || '综合事务',
      status,
      priority,
      risk,
      ...(projectPhase ? { projectPhase } : {}),
      ...(ecrStage ? { ecrStage } : {}),
      ...(get(idxDue) ? { dueDate: get(idxDue) } : {}),
      ...(get(idxWaiting) ? { waitingOn: get(idxWaiting) } : {}),
      ...(evidence ? { verificationEvidence: evidence } : {}),
      ...(get(idxDone) && !downgradedMissingEvidence ? { doneDate: get(idxDone) } : {}),
      ...(nextStep
        ? {
            resume: {
              stoppedAt: existing?.resume.stoppedAt ?? '',
              ruledOut: existing?.resume.ruledOut ?? '',
              firstStepBack: nextStep,
              updatedAt: new Date().toISOString(),
            },
          }
        : {}),
    };

    if (existing) {
      updateCount += 1;
      plans.push({ action: 'update', id: existing.id, patch, downgradedMissingEvidence });
    } else {
      insertCount += 1;
      plans.push({
        action: 'insert',
        id: idVal || undefined,
        patch,
        downgradedMissingEvidence,
      });
    }
  }

  return {
    totalRows: rawRows.length - 1,
    insertCount,
    updateCount,
    downgradedCount,
    skippedCount,
    rows: plans,
  };
}
