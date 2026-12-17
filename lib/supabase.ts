import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  DailyLog,
  HabitStoreData,
  MonthNote,
  Topic,
  TopicEntry,
} from "@/types/habit";
import { makeEntryKey } from "@/lib/date";
import {
  createClient as createBrowserSupabaseClient,
  isSupabaseConfigured as isConfigured,
} from "@/utils/supabase/client";

export const isSupabaseConfigured: boolean = isConfigured;

const SYNTHETIC_EMAIL_DOMAIN = "mono-habit.app";

let cachedClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  if (!cachedClient) {
    cachedClient = createBrowserSupabaseClient();
  }
  return cachedClient;
}

/**
 * Converts a User ID (e.g. "amit") or email into a Supabase Auth email.
 * Real emails containing "@" are passed through unchanged.
 */
export function resolveAuthEmail(identifier: string): {
  email: string;
  displayId: string;
  isSynthetic: boolean;
} {
  const cleaned = identifier.trim().toLowerCase();
  if (cleaned.includes("@")) {
    return {
      email: cleaned,
      displayId: cleaned.split("@")[0] ?? cleaned,
      isSynthetic: false,
    };
  }
  const safeId = cleaned.replace(/[^a-z0-9._-]/g, "");
  return {
    email: `${safeId}@${SYNTHETIC_EMAIL_DOMAIN}`,
    displayId: safeId,
    isSynthetic: true,
  };
}

export function formatAccountLabel(user: {
  email?: string | null;
  user_metadata?: Record<string, unknown>;
} | null): string {
  if (!user) return "";
  const metaName =
    typeof user.user_metadata?.display_name === "string"
      ? user.user_metadata.display_name.trim()
      : "";
  if (metaName) return metaName;
  const email = user.email ?? "";
  if (email.endsWith(`@${SYNTHETIC_EMAIL_DOMAIN}`)) {
    return email.slice(0, -(SYNTHETIC_EMAIL_DOMAIN.length + 1));
  }
  return email;
}

export async function signInWithIdentifier(
  identifier: string,
  password: string,
): Promise<
  | { ok: true; userId: string; label: string; email: string }
  | { ok: false; error: string }
> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: "Supabase environment variables are not configured." };
  }
  const { email, isSynthetic } = resolveAuthEmail(identifier);
  if (!email || !password) {
    return { ok: false, error: "Enter your User ID (or email) and password." };
  }
  const { data, error } = await client.auth.signInWithPassword({
    email,
    password,
  });
  if (error || !data.user) {
    const rawMsg = error?.message ?? "Sign-in failed.";
    if (isSynthetic && rawMsg.toLowerCase().includes("email not confirmed")) {
      return {
        ok: false,
        error:
          "Email confirmation is enabled in Supabase. Turn off 'Confirm email' under Authentication → Sign In / Providers → Email for instant User ID login, or sign in with a real email.",
      };
    }
    return { ok: false, error: rawMsg };
  }
  return {
    ok: true,
    userId: data.user.id,
    label: formatAccountLabel(data.user),
    email: data.user.email ?? email,
  };
}

export async function signUpWithIdentifier(
  identifier: string,
  password: string,
  displayName?: string,
): Promise<
  | { ok: true; signedIn: true; userId: string; label: string; email: string }
  | { ok: true; signedIn: false; message: string }
  | { ok: false; error: string }
> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: "Supabase environment variables are not configured." };
  }
  const trimmed = identifier.trim();
  const { email, displayId, isSynthetic } = resolveAuthEmail(trimmed);
  if (!trimmed || (isSynthetic && displayId.length < 3)) {
    return { ok: false, error: "User ID must be at least 3 characters (letters, numbers, ., _, -)." };
  }
  if (password.length < 6) {
    return { ok: false, error: "Password must be at least 6 characters." };
  }

  const label = (displayName ?? "").trim() || displayId;
  const { data, error } = await client.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${window.location.origin}/auth/callback`,
      data: { display_name: label },
    },
  });

  if (error || !data.user) {
    return { ok: false, error: error?.message ?? "Could not create account." };
  }

  if (data.session) {
    return {
      ok: true,
      signedIn: true,
      userId: data.user.id,
      label: formatAccountLabel(data.user),
      email: data.user.email ?? email,
    };
  }

  return {
    ok: true,
    signedIn: false,
    message: isSynthetic
      ? "Account created, but Supabase currently requires email confirmation. Turn off 'Confirm email' in Supabase Dashboard (Authentication → Sign In / Providers → Email) so User IDs sign in instantly — or sign up with a real email."
      : `Account created! Check ${email} and click the confirmation link to activate your account.`,
  };
}

export async function signInWithGoogle(): Promise<
  { ok: true } | { ok: false; error: string }
> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: "Supabase environment variables are not configured." };
  }
  const { error } = await client.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${window.location.origin}/auth/callback`,
      queryParams: {
        prompt: "select_account",
      },
    },
  });
  if (error) {
    const msg = error.message ?? "Google sign-in failed.";
    if (
      msg.toLowerCase().includes("provider is not enabled") ||
      msg.toLowerCase().includes("unsupported provider")
    ) {
      return {
        ok: false,
        error:
          "Google sign-in is not enabled yet. Open Supabase Dashboard → Authentication → Sign In / Providers → Google and add your Google Client ID & Secret.",
      };
    }
    return { ok: false, error: msg };
  }
  return { ok: true };
}

export async function signOutUser(): Promise<void> {
  const client = getSupabaseClient();
  await client?.auth.signOut();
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
