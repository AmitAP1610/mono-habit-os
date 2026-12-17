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

export interface CustomRow {
  id: string;
  /** Month key (YYYY-MM) where this extra row lives */
  month_key: string;
  /** Display label (e.g. "Row 32", "Evening Check-in", "Project Sprint") */
  label: string;
  sort_order: number;
}

export interface DailyLog {
  id: string;
  user_id: string | null;
  /** YYYY-MM-DD or custom row key `custom:${rowId}` */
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
  /** YYYY-MM-DD or custom row key `custom:${rowId}` */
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
  show_weight_column: boolean;
}

export interface HabitStoreData {
  version: number;
  topics: Topic[];
  /** Optional user-added extra rows beyond Days 1–31 */
  customRows: CustomRow[];
  /** Optional YYYY-MM-DD calendar rows removed/hidden by the user */
  hiddenDays?: string[];
  /** Keyed by log_date (YYYY-MM-DD or `custom:${rowId}`) */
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
  /** 0-based row index across days + custom rows for the current month */
  row: number;
  /**
   * If showWeightColumn: 0 = Weight, 1..N = Topics, N+1 = Daily Score (0–5)
   * Otherwise: 0..N-1 = Topics, N = Daily Score (0–5)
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

export type GuideSectionId =
  | "overview"
  | "moments"
  | "reflection"
  | "staging"
  | "matrix"
  | "weight"
  | "columns"
  | "dotplot"
  | "custom_rows"
  | "topics"
  | "analytics"
  | "backup"
  | "account"
  | "status"
  | "mobile";
