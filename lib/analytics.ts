import type { HabitStoreData, Topic, TopicEntry } from "@/types/habit";
import {
  getMonthDays,
  getSortedTopicsForMonth,
  getYearDays,
  isTopicActiveOnDate,
  makeEntryKey,
  parseMonthKey,
  shiftIsoDate,
} from "@/lib/date";

export type AnalyticsScope = "mtd" | "full";

export interface TopicStatRow {
  topic: Topic;
  goalCount: number;
  doneCount: number;
  skippedCount: number;
  leftCount: number;
  pct: number | null;
  goalLabel: string;
  doneLabel: string;
  leftLabel: string;
}

export interface WeeklyBarPoint {
  week: string;
  pct: number;
  done: number;
  total: number;
}

export interface TrendPoint {
  iso: string;
  day: string;
  weight: number | null;
  score: number | null;
}

export interface HeatmapCell {
  iso: string;
  dow: number;
  month: number;
  day: number;
  pct: number | null;
  level: 0 | 1 | 2 | 3 | 4;
  doneCount: number;
  totalCount: number;
  moment: string;
}

export interface MonthAnalytics {
  monthKey: string;
  cutoffIso: string;
  activeTopics: Topic[];
  overallPct: number;
  overallDoneUnits: number;
  overallLeftUnits: number;
  overallGraceDays: number;
  overallPossibleUnits: number;
  weeklyBars: WeeklyBarPoint[];
  leaderboard: TopicStatRow[];
  trendPoints: TrendPoint[];
  currentStreak: number;
  bestStreak: number;
  insightText: string;
  topicCompletionById: Record<string, number | null>;
}

/**
 * Returns fractional progress [0..1] for a single topic on a day, or null if skipped (Grace Day).
 */
export function getEntryCredit(
  topic: Topic,
  entry: TopicEntry | undefined,
): number | null {
  if (!entry) return 0;
  if (entry.status === "skipped") return null;

  if (topic.type === "binary") {
    return entry.status === "done" ? 1 : 0;
  }

  const val = entry.numeric_value;
  if (val === null || val === undefined || val <= 0) return 0;

  if (topic.type === "numeric") {
    const target = topic.target_value > 0 ? topic.target_value : 1;
    return Math.min(1, val / target);
  }

  // score (0-5 rating scale): target_value acts as the daily goal threshold (default 4 or 3)
  const target = topic.target_value > 0 ? Math.min(5, topic.target_value) : 4;
  return Math.min(1, val / target);
}

/**
 * Returns true if a day counts as "hit" for binary/numeric/score streaks,
 * "skipped" if Grace Day (preserves streak without incrementing),
 * or "missed".
 */
function getDayOutcome(
  topics: Topic[],
  entries: Record<string, TopicEntry>,
  iso: string,
): "hit" | "grace" | "miss" | "none" {
  const active = topics.filter((t) => isTopicActiveOnDate(t, iso));
  if (active.length === 0) return "none";

  let graceCount = 0;
  let eligible = 0;
  let creditSum = 0;
  let anyEntry = false;

  for (const t of active) {
    const entry = entries[makeEntryKey(t.id, iso)];
    if (entry && (entry.status !== "empty" || (entry.numeric_value !== null && entry.numeric_value > 0))) {
      anyEntry = true;
    }
    const credit = getEntryCredit(t, entry);
    if (credit === null) {
      graceCount++;
    } else {
      eligible++;
      creditSum += credit;
    }
  }

  if (graceCount === active.length) return "grace";
  if (!anyEntry) return "none";
  if (eligible === 0) return "grace";
  return creditSum / eligible >= 0.5 ? "hit" : "miss";
}

function getAllKnownDates(data: HabitStoreData, todayIso: string): { minIso: string; maxIso: string } {
  const dates: string[] = [];
  for (const k of Object.keys(data.dailyLogs)) dates.push(k);
  for (const e of Object.values(data.topicEntries)) dates.push(e.log_date);
  if (dates.length === 0) return { minIso: todayIso, maxIso: todayIso };
  dates.sort();
  return {
    minIso: dates[0] ?? todayIso,
    maxIso: dates[dates.length - 1]! > todayIso ? todayIso : dates[dates.length - 1]!,
  };
}

export function computeStreaks(
  data: HabitStoreData,
  todayIso: string,
): { currentStreak: number; bestStreak: number } {
  const { minIso, maxIso } = getAllKnownDates(data, todayIso);
  if (minIso > todayIso) return { currentStreak: 0, bestStreak: 0 };

  // Best streak across entire history (up to todayIso)
  let bestStreak = 0;
  let running = 0;
  let cursor = minIso;
  const limit = maxIso < todayIso ? maxIso : todayIso;
  while (cursor <= limit) {
    const outcome = getDayOutcome(data.topics, data.topicEntries, cursor);
    if (outcome === "hit") {
      running++;
      if (running > bestStreak) bestStreak = running;
    } else if (outcome === "grace") {
      // Grace day preserves streak without breaking or incrementing
    } else if (outcome === "miss" || outcome === "none") {
      // Empty past day breaks streak
      running = 0;
    }
    cursor = shiftIsoDate(cursor, 1);
  }

  // Current streak walking backward from todayIso
  // Allow today to be unlogged ("none") so a fresh morning preserves yesterday's streak
  let currentStreak = 0;
  let walk = todayIso;
  const todayOutcome = getDayOutcome(data.topics, data.topicEntries, todayIso);
  if (todayOutcome === "none") {
    walk = shiftIsoDate(todayIso, -1);
  }

  while (walk >= minIso) {
    const outcome = getDayOutcome(data.topics, data.topicEntries, walk);
    if (outcome === "hit") {
      currentStreak++;
    } else if (outcome === "grace") {
      // preserve
    } else {
      break;
    }
    walk = shiftIsoDate(walk, -1);
  }

  return { currentStreak, bestStreak: Math.max(bestStreak, currentStreak) };
}

function formatNum(val: number): string {
  return Number.isInteger(val) ? String(val) : val.toFixed(1).replace(/\.0$/, "");
}

export function computeMonthAnalytics(
  data: HabitStoreData,
  monthKey: string,
  todayIso: string,
  scope: AnalyticsScope = "mtd",
): MonthAnalytics {
  const days = getMonthDays(monthKey);
  const activeTopics = getSortedTopicsForMonth(data.topics, monthKey);
  const lastMonthDayIso = days[days.length - 1]?.iso ?? `${monthKey}-31`;
  const firstMonthDayIso = days[0]?.iso ?? `${monthKey}-01`;

  let cutoffIso = lastMonthDayIso;
  if (scope === "mtd" && todayIso >= firstMonthDayIso && todayIso <= lastMonthDayIso) {
    cutoffIso = todayIso;
  }

  const scoredDays = days.filter((d) => d.iso <= cutoffIso);

  const topicCompletionById: Record<string, number | null> = {};
  const leaderboard: TopicStatRow[] = [];

  let overallDoneUnits = 0;
  let overallPossibleUnits = 0;
  let overallGraceDays = 0;

  for (const topic of activeTopics) {
    let eligibleDays = 0;
    let skippedDays = 0;
    let creditSum = 0;
    let rawNumericSum = 0;
    let numericHits = 0;
    let scoreCount = 0;

    for (const day of scoredDays) {
      if (!isTopicActiveOnDate(topic, day.iso)) continue;
      const entry = data.topicEntries[makeEntryKey(topic.id, day.iso)];
      const credit = getEntryCredit(topic, entry);
      if (credit === null) {
        skippedDays++;
        overallGraceDays++;
        continue;
      }
      eligibleDays++;
      creditSum += credit;

      if (topic.type === "numeric") {
        const val = entry?.numeric_value ?? 0;
        rawNumericSum += val;
        if (val >= topic.target_value) numericHits++;
      } else if (topic.type === "score") {
        if (entry?.numeric_value !== null && entry?.numeric_value !== undefined) {
          rawNumericSum += entry.numeric_value;
          scoreCount++;
        }
      }
    }

    overallPossibleUnits += eligibleDays;
    overallDoneUnits += creditSum;

    const pct = eligibleDays > 0 ? Math.round((creditSum / eligibleDays) * 100) : null;
    topicCompletionById[topic.id] = pct;

    if (topic.type === "binary") {
      const done = Math.round(creditSum);
      const left = Math.max(0, eligibleDays - done);
      leaderboard.push({
        topic,
        goalCount: eligibleDays,
        doneCount: done,
        skippedCount: skippedDays,
        leftCount: left,
        pct,
        goalLabel: `${eligibleDays}d`,
        doneLabel: `${done}d`,
        leftLabel: `${left}d`,
      });
    } else if (topic.type === "numeric") {
      const totalGoal = eligibleDays * topic.target_value;
      const leftRaw = Math.max(0, totalGoal - rawNumericSum);
      const suffix = topic.unit ? ` ${topic.unit}` : "";
      leaderboard.push({
        topic,
        goalCount: totalGoal,
        doneCount: rawNumericSum,
        skippedCount: skippedDays,
        leftCount: leftRaw,
        pct,
        goalLabel: `${formatNum(totalGoal)}${suffix}`,
        doneLabel: `${formatNum(rawNumericSum)}${suffix}`,
        leftLabel: `${formatNum(leftRaw)}${suffix}`,
      });
      void numericHits;
    } else {
      const avg = scoreCount > 0 ? rawNumericSum / scoreCount : 0;
      const leftDays = Math.max(0, eligibleDays - Math.round(creditSum));
      leaderboard.push({
        topic,
        goalCount: eligibleDays,
        doneCount: Math.round(creditSum * 10) / 10,
        skippedCount: skippedDays,
        leftCount: leftDays,
        pct,
        goalLabel: `${topic.target_value}/5 avg`,
        doneLabel: scoreCount > 0 ? `${avg.toFixed(1)}/5` : "—",
        leftLabel: `${leftDays}d`,
      });
    }
  }

  leaderboard.sort((a, b) => (b.pct ?? -1) - (a.pct ?? -1));

  // Weekly comparison (Week 1–5)
  const weeklyBars: WeeklyBarPoint[] = [1, 2, 3, 4, 5].map((wk) => {
    const wkDays = days.filter((d) => d.weekOfMonth === wk && d.iso <= cutoffIso);
    let wkDone = 0;
    let wkTotal = 0;
    for (const day of wkDays) {
      for (const topic of activeTopics) {
        if (!isTopicActiveOnDate(topic, day.iso)) continue;
        const credit = getEntryCredit(topic, data.topicEntries[makeEntryKey(topic.id, day.iso)]);
        if (credit === null) continue;
        wkTotal++;
        wkDone += credit;
      }
    }
    return {
      week: `Week ${wk}`,
      pct: wkTotal > 0 ? Math.round((wkDone / wkTotal) * 100) : 0,
      done: Math.round(wkDone * 10) / 10,
      total: wkTotal,
    };
  });

  // Weight & Daily Score trend
  const trendPoints: TrendPoint[] = days.map((d) => {
    const log = data.dailyLogs[d.iso];
    return {
      iso: d.iso,
      day: String(d.day),
      weight: log?.weight_kg ?? null,
      score: log?.daily_score ?? null,
    };
  });

  const overallPct =
    overallPossibleUnits > 0
      ? Math.round((overallDoneUnits / overallPossibleUnits) * 100)
      : 0;
  const overallDoneRounded = Math.round(overallDoneUnits);
  const overallLeftRounded = Math.max(0, overallPossibleUnits - overallDoneRounded);

  const { currentStreak, bestStreak } = computeStreaks(data, todayIso);

  // Auto-generated concise insight
  const ranked = leaderboard.filter((r) => r.pct !== null && r.goalCount > 0);
  let insightText =
    activeTopics.length === 0
      ? "Blank tracker ready — click + Column to add your own habits or metrics."
      : "Log habits to unlock monthly insights.";
  if (ranked.length >= 2) {
    const top = ranked[0]!;
    const low = ranked[ranked.length - 1]!;
    insightText = `Strongest: ${top.topic.name} (${top.pct}%) · Focus: ${low.topic.name} (${low.pct}%)`;
  } else if (ranked.length === 1) {
    const only = ranked[0]!;
    insightText = `Tracking: ${only.topic.name} (${only.pct}% month completion)`;
  }

  return {
    monthKey,
    cutoffIso,
    activeTopics,
    overallPct,
    overallDoneUnits: overallDoneRounded,
    overallLeftUnits: overallLeftRounded,
    overallGraceDays,
    overallPossibleUnits,
    weeklyBars,
    leaderboard,
    trendPoints,
    currentStreak,
    bestStreak,
    insightText,
    topicCompletionById,
  };
}

export function computeYearlyHeatmap(
  data: HabitStoreData,
  monthKey: string,
): { year: number; cells: HeatmapCell[]; loggedDays: number } {
  const { year } = parseMonthKey(monthKey);
  const yearDays = getYearDays(year);
  let loggedDays = 0;

  const cells: HeatmapCell[] = yearDays.map((d) => {
    const active = data.topics.filter((t) => isTopicActiveOnDate(t, d.iso));
    let eligible = 0;
    let done = 0;
    let anyLogged = false;

    for (const t of active) {
      const entry = data.topicEntries[makeEntryKey(t.id, d.iso)];
      if (entry && (entry.status !== "empty" || (entry.numeric_value !== null && entry.numeric_value > 0))) {
        anyLogged = true;
      }
      const credit = getEntryCredit(t, entry);
      if (credit === null) continue;
      eligible++;
      done += credit;
    }

    const moment = data.dailyLogs[d.iso]?.moment_text ?? "";
    const hasScore = data.dailyLogs[d.iso]?.daily_score !== null && data.dailyLogs[d.iso]?.daily_score !== undefined;

    if (!anyLogged && !hasScore && !moment) {
      return {
        iso: d.iso,
        dow: d.dow,
        month: d.month,
        day: d.day,
        pct: null,
        level: 0,
        doneCount: 0,
        totalCount: eligible,
        moment,
      };
    }

    loggedDays++;
    const pct = eligible > 0 ? Math.round((done / eligible) * 100) : 0;
    let level: 0 | 1 | 2 | 3 | 4 = 1;
    if (pct >= 85) level = 4;
    else if (pct >= 65) level = 3;
    else if (pct >= 40) level = 2;
    else if (pct > 0) level = 1;
    else level = 1;

    return {
      iso: d.iso,
      dow: d.dow,
      month: d.month,
      day: d.day,
      pct,
      level,
      doneCount: Math.round(done * 10) / 10,
      totalCount: eligible,
      moment,
    };
  });

  return { year, cells, loggedDays };
}
