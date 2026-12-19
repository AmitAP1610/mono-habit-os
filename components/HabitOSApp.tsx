"use client";

import {
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  CustomRow,
  DailyLog,
  GuideSectionId,
  HabitStoreData,
  MatrixCellCoord,
  MonthNote,
  ParsedCsvTopicRow,
  ThemeMode,
  Topic,
  TopicType,
} from "@/types/habit";
import {
  getCurrentMonthKey,
  getFirstDayOfMonth,
  getMonthCompactLabel,
  getMonthDays,
  getTodayIso,
  makeEntryKey,
  shiftMonthKey,
} from "@/lib/date";
import { computeMonthAnalytics } from "@/lib/analytics";
import { buildMonthCsvExport, triggerFileDownload } from "@/lib/csv";
import { createEmptyStoreData, createSampleDemoData } from "@/lib/seed";
import {
  GUIDE_STORAGE_KEY,
  loadStoreFromLocalStorage,
  makeUuid,
  saveStoreToLocalStorage,
  serializeBackupJson,
  THEME_STORAGE_KEY,
  validateBackupPayload,
} from "@/lib/storage";
import {
  formatAccountLabel,
  getSupabaseClient,
  isSupabaseConfigured,
  pullStoreFromSupabase,
  pushStoreToSupabase,
  signOutUser,
} from "@/lib/supabase";
import { TopBar } from "@/components/TopBar";
import { SectionGuideBar } from "@/components/SectionGuideBar";
import { LeftJournalPane } from "@/components/LeftJournalPane";
import { TrackingMatrix } from "@/components/TrackingMatrix";
import { BottomStatusStrip } from "@/components/BottomStatusStrip";
import { MobileTodayCard } from "@/components/MobileTodayCard";
import { TopicManagerDialog } from "@/components/TopicManagerDialog";
import { AnalyticsDrawer } from "@/components/AnalyticsDrawer";
import { SyncStatusDialog } from "@/components/SyncStatusDialog";
import { AuthDialog, type AuthenticatedUser } from "@/components/AuthDialog";

const DEFAULT_MONTH = "2026-12";
const DEFAULT_TODAY = "2026-12-17";

function createEmptyMonthNote(monthKey: string): MonthNote {
  return {
    id: makeUuid(),
    user_id: null,
    month_key: monthKey,
    next_month_note: "",
    biggest_win: "",
    slowed_down: "",
    one_adjustment: "",
  };
}

function createEmptyDailyLog(iso: string): DailyLog {
  return {
    id: makeUuid(),
    user_id: null,
    log_date: iso,
    moment_text: "",
    daily_score: null,
    weight_kg: null,
  };
}

export function HabitOSApp() {
  // Default state is completely blank (Next.js 16 cacheComponents safe)
  const [data, setData] = useState<HabitStoreData>(() => createEmptyStoreData());
  const [monthKey, setMonthKey] = useState<string>(DEFAULT_MONTH);
  const [todayIso, setTodayIso] = useState<string>(DEFAULT_TODAY);
  const [mobileDateIso, setMobileDateIso] = useState<string>(DEFAULT_TODAY);
  const [mobileView, setMobileView] = useState<"today" | "matrix" | "journal">("today");
  const [theme, setTheme] = useState<ThemeMode>("light");
  const [guideEnabled, setGuideEnabled] = useState<boolean>(true);
  const [activeGuideSection, setActiveGuideSection] = useState<GuideSectionId>("overview");
  const [hydrated, setHydrated] = useState(false);

  const [focusedCell, setFocusedCell] = useState<MatrixCellCoord | null>(null);
  const [editingCell, setEditingCell] = useState<MatrixCellCoord | null>(null);
  const [activeRowIso, setActiveRowIso] = useState<string | null>(null);
  const [jumpNonce, setJumpNonce] = useState(0);

  const [topicModalOpen, setTopicModalOpen] = useState(false);
  const [analyticsOpen, setAnalyticsOpen] = useState(false);
  const [syncDialogOpen, setSyncDialogOpen] = useState(false);
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [authUser, setAuthUser] = useState<AuthenticatedUser | null>(null);
  const [syncBusy, setSyncBusy] = useState(false);
  const cloudReadyForUserRef = useRef<string | null>(null);
  const pushTimerRef = useRef<number | null>(null);
  const dataVersionRef = useRef(0);
  const [toast, setToast] = useState<{ text: string; tone: "ok" | "error" } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((text: string, tone: "ok" | "error" = "ok") => {
    setToast({ text, tone });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  // Hydrate guest/local cache, local date, theme, guide preference, and active Supabase session after mount
  useEffect(() => {
    const localData = loadStoreFromLocalStorage(null);
    const realToday = getTodayIso();
    const realMonth = getCurrentMonthKey();
    let initialTheme: ThemeMode = "light";
    let initialGuide = true;
    try {
      const savedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (savedTheme === "dark" || savedTheme === "light") initialTheme = savedTheme;
      const savedGuide = window.localStorage.getItem(GUIDE_STORAGE_KEY);
      if (savedGuide === "false") initialGuide = false;
    } catch {
      // ignore storage restrictions
    }

    startTransition(() => {
      setData(localData);
      setTodayIso(realToday);
      setMobileDateIso(realToday);
      setMonthKey(realMonth);
      setActiveRowIso(realToday);
      setTheme(initialTheme);
      setGuideEnabled(initialGuide);
      setHydrated(true);
    });

    // Show Google / OAuth callback error toast if redirected back with ?auth_error=...
    try {
      const url = new URL(window.location.href);
      const authErr = url.searchParams.get("auth_error");
      if (authErr) {
        url.searchParams.delete("auth_error");
        window.history.replaceState({}, "", url.toString());
        window.setTimeout(() => showToast(`Sign-in error: ${authErr}`, "error"), 80);
      }
    } catch {
      // ignore URL errors
    }

    const client = getSupabaseClient();
    if (!client) return;

    client.auth.getUser().then(async ({ data: authRes }) => {
      const u = authRes.user;
      if (!u) return;
      const nextUser: AuthenticatedUser = {
        id: u.id,
        label: formatAccountLabel(u),
        email: u.email ?? "",
      };
      const scopedLocal = loadStoreFromLocalStorage(u.id);
      startTransition(() => {
        setAuthUser(nextUser);
        setData(scopedLocal);
      });
      const pulled = await pullStoreFromSupabase(scopedLocal.settings);
      if (pulled.ok) {
        cloudReadyForUserRef.current = u.id;
        startTransition(() => {
          setData(pulled.data);
        });
      }
    });
  }, [showToast]);

  // Persist to per-user isolated localStorage cache on every data change once hydrated
  useEffect(() => {
    if (!hydrated) return;
    saveStoreToLocalStorage(data, authUser?.id ?? null);
  }, [data, hydrated, authUser?.id]);

  // Debounced auto-sync to Supabase whenever an authenticated user edits data
  useEffect(() => {
    if (!hydrated || !authUser) return;
    if (cloudReadyForUserRef.current !== authUser.id) return;
    if (dataVersionRef.current === 0) return;

    if (pushTimerRef.current) window.clearTimeout(pushTimerRef.current);
    pushTimerRef.current = window.setTimeout(async () => {
      const res = await pushStoreToSupabase(data);
      if (res.ok) {
        setData((prev) => ({
          ...prev,
          lastSyncedAt: res.syncedAt,
          syncSource: "supabase",
        }));
      }
    }, 1200);

    return () => {
      if (pushTimerRef.current) window.clearTimeout(pushTimerRef.current);
    };
  }, [data, hydrated, authUser]);

  // Keep cross-tab theme preference in sync
  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === THEME_STORAGE_KEY && (e.newValue === "dark" || e.newValue === "light")) {
        setTheme(e.newValue);
      }
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const allMonthDays = useMemo(() => getMonthDays(monthKey), [monthKey]);
  const hiddenDaySet = useMemo(() => new Set(data.hiddenDays ?? []), [data.hiddenDays]);
  const days = useMemo(
    () => allMonthDays.filter((d) => !hiddenDaySet.has(d.iso)),
    [allMonthDays, hiddenDaySet],
  );
  const hiddenDaysCount = allMonthDays.length - days.length;
  const monthCustomRows = useMemo(
    () =>
      (data.customRows ?? [])
        .filter((r) => r.month_key === monthKey)
        .sort((a, b) => a.sort_order - b.sort_order),
    [data.customRows, monthKey],
  );
  const allRowKeys = useMemo(
    () => [...days.map((d) => d.iso), ...monthCustomRows.map((cr) => `custom:${cr.id}`)],
    [days, monthCustomRows],
  );

  const monthLabel = useMemo(() => getMonthCompactLabel(monthKey), [monthKey]);
  const isCurrentMonth = monthKey === todayIso.slice(0, 7);
  const showWeightColumn = data.settings.show_weight_column ?? true;
  const weightOffset = showWeightColumn ? 1 : 0;

  const analytics = useMemo(
    () => computeMonthAnalytics(data, monthKey, todayIso, "mtd"),
    [data, monthKey, todayIso],
  );
  const activeTopics = analytics.activeTopics;
  const scoreColIdx = weightOffset + activeTopics.length;

  const currentMonthNote: MonthNote = useMemo(
    () =>
      data.monthNotes[monthKey] ?? {
        id: `pending-${monthKey}`,
        user_id: null,
        month_key: monthKey,
        next_month_note: "",
        biggest_win: "",
        slowed_down: "",
        one_adjustment: "",
      },
    [data.monthNotes, monthKey],
  );

  const mutateData = useCallback((updater: (prev: HabitStoreData) => HabitStoreData) => {
    dataVersionRef.current += 1;
    const nowIso = new Date().toISOString();
    setData((prev) => ({
      ...updater(prev),
      lastSyncedAt: nowIso,
    }));
  }, []);

  const handleSaveMoment = useCallback(
    (iso: string, text: string) => {
      mutateData((prev) => {
        const existing = prev.dailyLogs[iso] ?? createEmptyDailyLog(iso);
        return {
          ...prev,
          dailyLogs: {
            ...prev.dailyLogs,
            [iso]: { ...existing, moment_text: text },
          },
        };
      });
    },
    [mutateData],
  );

  const handleSetWeight = useCallback(
    (iso: string, weight: number | null) => {
      mutateData((prev) => {
        const existing = prev.dailyLogs[iso] ?? createEmptyDailyLog(iso);
        return {
          ...prev,
          dailyLogs: {
            ...prev.dailyLogs,
            [iso]: { ...existing, weight_kg: weight },
          },
        };
      });
    },
    [mutateData],
  );

  const handleSetDailyScore = useCallback(
    (iso: string, score: number | null) => {
      mutateData((prev) => {
        const existing = prev.dailyLogs[iso] ?? createEmptyDailyLog(iso);
        return {
          ...prev,
          dailyLogs: {
            ...prev.dailyLogs,
            [iso]: { ...existing, daily_score: score },
          },
        };
      });
    },
    [mutateData],
  );

  const handleCycleBinary = useCallback(
    (topicId: string, iso: string) => {
      mutateData((prev) => {
        const key = makeEntryKey(topicId, iso);
        const current = prev.topicEntries[key];
        const nextStatus =
          !current || current.status === "empty"
            ? "done"
            : current.status === "done"
              ? "skipped"
              : "empty";
        return {
          ...prev,
          topicEntries: {
            ...prev.topicEntries,
            [key]: {
              id: current?.id ?? makeUuid(),
              user_id: current?.user_id ?? null,
              topic_id: topicId,
              log_date: iso,
              status: nextStatus,
              numeric_value: null,
            },
          },
        };
      });
    },
    [mutateData],
  );

  const handleToggleGrace = useCallback(
    (topicId: string, iso: string) => {
      mutateData((prev) => {
        const key = makeEntryKey(topicId, iso);
        const current = prev.topicEntries[key];
        const topic = prev.topics.find((t) => t.id === topicId);
        const isCurrentlySkipped = current?.status === "skipped";
        const restoredStatus =
          topic &&
          topic.type !== "binary" &&
          current?.numeric_value !== null &&
          current?.numeric_value !== undefined &&
          current.numeric_value >= topic.target_value
            ? "done"
            : "empty";
        const nextStatus = isCurrentlySkipped ? restoredStatus : "skipped";
        return {
          ...prev,
          topicEntries: {
            ...prev.topicEntries,
            [key]: {
              id: current?.id ?? makeUuid(),
              user_id: current?.user_id ?? null,
              topic_id: topicId,
              log_date: iso,
              status: nextStatus,
              numeric_value: current?.numeric_value ?? null,
            },
          },
        };
      });
    },
    [mutateData],
  );

  const handleSetNumeric = useCallback(
    (topicId: string, iso: string, value: number | null) => {
      mutateData((prev) => {
        const key = makeEntryKey(topicId, iso);
        const current = prev.topicEntries[key];
        const topic = prev.topics.find((t) => t.id === topicId);
        const target = topic?.target_value ?? 1;
        const status =
          value === null || value <= 0
            ? "empty"
            : value >= target
              ? "done"
              : "empty";
        return {
          ...prev,
          topicEntries: {
            ...prev.topicEntries,
            [key]: {
              id: current?.id ?? makeUuid(),
              user_id: current?.user_id ?? null,
              topic_id: topicId,
              log_date: iso,
              status,
              numeric_value: value,
            },
          },
        };
      });
    },
    [mutateData],
  );

  const handleSaveMonthNote = useCallback(
    (
      patch: Partial<
        Pick<MonthNote, "biggest_win" | "slowed_down" | "one_adjustment" | "next_month_note">
      >,
    ) => {
      mutateData((prev) => {
        const existing = prev.monthNotes[monthKey] ?? createEmptyMonthNote(monthKey);
        return {
          ...prev,
          monthNotes: {
            ...prev.monthNotes,
            [monthKey]: { ...existing, ...patch },
          },
        };
      });
    },
    [monthKey, mutateData],
  );

  const handleAddTopic = useCallback(
    (input: Omit<Topic, "id" | "user_id" | "sort_order">) => {
      mutateData((prev) => {
        const maxOrder = prev.topics.reduce((m, t) => Math.max(m, t.sort_order), -1);
        const newTopic: Topic = {
          ...input,
          id: makeUuid(),
          user_id: null,
          sort_order: maxOrder + 1,
        };
        return { ...prev, topics: [...prev.topics, newTopic] };
      });
      showToast(`Added column "${input.name}".`);
    },
    [mutateData, showToast],
  );

  const handleAddQuickColumns = useCallback(
    (params: {
      baseName: string;
      count: number;
      category: string;
      type: TopicType;
      target: number;
      unit: string;
    }) => {
      const safeCount = Math.min(30, Math.max(1, params.count));
      const activeFrom = getFirstDayOfMonth(monthKey);
      mutateData((prev) => {
        let nextOrder = prev.topics.reduce((m, t) => Math.max(m, t.sort_order), -1) + 1;
        const created: Topic[] = [];
        for (let i = 1; i <= safeCount; i++) {
          created.push({
            id: makeUuid(),
            user_id: null,
            name: safeCount === 1 ? params.baseName : `${params.baseName} ${i}`,
            category: params.category,
            type: params.type,
            target_value: params.target,
            unit: params.unit,
            color: params.type === "binary" ? "#0284C7" : "#059669",
            sort_order: nextOrder++,
            active_from: activeFrom,
            archived_at: null,
          });
        }
        return { ...prev, topics: [...prev.topics, ...created] };
      });
      showToast(
        safeCount === 1
          ? `Added column "${params.baseName}".`
          : `Added ${safeCount} columns starting with "${params.baseName} 1".`,
      );
    },
    [monthKey, mutateData, showToast],
  );

  const handleUpdateTopic = useCallback(
    (id: string, patch: Partial<Topic>) => {
      mutateData((prev) => ({
        ...prev,
        topics: prev.topics.map((t) => (t.id === id ? { ...t, ...patch } : t)),
      }));
      showToast("Column updated.");
    },
    [mutateData, showToast],
  );

  const handleReorderTopic = useCallback(
    (id: string, direction: "up" | "down") => {
      mutateData((prev) => {
        const active = [...prev.topics]
          .filter((t) => !t.archived_at)
          .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
        const idx = active.findIndex((t) => t.id === id);
        if (idx < 0) return prev;
        const swapIdx = direction === "up" ? idx - 1 : idx + 1;
        if (swapIdx < 0 || swapIdx >= active.length) return prev;
        const temp = active[idx]!;
        active[idx] = active[swapIdx]!;
        active[swapIdx] = temp;
        const orderMap = new Map<string, number>();
        active.forEach((t, i) => orderMap.set(t.id, i));
        return {
          ...prev,
          topics: prev.topics.map((t) =>
            orderMap.has(t.id) ? { ...t, sort_order: orderMap.get(t.id)! } : t,
          ),
        };
      });
    },
    [mutateData],
  );

  const handleArchiveTopic = useCallback(
    (id: string, archivedAt: string) => {
      mutateData((prev) => ({
        ...prev,
        topics: prev.topics.map((t) =>
          t.id === id ? { ...t, archived_at: archivedAt } : t,
        ),
      }));
      showToast(`Column archived (${archivedAt}). Past months stay intact.`);
    },
    [mutateData, showToast],
  );

  const handleRestoreTopic = useCallback(
    (id: string) => {
      mutateData((prev) => ({
        ...prev,
        topics: prev.topics.map((t) =>
          t.id === id ? { ...t, archived_at: null } : t,
        ),
      }));
      showToast("Column restored.");
    },
    [mutateData, showToast],
  );

  const handleDeleteTopic = useCallback(
    (id: string) => {
      mutateData((prev) => {
        const nextEntries: typeof prev.topicEntries = {};
        for (const [k, v] of Object.entries(prev.topicEntries)) {
          if (v.topic_id !== id) nextEntries[k] = v;
        }
        return {
          ...prev,
          topics: prev.topics.filter((t) => t.id !== id),
          topicEntries: nextEntries,
        };
      });
      setFocusedCell(null);
      showToast("Column deleted permanently.");
    },
    [mutateData, showToast],
  );

  const handleBulkImportTopics = useCallback(
    (rows: ParsedCsvTopicRow[], activeFrom: string): number => {
      if (rows.length === 0) return 0;
      mutateData((prev) => {
        let nextOrder = prev.topics.reduce((m, t) => Math.max(m, t.sort_order), -1) + 1;
        const created: Topic[] = rows.map((row) => ({
          id: makeUuid(),
          user_id: null,
          name: row.topic,
          category: row.category,
          type: row.type,
          target_value: row.target,
          unit: row.unit,
          color: row.type === "binary" ? "#0284C7" : "#059669",
          sort_order: nextOrder++,
          active_from: activeFrom,
          archived_at: null,
        }));
        return { ...prev, topics: [...prev.topics, ...created] };
      });
      showToast(`Imported ${rows.length} column${rows.length === 1 ? "" : "s"} from CSV.`);
      return rows.length;
    },
    [mutateData, showToast],
  );

  // Custom Rows (+ N Rows)
  const handleAddCustomRows = useCallback(
    (count: number, labelPrefix?: string) => {
      const safeCount = Math.min(50, Math.max(1, count));
      mutateData((prev) => {
        const existingForMonth = (prev.customRows ?? []).filter(
          (r) => r.month_key === monthKey,
        );
        let nextOrder =
          existingForMonth.reduce((m, r) => Math.max(m, r.sort_order), -1) + 1;
        const startNum = existingForMonth.length + 1;
        const added: CustomRow[] = [];
        for (let i = 0; i < safeCount; i++) {
          const idxNum = startNum + i;
          added.push({
            id: makeUuid(),
            month_key: monthKey,
            label: labelPrefix
              ? safeCount === 1
                ? labelPrefix
                : `${labelPrefix} ${i + 1}`
              : `Row ${idxNum}`,
            sort_order: nextOrder++,
          });
        }
        return { ...prev, customRows: [...(prev.customRows ?? []), ...added] };
      });
      showToast(`Added ${safeCount} custom row${safeCount === 1 ? "" : "s"}.`);
    },
    [monthKey, mutateData, showToast],
  );

  const handleRenameCustomRow = useCallback(
    (id: string, label: string) => {
      mutateData((prev) => ({
        ...prev,
        customRows: (prev.customRows ?? []).map((r) =>
          r.id === id ? { ...r, label } : r,
        ),
      }));
    },
    [mutateData],
  );

  const handleDeleteCustomRow = useCallback(
    (id: string) => {
      const rowKey = `custom:${id}`;
      mutateData((prev) => {
        const nextLogs = { ...prev.dailyLogs };
        delete nextLogs[rowKey];
        const nextEntries: typeof prev.topicEntries = {};
        for (const [k, v] of Object.entries(prev.topicEntries)) {
          if (v.log_date !== rowKey) nextEntries[k] = v;
        }
        return {
          ...prev,
          customRows: (prev.customRows ?? []).filter((r) => r.id !== id),
          dailyLogs: nextLogs,
          topicEntries: nextEntries,
        };
      });
      setFocusedCell(null);
      showToast("Custom row deleted.");
    },
    [mutateData, showToast],
  );

  const handleHideDayRow = useCallback(
    (iso: string) => {
      mutateData((prev) => {
        const existing = new Set(prev.hiddenDays ?? []);
        existing.add(iso);
        return { ...prev, hiddenDays: Array.from(existing) };
      });
      setFocusedCell(null);
      showToast(`Removed day ${iso} (restore anytime below).`);
    },
    [mutateData, showToast],
  );

  const handleRestoreHiddenDays = useCallback(() => {
    mutateData((prev) => ({
      ...prev,
      hiddenDays: (prev.hiddenDays ?? []).filter((d) => !d.startsWith(`${monthKey}-`)),
    }));
    showToast(`Restored removed days for ${monthLabel}.`);
  }, [monthKey, monthLabel, mutateData, showToast]);

  const handleToggleWeightColumn = useCallback(() => {
    mutateData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        show_weight_column: !(prev.settings.show_weight_column ?? true),
      },
    }));
    setFocusedCell(null);
  }, [mutateData]);

  const handleUpdateTargetWeight = useCallback(
    (targetKg: number) => {
      mutateData((prev) => ({
        ...prev,
        settings: { ...prev.settings, target_weight_kg: targetKg },
      }));
    },
    [mutateData],
  );

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: ThemeMode = prev === "dark" ? "light" : "dark";
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // ignore
      }
      document.documentElement.setAttribute("data-theme", next);
      const meta = document.querySelector('meta[name="color-scheme"]');
      if (meta) meta.setAttribute("content", next);
      return next;
    });
  }, []);

  const handleToggleGuide = useCallback(() => {
    setGuideEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(GUIDE_STORAGE_KEY, String(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleJumpToday = useCallback(() => {
    const targetMonth = todayIso.slice(0, 7);
    const visibleTargetDays = allMonthDays.filter(
      (d) => !hiddenDaySet.has(d.iso),
    );
    const idxInVisible =
      targetMonth === monthKey
        ? visibleTargetDays.findIndex((d) => d.iso === todayIso)
        : Number.parseInt(todayIso.slice(8, 10), 10) - 1;
    setMonthKey(targetMonth);
    setMobileDateIso(todayIso);
    setActiveRowIso(todayIso);
    setEditingCell(null);
    setFocusedCell({
      row: Math.max(0, idxInVisible),
      col: activeTopics.length > 0 ? weightOffset : 0,
    });
    setJumpNonce((n) => n + 1);
  }, [todayIso, monthKey, allMonthDays, hiddenDaySet, activeTopics.length, weightOffset]);

  const handlePrevMonth = useCallback(() => {
    setMonthKey((m) => shiftMonthKey(m, -1));
    setFocusedCell(null);
    setEditingCell(null);
  }, []);

  const handleNextMonth = useCallback(() => {
    setMonthKey((m) => shiftMonthKey(m, 1));
    setFocusedCell(null);
    setEditingCell(null);
  }, []);

  // Global Keyboard Shortcuts: T (Today), Arrows (Matrix Nav), Space/Enter (Cycle/Edit), S (Grace), 0-5 (Quick Score)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (topicModalOpen || analyticsOpen || syncDialogOpen || authDialogOpen) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);
      if (isTyping) return;

      const insideMatrixCell = Boolean(target?.closest("[data-matrix-cell], [aria-pressed]"));
      const onOtherButton = target?.tagName === "BUTTON" && !insideMatrixCell;

      const key = e.key;

      if (key === "t" || key === "T") {
        e.preventDefault();
        handleJumpToday();
        return;
      }

      if (
        key === "ArrowUp" ||
        key === "ArrowDown" ||
        key === "ArrowLeft" ||
        key === "ArrowRight"
      ) {
        if (allRowKeys.length === 0) return;
        e.preventDefault();
        setEditingCell(null);
        setFocusedCell((prev) => {
          const maxRow = allRowKeys.length - 1;
          const maxCol = scoreColIdx;
          if (!prev) {
            const todayIdx = allRowKeys.indexOf(todayIso);
            return {
              row: todayIdx >= 0 ? todayIdx : 0,
              col: activeTopics.length > 0 ? weightOffset : 0,
            };
          }
          let r = prev.row;
          let c = prev.col;
          if (key === "ArrowUp") r = Math.max(0, r - 1);
          else if (key === "ArrowDown") r = Math.min(maxRow, r + 1);
          else if (key === "ArrowLeft") c = Math.max(0, c - 1);
          else if (key === "ArrowRight") c = Math.min(maxCol, c + 1);
          const rowKey = allRowKeys[r];
          if (rowKey) setActiveRowIso(rowKey);
          return { row: r, col: c };
        });
        return;
      }

      if ((key === " " || key === "Enter") && !onOtherButton && focusedCell) {
        const rowKey = allRowKeys[focusedCell.row];
        if (!rowKey) return;
        e.preventDefault();

        if (showWeightColumn && focusedCell.col === 0) {
          setEditingCell(focusedCell);
          return;
        }
        if (focusedCell.col === scoreColIdx) {
          const curr = data.dailyLogs[rowKey]?.daily_score ?? null;
          const next =
            curr === null ? 1 : curr >= 1 && curr < 5 ? curr + 1 : curr === 5 ? 0 : null;
          handleSetDailyScore(rowKey, next);
          return;
        }
        const topic = activeTopics[focusedCell.col - weightOffset];
        if (!topic) return;
        if (topic.type === "binary") {
          handleCycleBinary(topic.id, rowKey);
        } else {
          setEditingCell(focusedCell);
        }
        return;
      }

      if ((key === "s" || key === "S") && !onOtherButton && focusedCell) {
        const topic = activeTopics[focusedCell.col - weightOffset];
        const rowKey = allRowKeys[focusedCell.row];
        if (topic && rowKey) {
          e.preventDefault();
          handleToggleGrace(topic.id, rowKey);
        }
        return;
      }

      if (/^[0-5]$/.test(key) && !onOtherButton && focusedCell) {
        const rowKey = allRowKeys[focusedCell.row];
        if (!rowKey) return;
        const digit = Number.parseInt(key, 10);
        if (focusedCell.col === scoreColIdx) {
          e.preventDefault();
          handleSetDailyScore(rowKey, digit);
          return;
        }
        const topic = activeTopics[focusedCell.col - weightOffset];
        if (topic && topic.type === "score") {
          e.preventDefault();
          handleSetNumeric(topic.id, rowKey, digit);
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    topicModalOpen,
    analyticsOpen,
    syncDialogOpen,
    authDialogOpen,
    allRowKeys,
    todayIso,
    activeTopics,
    showWeightColumn,
    weightOffset,
    scoreColIdx,
    focusedCell,
    data.dailyLogs,
    handleJumpToday,
    handleSetDailyScore,
    handleCycleBinary,
    handleToggleGrace,
    handleSetNumeric,
  ]);

  // Export & Restore handlers
  const handleExportMonthCsv = useCallback(() => {
    const csv = buildMonthCsvExport(data, monthKey);
    triggerFileDownload(`mono-${monthKey}.csv`, csv, "text/csv;charset=utf-8");
    showToast(`Exported mono-${monthKey}.csv`);
  }, [data, monthKey, showToast]);

  const handleExportJsonBackup = useCallback(() => {
    const json = serializeBackupJson(data);
    triggerFileDownload(
      `mono-backup-${todayIso}.json`,
      json,
      "application/json;charset=utf-8",
    );
    showToast(`Downloaded mono-backup-${todayIso}.json`);
  }, [data, todayIso, showToast]);

  const handleRestoreJsonFile = useCallback(
    (file: File) => {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result ?? ""));
          const res = validateBackupPayload(parsed);
          if (!res.ok) {
            showToast(res.error, "error");
            return;
          }
          setData({ ...res.data, lastSyncedAt: new Date().toISOString() });
          showToast(
            `Restored ${res.data.topics.length} columns and ${Object.keys(res.data.dailyLogs).length} logs.`,
          );
        } catch {
          showToast("Could not parse JSON backup file.", "error");
        }
      };
      reader.readAsText(file);
    },
    [showToast],
  );

  const handleLoadSampleDemo = useCallback(() => {
    const seeded = createSampleDemoData();
    seeded.lastSyncedAt = new Date().toISOString();
    setData(seeded);
    setMonthKey(DEFAULT_MONTH);
    setFocusedCell(null);
    setEditingCell(null);
    showToast("Loaded sample Nov & Dec 2026 demo data.");
  }, [showToast]);

  const handleClearAllBlank = useCallback(() => {
    const blank = createEmptyStoreData();
    blank.lastSyncedAt = new Date().toISOString();
    setData(blank);
    setFocusedCell(null);
    setEditingCell(null);
    showToast("Cleared everything — blank tracker ready.");
  }, [showToast]);

  const handlePushSupabase = useCallback(async () => {
    setSyncBusy(true);
    const res = await pushStoreToSupabase(data);
    setSyncBusy(false);
    if (!res.ok) {
      showToast(res.error, "error");
      return;
    }
    setData((prev) => ({
      ...prev,
      lastSyncedAt: res.syncedAt,
      syncSource: "supabase",
    }));
    showToast("Saved to Supabase cloud.");
  }, [data, showToast]);

  const handlePullSupabase = useCallback(async () => {
    setSyncBusy(true);
    const res = await pullStoreFromSupabase(data.settings);
    setSyncBusy(false);
    if (!res.ok) {
      showToast(res.error, "error");
      return;
    }
    setData(res.data);
    showToast("Loaded latest data from Supabase.");
  }, [data.settings, showToast]);

  const handleAuthenticated = useCallback(
    async (user: AuthenticatedUser) => {
      dataVersionRef.current = 0;
      cloudReadyForUserRef.current = null;
      setAuthUser(user);
      setFocusedCell(null);
      setEditingCell(null);
      const scopedLocal = loadStoreFromLocalStorage(user.id);
      setData(scopedLocal);
      setSyncBusy(true);
      const pulled = await pullStoreFromSupabase(scopedLocal.settings);
      setSyncBusy(false);
      if (pulled.ok) {
        cloudReadyForUserRef.current = user.id;
        setData(pulled.data);
        showToast(`Signed in as ${user.label}. Cloud workspace loaded.`);
      } else {
        showToast(`Signed in as ${user.label}. (${pulled.error})`, "error");
      }
    },
    [showToast],
  );

  const handleSignOut = useCallback(async () => {
    if (pushTimerRef.current) window.clearTimeout(pushTimerRef.current);
    await signOutUser();
    dataVersionRef.current = 0;
    cloudReadyForUserRef.current = null;
    setAuthUser(null);
    setFocusedCell(null);
    setEditingCell(null);
    setData(loadStoreFromLocalStorage(null));
    showToast("Signed out. Switched back to local guest view.");
  }, [showToast]);

  const mobileMonthKey = mobileDateIso.slice(0, 7);
  const mobileMonthNote = data.monthNotes[mobileMonthKey] ?? currentMonthNote;

  return (
    <div className="grid-paper flex min-h-dvh w-full flex-col bg-canvas text-ink md:h-dvh md:overflow-hidden">
      {/* Persistent Top Bar */}
      <TopBar
        monthLabel={monthLabel}
        isCurrentMonth={isCurrentMonth}
        theme={theme}
        guideEnabled={guideEnabled}
        supabaseConfigured={isSupabaseConfigured}
        user={authUser}
        onPrevMonth={handlePrevMonth}
        onNextMonth={handleNextMonth}
        onJumpToday={handleJumpToday}
        onOpenTopics={() => {
          setActiveGuideSection("topics");
          setTopicModalOpen(true);
        }}
        onOpenAnalytics={() => {
          setActiveGuideSection("analytics");
          setAnalyticsOpen(true);
        }}
        onOpenAuth={() => {
          setActiveGuideSection("account");
          setAuthDialogOpen(true);
        }}
        onToggleTheme={handleToggleTheme}
        onToggleGuide={handleToggleGuide}
        onGuideSection={setActiveGuideSection}
        onExportMonthCsv={handleExportMonthCsv}
        onExportJsonBackup={handleExportJsonBackup}
        onRestoreJsonFile={handleRestoreJsonFile}
        onOpenSyncDialog={() => setSyncDialogOpen(true)}
        onLoadSampleDemo={handleLoadSampleDemo}
        onClearAllBlank={handleClearAllBlank}
      />

      {/* Live Contextual Section Guide Bar */}
      {guideEnabled && (
        <SectionGuideBar
          sectionId={activeGuideSection}
          onDismiss={handleToggleGuide}
        />
      )}

      {/* Desktop Split-Pane (Locked 32% / 68%, independent internal scroll) */}
      <main className="mono-split-grid hidden min-h-0 flex-1 overflow-hidden md:grid">
        <LeftJournalPane
          monthKey={monthKey}
          days={days}
          customRows={monthCustomRows}
          todayIso={todayIso}
          activeRowIso={activeRowIso}
          jumpNonce={jumpNonce}
          dailyLogs={data.dailyLogs}
          monthNote={currentMonthNote}
          onSelectActiveDay={setActiveRowIso}
          onSaveMoment={handleSaveMoment}
          onSaveMonthNote={handleSaveMonthNote}
          onGuideSection={setActiveGuideSection}
        />
        <TrackingMatrix
          monthKey={monthKey}
          days={days}
          customRows={monthCustomRows}
          showWeightColumn={showWeightColumn}
          todayIso={todayIso}
          activeTopics={activeTopics}
          topicCompletionById={analytics.topicCompletionById}
          dailyLogs={data.dailyLogs}
          topicEntries={data.topicEntries}
          focusedCell={focusedCell}
          activeRowIso={activeRowIso}
          jumpNonce={jumpNonce}
          editingCell={editingCell}
          onFocusCell={setFocusedCell}
          onStartEditing={setEditingCell}
          onSelectActiveDay={setActiveRowIso}
          onCycleBinary={handleCycleBinary}
          onToggleGrace={handleToggleGrace}
          onSetNumeric={handleSetNumeric}
          onSetWeight={handleSetWeight}
          onSetDailyScore={handleSetDailyScore}
          onOpenTopics={() => setTopicModalOpen(true)}
          onAddQuickColumns={handleAddQuickColumns}
          onToggleWeightColumn={handleToggleWeightColumn}
          onAddCustomRows={handleAddCustomRows}
          onRenameCustomRow={handleRenameCustomRow}
          onDeleteCustomRow={handleDeleteCustomRow}
          onDeleteTopic={handleDeleteTopic}
          onHideDayRow={handleHideDayRow}
          hiddenDaysCount={hiddenDaysCount}
          onRestoreHiddenDays={handleRestoreHiddenDays}
          onGuideSection={setActiveGuideSection}
        />
      </main>

      {/* Mobile View (< 768px): Today Card + Matrix + Journal Switcher */}
      <div
        onMouseEnter={() => setActiveGuideSection("mobile")}
        className="flex min-h-0 flex-1 flex-col md:hidden"
      >
        <div className="flex items-center gap-1 border-b border-hairline bg-surface px-3 py-2">
          {(
            [
              { id: "today", label: "Today" },
              { id: "matrix", label: "Matrix" },
              { id: "journal", label: "Journal" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMobileView(tab.id)}
              className={`flex-1 rounded-md py-1.5 text-sm font-medium transition-colors cursor-pointer ${
                mobileView === tab.id
                  ? "bg-accent text-white"
                  : "bg-canvas text-muted-text hover:text-ink"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {mobileView === "today" && (
          <MobileTodayCard
            selectedIso={mobileDateIso}
            todayIso={todayIso}
            topics={data.topics}
            dailyLog={data.dailyLogs[mobileDateIso]}
            topicEntries={data.topicEntries}
            monthNote={mobileMonthNote}
            overallPct={analytics.overallPct}
            currentStreak={analytics.currentStreak}
            onSelectDate={(iso) => {
              setMobileDateIso(iso);
              const mk = iso.slice(0, 7);
              if (mk !== monthKey) setMonthKey(mk);
            }}
            onSaveMoment={handleSaveMoment}
            onSetWeight={handleSetWeight}
            onSetDailyScore={handleSetDailyScore}
            onCycleBinary={handleCycleBinary}
            onToggleGrace={handleToggleGrace}
            onSetNumeric={handleSetNumeric}
            onSaveMonthNote={handleSaveMonthNote}
          />
        )}

        {mobileView === "matrix" && (
          <div className="h-[calc(100dvh-11rem)] min-h-[360px] flex-1 overflow-auto touch-pan-x touch-pan-y">
            <TrackingMatrix
              monthKey={monthKey}
              days={days}
              customRows={monthCustomRows}
              showWeightColumn={showWeightColumn}
              todayIso={todayIso}
              activeTopics={activeTopics}
              topicCompletionById={analytics.topicCompletionById}
              dailyLogs={data.dailyLogs}
              topicEntries={data.topicEntries}
              focusedCell={focusedCell}
              activeRowIso={activeRowIso}
              jumpNonce={jumpNonce}
              editingCell={editingCell}
              onFocusCell={setFocusedCell}
              onStartEditing={setEditingCell}
              onSelectActiveDay={setActiveRowIso}
              onCycleBinary={handleCycleBinary}
              onToggleGrace={handleToggleGrace}
              onSetNumeric={handleSetNumeric}
              onSetWeight={handleSetWeight}
              onSetDailyScore={handleSetDailyScore}
              onOpenTopics={() => setTopicModalOpen(true)}
              onAddQuickColumns={handleAddQuickColumns}
              onToggleWeightColumn={handleToggleWeightColumn}
              onAddCustomRows={handleAddCustomRows}
              onRenameCustomRow={handleRenameCustomRow}
              onDeleteCustomRow={handleDeleteCustomRow}
              onDeleteTopic={handleDeleteTopic}
              onHideDayRow={handleHideDayRow}
              hiddenDaysCount={hiddenDaysCount}
              onRestoreHiddenDays={handleRestoreHiddenDays}
              onGuideSection={setActiveGuideSection}
            />
          </div>
        )}

        {mobileView === "journal" && (
          <div className="h-[calc(100dvh-11rem)] min-h-[360px] flex-1 overflow-y-auto touch-pan-y">
            <LeftJournalPane
              monthKey={monthKey}
              days={days}
              customRows={monthCustomRows}
              todayIso={todayIso}
              activeRowIso={activeRowIso}
              jumpNonce={jumpNonce}
              dailyLogs={data.dailyLogs}
              monthNote={currentMonthNote}
              onSelectActiveDay={setActiveRowIso}
              onSaveMoment={handleSaveMoment}
              onSaveMonthNote={handleSaveMonthNote}
              onGuideSection={setActiveGuideSection}
            />
          </div>
        )}
      </div>

      {/* Pinned Bottom Strip */}
      <BottomStatusStrip
        overallPct={analytics.overallPct}
        currentStreak={analytics.currentStreak}
        bestStreak={analytics.bestStreak}
        lastSyncedAt={data.lastSyncedAt}
        syncSource={data.syncSource}
        insightText={analytics.insightText}
        onOpenSyncDialog={() => setSyncDialogOpen(true)}
        onGuideSection={setActiveGuideSection}
      />

      {/* Modals & Drawers */}
      <TopicManagerDialog
        open={topicModalOpen}
        monthKey={monthKey}
        topics={data.topics}
        onClose={() => setTopicModalOpen(false)}
        onAddTopic={handleAddTopic}
        onUpdateTopic={handleUpdateTopic}
        onReorderTopic={handleReorderTopic}
        onArchiveTopic={handleArchiveTopic}
        onRestoreTopic={handleRestoreTopic}
        onDeleteTopic={handleDeleteTopic}
        onBulkImportTopics={handleBulkImportTopics}
      />

      <AnalyticsDrawer
        open={analyticsOpen}
        data={data}
        monthKey={monthKey}
        todayIso={todayIso}
        onClose={() => setAnalyticsOpen(false)}
        onUpdateTargetWeight={handleUpdateTargetWeight}
      />

      <SyncStatusDialog
        open={syncDialogOpen}
        lastSyncedAt={data.lastSyncedAt}
        syncSource={data.syncSource}
        onClose={() => setSyncDialogOpen(false)}
        onPushSupabase={handlePushSupabase}
        onPullSupabase={handlePullSupabase}
      />

      <AuthDialog
        open={authDialogOpen}
        user={authUser}
        syncBusy={syncBusy}
        onClose={() => setAuthDialogOpen(false)}
        onAuthenticated={handleAuthenticated}
        onSignOut={handleSignOut}
        onPushSupabase={handlePushSupabase}
        onPullSupabase={handlePullSupabase}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-16 right-4 z-50 rounded-md border px-3.5 py-2.5 text-sm font-medium shadow-lg ${
            toast.tone === "error"
              ? "border-danger/40 bg-danger-soft text-danger"
              : "border-hairline-strong bg-surface text-ink"
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
