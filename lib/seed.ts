import type {
  DailyLog,
  EntryStatus,
  HabitStoreData,
  MonthNote,
  Topic,
  TopicEntry,
} from "@/types/habit";
import { makeEntryKey, pad2 } from "@/lib/date";

export const SEED_VERSION = 2;

/**
 * Default tracker state: completely blank so users manually add
 * any number of columns (topics) and custom rows.
 */
export function createEmptyStoreData(): HabitStoreData {
  return {
    version: SEED_VERSION,
    topics: [],
    customRows: [],
    hiddenDays: [],
    dailyLogs: {},
    topicEntries: {},
    monthNotes: {},
    settings: {
      target_weight_kg: 70.0,
      show_weight_column: true,
    },
    lastSyncedAt: null,
    syncSource: "local",
  };
}

const SAMPLE_TOPICS: Topic[] = [
  {
    id: "10000000-0000-4000-8000-000000000001",
    user_id: null,
    name: "Morning Walk",
    category: "Health",
    type: "binary",
    target_value: 1,
    unit: "",
    color: "#0284C7",
    sort_order: 0,
    active_from: "2026-11-01",
    archived_at: null,
  },
  {
    id: "10000000-0000-4000-8000-000000000002",
    user_id: null,
    name: "Strength Training",
    category: "Fitness",
    type: "binary",
    target_value: 1,
    unit: "",
    color: "#0284C7",
    sort_order: 1,
    active_from: "2026-11-01",
    archived_at: null,
  },
  {
    id: "10000000-0000-4000-8000-000000000003",
    user_id: null,
    name: "No Late Screens",
    category: "Sleep",
    type: "binary",
    target_value: 1,
    unit: "",
    color: "#0284C7",
    sort_order: 2,
    active_from: "2026-11-01",
    archived_at: null,
  },
  {
    id: "10000000-0000-4000-8000-000000000004",
    user_id: null,
    name: "Meditation",
    category: "Mind",
    type: "binary",
    target_value: 1,
    unit: "",
    color: "#0284C7",
    sort_order: 3,
    active_from: "2026-11-01",
    archived_at: null,
  },
  {
    id: "10000000-0000-4000-8000-000000000005",
    user_id: null,
    name: "Journal",
    category: "Mind",
    type: "binary",
    target_value: 1,
    unit: "",
    color: "#0284C7",
    sort_order: 4,
    active_from: "2026-11-01",
    archived_at: null,
  },
  {
    id: "10000000-0000-4000-8000-000000000006",
    user_id: null,
    name: "Hydration",
    category: "Health",
    type: "numeric",
    target_value: 2.5,
    unit: "L",
    color: "#059669",
    sort_order: 5,
    active_from: "2026-11-01",
    archived_at: null,
  },
  {
    id: "10000000-0000-4000-8000-000000000007",
    user_id: null,
    name: "Reading",
    category: "Growth",
    type: "numeric",
    target_value: 30,
    unit: "pg",
    color: "#059669",
    sort_order: 6,
    active_from: "2026-11-01",
    archived_at: null,
  },
  {
    id: "10000000-0000-4000-8000-000000000008",
    user_id: null,
    name: "Deep Work",
    category: "Work",
    type: "numeric",
    target_value: 4,
    unit: "hrs",
    color: "#059669",
    sort_order: 7,
    active_from: "2026-11-01",
    archived_at: null,
  },
  {
    id: "10000000-0000-4000-8000-000000000009",
    user_id: null,
    name: "Energy",
    category: "Mind",
    type: "score",
    target_value: 4,
    unit: "/5",
    color: "#059669",
    sort_order: 8,
    active_from: "2026-11-01",
    archived_at: null,
  },
  {
    id: "10000000-0000-4000-8000-000000000010",
    user_id: null,
    name: "Cold Shower",
    category: "Health",
    type: "binary",
    target_value: 1,
    unit: "",
    color: "#9CA3AF",
    sort_order: 9,
    active_from: "2026-11-01",
    archived_at: "2026-11-30",
  },
];

const NOV_MOMENTS: string[] = [
  "Reset desk & mapped out November cadence",
  "Crisp sunrise loop along the lake trail",
  "Shipped Q4 API spec cleanly before noon",
  "Late dinner with Sam — good long catch-up",
  "Quiet rainy evening, finished two chapters",
  "Hit PR on overhead press after warm-up",
  "Slow Saturday coffee & farmers market walk",
  "Prepped meals & cleaned out inbox to zero",
  "Deep 3-hour architecture block, zero Slack",
  "Walked home via bookshop; picked up essays",
  "Mid-month slump; kept things gentle & simple",
  "Great team demo, crisp feedback from design",
  "First chilly wind — broke out wool coat",
  "Long hike on ridge trail with Maya",
  "Grace day: rested sore shoulders, stretched",
  "Cleared old backlog tickets in one sprint",
  "Tried pour-over Ethiopia beans, surprisingly bright",
  "Phone stayed outside bedroom — slept deeply",
  "Drafted year-end review outline on paper",
  "Friday evening ramen & vinyl records",
  "Organized bookshelf and donated 14 books",
  "Sunday lunch at parents' house",
  "Refactored billing tests; zero flaky runs",
  "Brisk fog walk before sunrise",
  "Focused reading night with chamomile tea",
  "Travel day — kept hydration & journal intact",
  "Unplugged afternoon sketch session",
  "Evening strength circuit in garage gym",
  "Reviewed November log; dropped Cold Shower for winter",
  "Wrapped month cleanly, staged December goals",
];

const DEC_MOMENTS: string[] = [
  "Opened December spread with hot coffee",
  "Crisp morning fog along the river path",
  "Shipped onboarding polish ahead of sprint close",
  "Evening mobility work fixed stiff lower back",
  "Quiet snow dusting; read 45 pages by the window",
  "Saturday brunch & winter coat errands",
  "Reset calendar and protected morning focus blocks",
  "Strong deadlift session, steady energy all day",
  "Walked 20 min after lunch despite overcast sky",
  "Good deep-work stretch on design tokens",
  "Late call ran over — chose a calm reset over rush",
  "Long dinner with friends, laughed way too much",
  "Slow Sunday, sourdough bake & afternoon nap",
  "Wrapped code freeze checklist cleanly",
  "Found a quiet corner cafe for deep reading",
  "Mid-month review — momentum feels steady & calm",
  "Clear head today; staying consistent through year-end",
];

const NOV_WEIGHTS: number[] = [
  74.9, 74.8, 74.9, 74.7, 74.6, 74.5, 74.6, 74.5, 74.4, 74.3,
  74.5, 74.4, 74.3, 74.2, 74.1, 74.2, 74.1, 74.0, 73.9, 74.0,
  74.1, 74.0, 73.9, 73.8, 73.7, 73.8, 73.9, 73.7, 73.6, 73.6,
];

const DEC_WEIGHTS: number[] = [
  73.6, 73.5, 73.6, 73.4, 73.4, 73.5, 73.4, 73.3, 73.2, 73.3,
  73.4, 73.3, 73.2, 73.1, 73.2, 73.1, 73.0,
];

const NOV_SCORES: number[] = [
  4, 4, 5, 3, 4, 5, 4, 3, 5, 4,
  2, 4, 3, 5, 3, 4, 4, 5, 4, 3,
  4, 4, 5, 4, 4, 2, 3, 4, 4, 5,
];

const DEC_SCORES: number[] = [
  4, 5, 4, 4, 5, 3, 4, 5, 4, 5,
  2, 3, 4, 5, 4, 4, 5,
];

const NOV_BINARY: Record<string, string> = {
  "10000000-0000-4000-8000-000000000001": "xxxx.xxxxxxxxx-xxxxxxxxxx-xxxx",
  "10000000-0000-4000-8000-000000000002": "x-xx-x-x-xx-x-x-xx-x-x-xx-x-x-",
  "10000000-0000-4000-8000-000000000003": "xxx.xxx.xx.xxx.xxx.xx.xxx.xxxx",
  "10000000-0000-4000-8000-000000000004": "xxxx-xxxx.xxxx.xxxx-xxxx.xxxxx",
  "10000000-0000-4000-8000-000000000005": "xxxxxxxxxx.xxxxxxxxxxxxxx-xxxx",
  "10000000-0000-4000-8000-000000000010": "xxx..xx.x-x..x.xxx..x-x..x.xx.",
};

const DEC_BINARY: Record<string, string> = {
  "10000000-0000-4000-8000-000000000001": "xxxxx-xxxx.xxxxxx",
  "10000000-0000-4000-8000-000000000002": "x-x-x-x-x-x-x-x-x",
  "10000000-0000-4000-8000-000000000003": "xxxx.xxxxx.x.xxxx",
  "10000000-0000-4000-8000-000000000004": "xxxxxxxxxx-xxxxxx",
  "10000000-0000-4000-8000-000000000005": "xxxxxxxxxx-xxxxxx",
};

const NOV_HYDRATION = [
  2.5, 2.7, 2.8, 2.1, 2.5, 3.0, 2.4, 2.5, 2.8, 2.6,
  1.8, 2.5, 2.3, 3.1, 2.2, 2.6, 2.5, 2.9, 2.5, 2.0,
  2.6, 2.5, 2.8, 2.7, 2.6, 1.9, 2.4, 2.6, 2.5, 2.8,
];

const DEC_HYDRATION = [
  2.6, 2.8, 2.5, 2.4, 2.9, 2.2, 2.5, 3.0, 2.6, 2.7,
  1.9, 2.3, 2.6, 2.8, 2.5, 2.7, 2.6,
];

const NOV_READING = [
  32, 30, 40, 15, 45, 30, 35, 20, 30, 38,
  10, 25, 30, 48, 20, 32, 30, 40, 35, 12,
  30, 28, 36, 30, 42, 15, 25, 30, 35, 40,
];

const DEC_READING = [
  35, 30, 28, 32, 45, 20, 30, 34, 25, 38,
  10, 18, 35, 42, 46, 30, 32,
];

const NOV_DEEP_WORK = [
  4.0, 4.5, 5.0, 3.5, 4.0, 4.2, 1.5, 2.0, 5.0, 4.5,
  2.5, 4.0, 3.8, 1.0, 1.5, 4.5, 4.0, 4.8, 4.2, 3.0,
  2.0, 1.0, 5.0, 4.5, 4.0, 2.0, 3.0, 4.0, 2.5, 4.5,
];

const DEC_DEEP_WORK = [
  4.5, 4.8, 4.0, 4.2, 3.5, 1.5, 2.0, 5.0, 4.0, 5.2,
  2.5, 3.0, 1.5, 4.8, 4.2, 4.0, 4.5,
];

const NOV_ENERGY = [
  4, 4, 5, 3, 4, 5, 4, 3, 5, 4,
  2, 4, 3, 5, 3, 4, 4, 5, 4, 3,
  4, 4, 5, 4, 4, 2, 3, 4, 4, 5,
];

const DEC_ENERGY = [
  4, 5, 4, 4, 5, 3, 4, 5, 4, 4,
  2, 3, 4, 5, 4, 4, 5,
];

function statusFromChar(ch: string): EntryStatus {
  if (ch === "x") return "done";
  if (ch === "-") return "skipped";
  return "empty";
}

function buildEntryId(prefix: string, topicIdx: number, day: number): string {
  return `${prefix}000000-0000-4000-8${pad2(topicIdx)}0-0000000000${pad2(day)}`;
}

/**
 * Opt-in sample dataset (Nov & Dec 2026) loaded only if the user explicitly clicks
 * "Load Sample Demo Data" in Export / Backup.
 */
export function createSampleDemoData(): HabitStoreData {
  const dailyLogs: Record<string, DailyLog> = {};
  const topicEntries: Record<string, TopicEntry> = {};

  const pushMonth = (
    monthKey: string,
    daysCount: number,
    idPrefix: string,
    moments: string[],
    weights: number[],
    scores: number[],
    binaryMap: Record<string, string>,
    hydration: number[],
    reading: number[],
    deepWork: number[],
    energy: number[],
  ) => {
    for (let i = 0; i < daysCount; i++) {
      const day = i + 1;
      const iso = `${monthKey}-${pad2(day)}`;
      dailyLogs[iso] = {
        id: `${idPrefix}d00000-0000-4000-8000-0000000000${pad2(day)}`,
        user_id: null,
        log_date: iso,
        moment_text: moments[i] ?? "",
        daily_score: scores[i] ?? null,
        weight_kg: weights[i] ?? null,
      };

      Object.entries(binaryMap).forEach(([topicId, pattern], tIdx) => {
        const ch = pattern[i] ?? ".";
        const status = statusFromChar(ch);
        if (status !== "empty") {
          topicEntries[makeEntryKey(topicId, iso)] = {
            id: buildEntryId(idPrefix, tIdx + 1, day),
            user_id: null,
            topic_id: topicId,
            log_date: iso,
            status,
            numeric_value: null,
          };
        }
      });

      const numericSeeds = [
        { id: "10000000-0000-4000-8000-000000000006", vals: hydration, target: 2.5, tIdx: 6 },
        { id: "10000000-0000-4000-8000-000000000007", vals: reading, target: 30, tIdx: 7 },
        { id: "10000000-0000-4000-8000-000000000008", vals: deepWork, target: 4, tIdx: 8 },
      ];
      for (const ns of numericSeeds) {
        const val = ns.vals[i];
        if (val !== undefined) {
          topicEntries[makeEntryKey(ns.id, iso)] = {
            id: buildEntryId(idPrefix, ns.tIdx, day),
            user_id: null,
            topic_id: ns.id,
            log_date: iso,
            status: val >= ns.target ? "done" : "empty",
            numeric_value: val,
          };
        }
      }

      const energyVal = energy[i];
      if (energyVal !== undefined) {
        const energyId = "10000000-0000-4000-8000-000000000009";
        topicEntries[makeEntryKey(energyId, iso)] = {
          id: buildEntryId(idPrefix, 9, day),
          user_id: null,
          topic_id: energyId,
          log_date: iso,
          status: energyVal >= 4 ? "done" : "empty",
          numeric_value: energyVal,
        };
      }
    }
  };

  pushMonth("2026-11", 30, "20", NOV_MOMENTS, NOV_WEIGHTS, NOV_SCORES, NOV_BINARY, NOV_HYDRATION, NOV_READING, NOV_DEEP_WORK, NOV_ENERGY);
  pushMonth("2026-12", 17, "30", DEC_MOMENTS, DEC_WEIGHTS, DEC_SCORES, DEC_BINARY, DEC_HYDRATION, DEC_READING, DEC_DEEP_WORK, DEC_ENERGY);

  const monthNotes: Record<string, MonthNote> = {
    "2026-11": {
      id: "40000000-0000-4000-8000-000000001101",
      user_id: null,
      month_key: "2026-11",
      biggest_win: "Held Journal & Hydration steady all month despite late travel week; dropped 1.3 kg calmly.",
      slowed_down: "Late screens crept back on Thursdays and cold showers felt draining once temperatures dipped.",
      one_adjustment: "Archive Cold Shower for winter and keep phone on the kitchen charger after 10:30 PM.",
      next_month_note: "Carry the 9 core habits into December. Keep weekend grace days intentional instead of skipping silently. Aim for 72.5–73.0 kg steadiness over holidays.",
    },
    "2026-12": {
      id: "40000000-0000-4000-8000-000000001201",
      user_id: null,
      month_key: "2026-12",
      biggest_win: "Consistent morning walks and deep-work blocks right through code freeze week.",
      slowed_down: "A couple of late calls disrupted screen curfew on Dec 11–12.",
      one_adjustment: "Stage reading book on pillow before dinner so wind-down stays automatic.",
      next_month_note: "January 2027 ideas: add 'Mobility (10 min)' numeric target, bump Reading to 35 pg/day, and run a 2-week caffeine curfew experiment.",
    },
  };

  return {
    version: SEED_VERSION,
    topics: SAMPLE_TOPICS,
    customRows: [],
    hiddenDays: [],
    dailyLogs,
    topicEntries,
    monthNotes,
    settings: {
      target_weight_kg: 72.0,
      show_weight_column: true,
    },
    lastSyncedAt: null,
    syncSource: "local",
  };
}
