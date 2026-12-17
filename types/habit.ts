export type TopicType = "binary" | "numeric" | "score";
export type EntryStatus = "done" | "skipped" | "empty";
export type ThemeMode = "light" | "dark";

export interface Topic {
  id: string;
  user_id: string | null;
  name: string;
  category: string;
  type: TopicType;
  target_value: number;
  unit: string;
  color: string;
  sort_order: number;
  /** YYYY-MM-DD — inclusive start date when this topic begins appearing */
  active_from: string;
  /** YYYY-MM-DD — inclusive last day this topic appears; null means active */
  archived_at: string | null;
}

export interface DailyLog {
  id: string;
  user_id: string | null;
  /** YYYY-MM-DD */
  log_date: string;
  moment_text: string;
  /** 0–5 or null when unlogged */
  daily_score: number | null;
  weight_kg: number | null;
}

export interface TopicEntry {
  id: string;
  user_id: string | null;
  topic_id: string;
  /** YYYY-MM-DD */
  log_date: string;
  status: EntryStatus;
  numeric_value: number | null;
}

export interface MonthNote {
  id: string;
  user_id: string | null;
  /** YYYY-MM */
  month_key: string;
  next_month_note: string;
  biggest_win: string;
  slowed_down: string;
  one_adjustment: string;
}

export interface AppSettings {
  target_weight_kg: number;
}

export interface HabitStoreData {
  version: number;
  topics: Topic[];
  /** Keyed by log_date (YYYY-MM-DD) */
  dailyLogs: Record<string, DailyLog>;
  /** Keyed by `${topic_id}::${log_date}` */
  topicEntries: Record<string, TopicEntry>;
  /** Keyed by month_key (YYYY-MM) */
  monthNotes: Record<string, MonthNote>;
  settings: AppSettings;
  lastSyncedAt: string | null;
  syncSource: "local" | "supabase";
}

export interface MatrixCellCoord {
  /** 0-based day index within the current month */
  row: number;
  /**
   * 0 = Weight (kg)
   * 1..activeTopics.length = Topic columns
   * activeTopics.length + 1 = Daily Score (0–5)
   */
  col: number;
}

export interface ParsedCsvTopicRow {
  rowIndex: number;
  topic: string;
  category: string;
  type: TopicType;
  target: number;
  unit: string;
  error: string | null;
  isDuplicate: boolean;
}
