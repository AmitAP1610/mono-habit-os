import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type {
  DailyLog,
  HabitStoreData,
  MonthNote,
  Topic,
  TopicEntry,
} from "@/types/habit";
import { makeEntryKey } from "@/lib/date";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

export const isSupabaseConfigured: boolean =
  Boolean(supabaseUrl) &&
  Boolean(supabaseAnonKey) &&
  !supabaseUrl.includes("your-project-ref");

let cachedClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  if (!cachedClient) {
    cachedClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }
  return cachedClient;
}

/**
 * Push local state to the 4 relational Supabase tables for the authenticated user.
 * Enforces user_id = session user so RLS policies succeed strictly.
 */
export async function pushStoreToSupabase(
  data: HabitStoreData,
): Promise<{ ok: true; syncedAt: string } | { ok: false; error: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: "Supabase environment variables are not configured." };
  }

  const { data: userData, error: userErr } = await client.auth.getUser();
  if (userErr || !userData.user) {
    return { ok: false, error: "Sign in to Supabase first to sync with the cloud." };
  }
  const userId = userData.user.id;

  // 1. topics
  if (data.topics.length > 0) {
    const topicRows = data.topics.map((t) => ({
      id: t.id,
      user_id: userId,
      name: t.name,
      category: t.category,
      type: t.type,
      target_value: t.target_value,
      unit: t.unit,
      color: t.color,
      sort_order: t.sort_order,
      active_from: t.active_from,
      archived_at: t.archived_at,
    }));
    const { error } = await client.from("topics").upsert(topicRows, { onConflict: "id" });
    if (error) return { ok: false, error: `topics sync failed: ${error.message}` };
  }

  // 2. daily_logs
  const dailyRows = Object.values(data.dailyLogs).map((d) => ({
    id: d.id,
    user_id: userId,
    log_date: d.log_date,
    moment_text: d.moment_text,
    daily_score: d.daily_score,
    weight_kg: d.weight_kg,
  }));
  if (dailyRows.length > 0) {
    const { error } = await client
      .from("daily_logs")
      .upsert(dailyRows, { onConflict: "user_id,log_date" });
    if (error) return { ok: false, error: `daily_logs sync failed: ${error.message}` };
  }

  // 3. topic_entries
  const entryRows = Object.values(data.topicEntries).map((e) => ({
    id: e.id,
    user_id: userId,
    topic_id: e.topic_id,
    log_date: e.log_date,
    status: e.status,
    numeric_value: e.numeric_value,
  }));
  if (entryRows.length > 0) {
    const { error } = await client
      .from("topic_entries")
      .upsert(entryRows, { onConflict: "user_id,topic_id,log_date" });
    if (error) return { ok: false, error: `topic_entries sync failed: ${error.message}` };
  }

  // 4. month_notes
  const noteRows = Object.values(data.monthNotes).map((n) => ({
    id: n.id,
    user_id: userId,
    month_key: n.month_key,
    next_month_note: n.next_month_note,
    biggest_win: n.biggest_win,
    slowed_down: n.slowed_down,
    one_adjustment: n.one_adjustment,
  }));
  if (noteRows.length > 0) {
    const { error } = await client
      .from("month_notes")
      .upsert(noteRows, { onConflict: "user_id,month_key" });
    if (error) return { ok: false, error: `month_notes sync failed: ${error.message}` };
  }

  return { ok: true, syncedAt: new Date().toISOString() };
}

/**
 * Pull all 4 relational tables for the authenticated user from Supabase.
 */
export async function pullStoreFromSupabase(
  currentSettings: HabitStoreData["settings"],
): Promise<{ ok: true; data: HabitStoreData } | { ok: false; error: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: "Supabase environment variables are not configured." };
  }

  const { data: userData, error: userErr } = await client.auth.getUser();
  if (userErr || !userData.user) {
    return { ok: false, error: "Sign in to Supabase first to pull cloud data." };
  }

  const [topicsRes, logsRes, entriesRes, notesRes] = await Promise.all([
    client.from("topics").select("*").order("sort_order", { ascending: true }),
    client.from("daily_logs").select("*"),
    client.from("topic_entries").select("*"),
    client.from("month_notes").select("*"),
  ]);

  if (topicsRes.error) return { ok: false, error: topicsRes.error.message };
  if (logsRes.error) return { ok: false, error: logsRes.error.message };
  if (entriesRes.error) return { ok: false, error: entriesRes.error.message };
  if (notesRes.error) return { ok: false, error: notesRes.error.message };

  const dailyLogs: Record<string, DailyLog> = {};
  for (const row of logsRes.data ?? []) {
    dailyLogs[row.log_date] = {
      id: row.id,
      user_id: row.user_id,
      log_date: row.log_date,
      moment_text: row.moment_text ?? "",
      daily_score: row.daily_score === null ? null : Number(row.daily_score),
      weight_kg: row.weight_kg === null ? null : Number(row.weight_kg),
    };
  }

  const topicEntries: Record<string, TopicEntry> = {};
  for (const row of entriesRes.data ?? []) {
    topicEntries[makeEntryKey(row.topic_id, row.log_date)] = {
      id: row.id,
      user_id: row.user_id,
      topic_id: row.topic_id,
      log_date: row.log_date,
      status: row.status,
      numeric_value: row.numeric_value === null ? null : Number(row.numeric_value),
    };
  }

  const monthNotes: Record<string, MonthNote> = {};
  for (const row of notesRes.data ?? []) {
    monthNotes[row.month_key] = {
      id: row.id,
      user_id: row.user_id,
      month_key: row.month_key,
      next_month_note: row.next_month_note ?? "",
      biggest_win: row.biggest_win ?? "",
      slowed_down: row.slowed_down ?? "",
      one_adjustment: row.one_adjustment ?? "",
    };
  }

  const topics: Topic[] = (topicsRes.data ?? []).map((row) => ({
    id: row.id,
    user_id: row.user_id,
    name: row.name,
    category: row.category ?? "General",
    type: row.type,
    target_value: Number(row.target_value ?? 1),
    unit: row.unit ?? "",
    color: row.color ?? "#D97706",
    sort_order: Number(row.sort_order ?? 0),
    active_from: row.active_from,
    archived_at: row.archived_at ?? null,
  }));

  return {
    ok: true,
    data: {
      version: 2,
      topics,
      customRows: [],
      dailyLogs,
      topicEntries,
      monthNotes,
      settings: currentSettings,
      lastSyncedAt: new Date().toISOString(),
      syncSource: "supabase",
    },
  };
}
