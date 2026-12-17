import type {
  HabitStoreData,
  ParsedCsvTopicRow,
  TopicType,
} from "@/types/habit";
import { getMonthDays, getSortedTopicsForMonth, makeEntryKey } from "@/lib/date";

export const SAMPLE_TOPICS_CSV = `Topic,Category,Type,Target,Unit
Morning Sunlight,Health,binary,1,
Mobility Flow,Fitness,numeric,15,min
Water Intake,Health,numeric,3,L
Gratitude Note,Mind,binary,1,
Focus Clarity,Work,score,4,/5
No Added Sugar,Nutrition,binary,1,`;

/** RFC-4180 aware CSV parser returning array of rows (each row array of cells). */
export function parseCsvMatrix(raw: string): string[][] {
  const cleaned = raw.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i]!;
    const next = cleaned[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\r" && next === "\n") {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = "";
      i++;
    } else if (ch === "\n" || ch === "\r") {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }

  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) rows.push(row);
  return rows;
}

function normalizeTopicType(raw: string): TopicType | null {
  const t = raw.trim().toLowerCase();
  if (!t || t === "binary" || t === "yes/no" || t === "bool" || t === "boolean" || t === "check") {
    return "binary";
  }
  if (t === "numeric" || t === "numeric target" || t === "number" || t === "num" || t === "target") {
    return "numeric";
  }
  if (t === "score" || t === "rating" || t === "rating scale" || t === "scale" || t === "0-5") {
    return "score";
  }
  return null;
}

export function parseTopicsCsv(
  raw: string,
  existingNames: Set<string>,
): ParsedCsvTopicRow[] {
  const matrix = parseCsvMatrix(raw);
  if (matrix.length === 0) return [];

  const firstRow = matrix[0]!.map((h) => h.toLowerCase());
  const looksLikeHeader =
    firstRow.includes("topic") ||
    firstRow.includes("name") ||
    firstRow.includes("habit") ||
    firstRow.includes("type");

  const idxTopic = looksLikeHeader
    ? Math.max(0, firstRow.findIndex((h) => h === "topic" || h === "name" || h === "habit"))
    : 0;
  const idxCategory = looksLikeHeader ? firstRow.indexOf("category") : 1;
  const idxType = looksLikeHeader ? firstRow.indexOf("type") : 2;
  const idxTarget = looksLikeHeader ? firstRow.indexOf("target") : 3;
  const idxUnit = looksLikeHeader ? firstRow.indexOf("unit") : 4;

  const dataRows = looksLikeHeader ? matrix.slice(1) : matrix;
  const seenInBatch = new Set<string>();

  return dataRows.map((cols, i) => {
    const topic = (cols[idxTopic] ?? "").trim();
    const category = (idxCategory >= 0 ? cols[idxCategory] : "")?.trim() || "General";
    const rawType = (idxType >= 0 ? cols[idxType] : "binary") ?? "binary";
    const rawTarget = (idxTarget >= 0 ? cols[idxTarget] : "") ?? "";
    const unit = (idxUnit >= 0 ? cols[idxUnit] : "")?.trim() ?? "";

    const parsedType = normalizeTopicType(rawType);
    let error: string | null = null;
    if (!topic) error = "Missing topic name";
    else if (!parsedType) error = `Unknown type "${rawType}"`;

    const defaultTarget = parsedType === "score" ? 4 : 1;
    let target = defaultTarget;
    if (rawTarget.trim()) {
      const n = Number.parseFloat(rawTarget);
      if (Number.isNaN(n) || n <= 0) {
        error = error ?? `Invalid target "${rawTarget}"`;
      } else {
        target = parsedType === "score" ? Math.min(5, Math.max(1, n)) : n;
      }
    }

    const key = topic.toLowerCase();
    const isDuplicate =
      Boolean(topic) && (existingNames.has(key) || seenInBatch.has(key));
    if (topic) seenInBatch.add(key);

    return {
      rowIndex: i + 1,
      topic,
      category,
      type: parsedType ?? "binary",
      target,
      unit: parsedType === "score" && !unit ? "/5" : unit,
      error,
      isDuplicate,
    };
  });
}

function csvEscape(value: string | number | null | undefined): string {
  const str = value === null || value === undefined ? "" : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildMonthCsvExport(
  data: HabitStoreData,
  monthKey: string,
): string {
  const days = getMonthDays(monthKey);
  const topics = getSortedTopicsForMonth(data.topics, monthKey);

  const header = [
    "Date",
    "Weekday",
    "Weight (kg)",
    "Daily Score (0-5)",
    ...topics.map((t) =>
      t.type === "binary"
        ? t.name
        : `${t.name} (${t.target_value}${t.unit ? ` ${t.unit}` : ""})`,
    ),
    "Memorable Moment",
  ];

  const rows = days.map((d) => {
    const log = data.dailyLogs[d.iso];
    const topicCells = topics.map((t) => {
      const entry = data.topicEntries[makeEntryKey(t.id, d.iso)];
      if (!entry) return "";
      if (entry.status === "skipped") return "SKIPPED";
      if (t.type === "binary") return entry.status === "done" ? "X" : "";
      return entry.numeric_value ?? "";
    });
    return [
      d.iso,
      d.weekdayShort,
      log?.weight_kg ?? "",
      log?.daily_score ?? "",
      ...topicCells,
      log?.moment_text ?? "",
    ];
  });

  const customRowsForMonth = (data.customRows ?? [])
    .filter((r) => r.month_key === monthKey)
    .sort((a, b) => a.sort_order - b.sort_order);

  const customExportRows = customRowsForMonth.map((cr) => {
    const key = `custom:${cr.id}`;
    const log = data.dailyLogs[key];
    const topicCells = topics.map((t) => {
      const entry = data.topicEntries[makeEntryKey(t.id, key)];
      if (!entry) return "";
      if (entry.status === "skipped") return "SKIPPED";
      if (t.type === "binary") return entry.status === "done" ? "X" : "";
      return entry.numeric_value ?? "";
    });
    return [
      cr.label,
      "Custom",
      log?.weight_kg ?? "",
      log?.daily_score ?? "",
      ...topicCells,
      log?.moment_text ?? "",
    ];
  });

  const note = data.monthNotes[monthKey];
  const footer: (string | number | null)[][] = [];
  if (note && (note.biggest_win || note.slowed_down || note.one_adjustment || note.next_month_note)) {
    footer.push([]);
    footer.push(["Monthly Reflection", monthKey]);
    footer.push(["Biggest Win", note.biggest_win]);
    footer.push(["What Slowed Me Down", note.slowed_down]);
    footer.push(["One Adjustment", note.one_adjustment]);
    footer.push(["Next Month Staging Note", note.next_month_note]);
  }

  return [header, ...rows, ...customExportRows, ...footer]
    .map((r) => r.map(csvEscape).join(","))
    .join("\r\n");
}

export function triggerFileDownload(
  filename: string,
  content: string,
  mimeType: string,
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
