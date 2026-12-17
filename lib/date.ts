import type { Topic } from "@/types/habit";

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

const MONTH_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

const WEEKDAY_SHORT = ["S", "M", "T", "W", "T", "F", "S"] as const;
const WEEKDAY_3 = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

export function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** Local-timezone YYYY-MM-DD formatter (never shifts date via UTC) */
export function formatIsoDate(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/** Current local date YYYY-MM-DD — call only in effects or event handlers */
export function getTodayIso(): string {
  return formatIsoDate(new Date());
}

/** Current local month YYYY-MM — call only in effects or event handlers */
export function getCurrentMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}`;
}

export function parseMonthKey(monthKey: string): { year: number; month: number } {
  const [yStr, mStr] = monthKey.split("-");
  const year = Number.parseInt(yStr ?? "2026", 10);
  const month = Number.parseInt(mStr ?? "12", 10);
  return {
    year: Number.isFinite(year) ? year : 2026,
    month: Number.isFinite(month) && month >= 1 && month <= 12 ? month : 12,
  };
}

export function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map((v) => Number.parseInt(v, 10));
  return new Date(y || 2026, (m || 1) - 1, d || 1);
}

export function shiftMonthKey(monthKey: string, delta: number): string {
  const { year, month } = parseMonthKey(monthKey);
  const date = new Date(year, month - 1 + delta, 1);
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;
}

export function shiftIsoDate(iso: string, deltaDays: number): string {
  const date = parseIsoDate(iso);
  date.setDate(date.getDate() + deltaDays);
  return formatIsoDate(date);
}

export function getMonthLabel(monthKey: string): string {
  const { year, month } = parseMonthKey(monthKey);
  return `${MONTH_NAMES[month - 1]} ${year}`;
}

export function getMonthCompactLabel(monthKey: string): string {
  const { year, month } = parseMonthKey(monthKey);
  return `${MONTH_SHORT[month - 1]} ${year}`;
}

export function getMonthShortLabel(monthIndexZeroBased: number): string {
  return MONTH_SHORT[monthIndexZeroBased] ?? "";
}

export function getDaysCountInMonth(monthKey: string): number {
  const { year, month } = parseMonthKey(monthKey);
  return new Date(year, month, 0).getDate();
}

export function getFirstDayOfMonth(monthKey: string): string {
  return `${monthKey}-01`;
}

export function getLastDayOfMonth(monthKey: string): string {
  return `${monthKey}-${pad2(getDaysCountInMonth(monthKey))}`;
}

export function getLastDayOfPrevMonth(monthKey: string): string {
  return getLastDayOfMonth(shiftMonthKey(monthKey, -1));
}

export interface MonthDayMeta {
  iso: string;
  day: number;
  dayPadded: string;
  weekdayLetter: string;
  weekdayShort: string;
  isWeekend: boolean;
  /** 1-based week bucket within the month (1–5) */
  weekOfMonth: number;
}

export function getMonthDays(monthKey: string): MonthDayMeta[] {
  const { year, month } = parseMonthKey(monthKey);
  const count = getDaysCountInMonth(monthKey);
  const days: MonthDayMeta[] = [];
  for (let d = 1; d <= count; d++) {
    const dt = new Date(year, month - 1, d);
    const dow = dt.getDay();
    days.push({
      iso: `${monthKey}-${pad2(d)}`,
      day: d,
      dayPadded: pad2(d),
      weekdayLetter: WEEKDAY_SHORT[dow] ?? "",
      weekdayShort: WEEKDAY_3[dow] ?? "",
      isWeekend: dow === 0 || dow === 6,
      weekOfMonth: Math.min(5, Math.floor((d - 1) / 7) + 1),
    });
  }
  return days;
}

export function formatReadableDate(iso: string): string {
  const dt = parseIsoDate(iso);
  return `${WEEKDAY_3[dt.getDay()]}, ${MONTH_SHORT[dt.getMonth()]} ${dt.getDate()}, ${dt.getFullYear()}`;
}

/**
 * Returns true if the topic should appear in the given month.
 * Archiving preserves history: a topic stays visible in any month
 * that overlaps [active_from, archived_at ?? infinity].
 */
export function isTopicActiveInMonth(topic: Topic, monthKey: string): boolean {
  const monthStart = getFirstDayOfMonth(monthKey);
  const monthEnd = getLastDayOfMonth(monthKey);
  if (topic.active_from > monthEnd) return false;
  if (topic.archived_at && topic.archived_at < monthStart) return false;
  return true;
}

/**
 * Returns true if the topic is active on a specific YYYY-MM-DD date.
 */
export function isTopicActiveOnDate(topic: Topic, isoDate: string): boolean {
  if (topic.active_from > isoDate) return false;
  if (topic.archived_at && topic.archived_at < isoDate) return false;
  return true;
}

export function getSortedTopicsForMonth(topics: Topic[], monthKey: string): Topic[] {
  return topics
    .filter((t) => isTopicActiveInMonth(t, monthKey))
    .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
}

export function makeEntryKey(topicId: string, isoDate: string): string {
  return `${topicId}::${isoDate}`;
}

export function getYearDays(year: number): { iso: string; dow: number; month: number; day: number }[] {
  const result: { iso: string; dow: number; month: number; day: number }[] = [];
  const d = new Date(year, 0, 1);
  while (d.getFullYear() === year) {
    result.push({
      iso: formatIsoDate(d),
      dow: d.getDay(),
      month: d.getMonth(),
      day: d.getDate(),
    });
    d.setDate(d.getDate() + 1);
  }
  return result;
}

export function formatTimeShort(isoTimestamp: string | null): string {
  if (!isoTimestamp) return "Not synced";
  const d = new Date(isoTimestamp);
  if (Number.isNaN(d.getTime())) return "Saved";
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}
