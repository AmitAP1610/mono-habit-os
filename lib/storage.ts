import type { HabitStoreData } from "@/types/habit";
import { createSeedData, SEED_VERSION } from "@/lib/seed";

export const STORAGE_KEY = "mono-habit-os-data-v1";
export const THEME_STORAGE_KEY = "mono-theme";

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

export function loadStoreFromLocalStorage(): HabitStoreData {
  if (typeof window === "undefined") {
    return createSeedData();
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seeded = createSeedData();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
      return seeded;
    }
    const parsed = JSON.parse(raw) as unknown;
    const validated = validateBackupPayload(parsed);
    if (validated.ok) return validated.data;
    return createSeedData();
  } catch {
    return createSeedData();
  }
}

export function saveStoreToLocalStorage(data: HabitStoreData): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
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

  return {
    ok: true,
    data: {
      version: typeof obj.version === "number" ? obj.version : SEED_VERSION,
      topics: obj.topics,
      dailyLogs: obj.dailyLogs,
      topicEntries: obj.topicEntries,
      monthNotes: obj.monthNotes,
      settings: {
        target_weight_kg:
          typeof obj.settings?.target_weight_kg === "number" &&
          obj.settings.target_weight_kg > 0
            ? obj.settings.target_weight_kg
            : 72.0,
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
