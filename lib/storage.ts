import type { CustomRow, HabitStoreData } from "@/types/habit";
import { createEmptyStoreData, SEED_VERSION } from "@/lib/seed";

// v2 defaults to a completely blank tracker (users add their own columns & rows)
export const STORAGE_KEY = "mono-habit-os-data-v2";
export const THEME_STORAGE_KEY = "mono-theme";
export const GUIDE_STORAGE_KEY = "mono-guide-enabled";

/** UUID generator safe inside event handlers (never call during SSR render). */
export function makeUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function getScopedStorageKey(userId: string | null): string {
  return userId ? `${STORAGE_KEY}:${userId}` : `${STORAGE_KEY}:guest`;
}

export function loadStoreFromLocalStorage(userId: string | null = null): HabitStoreData {
  if (typeof window === "undefined") {
    return createEmptyStoreData();
  }
  try {
    const key = getScopedStorageKey(userId);
    // Migrate legacy single-user v2 key into guest scope once if present
    const raw =
      window.localStorage.getItem(key) ??
      (!userId ? window.localStorage.getItem(STORAGE_KEY) : null);
    if (!raw) {
      const blank = createEmptyStoreData();
      window.localStorage.setItem(key, JSON.stringify(blank));
      return blank;
    }
    const parsed = JSON.parse(raw) as unknown;
    const validated = validateBackupPayload(parsed);
    if (validated.ok) return validated.data;
    return createEmptyStoreData();
  } catch {
    return createEmptyStoreData();
  }
}

export function saveStoreToLocalStorage(
  data: HabitStoreData,
  userId: string | null = null,
): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(getScopedStorageKey(userId), JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function validateBackupPayload(
  raw: unknown,
): { ok: true; data: HabitStoreData } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") {
    return { ok: false, error: "Invalid JSON structure." };
  }
  const obj = raw as Partial<HabitStoreData>;
  if (!Array.isArray(obj.topics)) {
    return { ok: false, error: 'Backup is missing "topics" array.' };
  }
  if (!obj.dailyLogs || typeof obj.dailyLogs !== "object") {
    return { ok: false, error: 'Backup is missing "dailyLogs" object.' };
  }
  if (!obj.topicEntries || typeof obj.topicEntries !== "object") {
    return { ok: false, error: 'Backup is missing "topicEntries" object.' };
  }
  if (!obj.monthNotes || typeof obj.monthNotes !== "object") {
    return { ok: false, error: 'Backup is missing "monthNotes" object.' };
  }

  for (const t of obj.topics) {
    if (!t || typeof t.id !== "string" || typeof t.name !== "string") {
      return { ok: false, error: "One or more topics have an invalid format." };
    }
    if (t.type !== "binary" && t.type !== "numeric" && t.type !== "score") {
      return { ok: false, error: `Topic "${t.name}" has invalid type.` };
    }
  }

  const customRows: CustomRow[] = Array.isArray(obj.customRows)
    ? obj.customRows.filter(
        (r): r is CustomRow =>
          Boolean(r) &&
          typeof r.id === "string" &&
          typeof r.month_key === "string" &&
          typeof r.label === "string" &&
          typeof r.sort_order === "number",
      )
    : [];

  const hiddenDays: string[] = Array.isArray(obj.hiddenDays)
    ? obj.hiddenDays.filter((d): d is string => typeof d === "string")
    : [];

  return {
    ok: true,
    data: {
      version: typeof obj.version === "number" ? obj.version : SEED_VERSION,
      topics: obj.topics,
      customRows,
      hiddenDays,
      dailyLogs: obj.dailyLogs,
      topicEntries: obj.topicEntries,
      monthNotes: obj.monthNotes,
      settings: {
        target_weight_kg:
          typeof obj.settings?.target_weight_kg === "number" &&
          obj.settings.target_weight_kg > 0
            ? obj.settings.target_weight_kg
            : 70.0,
        show_weight_column:
          typeof obj.settings?.show_weight_column === "boolean"
            ? obj.settings.show_weight_column
            : true,
      },
      lastSyncedAt: typeof obj.lastSyncedAt === "string" ? obj.lastSyncedAt : null,
      syncSource: obj.syncSource === "supabase" ? "supabase" : "local",
    },
  };
}

export function serializeBackupJson(data: HabitStoreData): string {
  return JSON.stringify(
    {
      ...data,
      exportedAt: new Date().toISOString(),
      app: "MONO // Habit & Life OS",
    },
    null,
    2,
  );
}
