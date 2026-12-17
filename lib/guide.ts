import type { GuideSectionId } from "@/types/habit";

export interface SectionGuideInfo {
  id: GuideSectionId;
  title: string;
  purpose: string;
  howTo: string;
}

export const SECTION_GUIDES: Record<GuideSectionId, SectionGuideInfo> = {
  overview: {
    id: "overview",
    title: "Workspace Guide",
    purpose:
      "Start with a blank tracker and build it your way — add any number of columns (habits/metrics) and extra rows.",
    howTo:
      "Hover or click into any section (Journal, Matrix, Weight, Columns, Dot Plot, Analytics) to see what it does here.",
  },
  moments: {
    id: "moments",
    title: "Memorable Moments",
    purpose:
      "A daily one-line journal for Days 1–31 to capture the highlight or memory of each day.",
    howTo:
      "Click any day line and type. Press Enter to save and jump to the next day, or click away to auto-save.",
  },
  reflection: {
    id: "reflection",
    title: "Monthly Reflection",
    purpose:
      "Three short end-of-month prompts: Biggest Win, What Slowed Me Down, and One Adjustment.",
    howTo:
      "Fill in anytime during or at the end of the month. Everything saves automatically to your browser.",
  },
  staging: {
    id: "staging",
    title: "Next Month Staging Note",
    purpose:
      "A scratchpad for habits to add, remove, adjust, or experiments to try next month.",
    howTo:
      "Use this space while reviewing the current month so next month starts clear and intentional.",
  },
  matrix: {
    id: "matrix",
    title: "Tracking Matrix",
    purpose:
      "Your customizable spreadsheet grid for daily habits, numeric goals, ratings, weight, and custom rows.",
    howTo:
      "Use arrow keys to move, Space/Enter to toggle or edit cells, S for a Grace Day (–), and T to jump to Today.",
  },
  weight: {
    id: "weight",
    title: "Weight (kg) Column",
    purpose:
      "Logs daily body weight in kilograms and plots it against your target weight line in Analytics.",
    howTo:
      "Click any cell to enter a number (e.g., 73.2) and press Enter to save. Hide/show it anytime in + Column.",
  },
  columns: {
    id: "columns",
    title: "Habit & Metric Columns",
    purpose:
      "Add or delete custom columns — Binary (Y/N), Numeric Target (L, hrs, pg), or Rating Scale (0–5).",
    howTo:
      "Click Add Column to create 1 or N columns. Right-click any column header or cell to delete that column.",
  },
  dotplot: {
    id: "dotplot",
    title: "Daily Score (0–5) Dot Plot",
    purpose:
      "Visualizes overall day quality, mood, or energy as a connected vertical line graph down the month.",
    howTo:
      "Click a number dot (0–5) on any row to plot it; click the same dot again to clear. Use keys 0–5 when focused.",
  },
  custom_rows: {
    id: "custom_rows",
    title: "Rows (Add & Delete)",
    purpose:
      "Add unlimited extra rows beyond Days 1–31, or right-click any custom row or day row to delete it.",
    howTo:
      "Use Add Rows below to add 1 or N rows. Right-click a row to delete it; removed day rows can be restored anytime.",
  },
  topics: {
    id: "topics",
    title: "Topic Manager & CSV Import",
    purpose:
      "Manage all columns in one place: add single or N columns, rename, reorder, archive safely, delete, or import CSV.",
    howTo:
      "Archiving sets an archived date so past months keep their historical columns unchanged.",
  },
  analytics: {
    id: "analytics",
    title: "Live Analytics Drawer",
    purpose:
      "Shows real-time charts recalculated on every edit: completion donut, weekly bars, leaderboard, trends, and yearly heatmap.",
    howTo:
      "Switch between To Date and Full Month to compare progress, and set your Target Weight (kg) directly inside the trend card.",
  },
  backup: {
    id: "backup",
    title: "Export / Backup & Demo Data",
    purpose:
      "Export this month as CSV, download or restore full JSON backups, configure Supabase cloud sync, load sample demo data, or clear to blank.",
    howTo:
      "Download a JSON backup regularly if you run strictly in local-first browser storage.",
  },
  account: {
    id: "account",
    title: "Multi-User Account & Sync",
    purpose:
      "Sign in or create an account with a User ID (or email) and password so every user gets their own private, cloud-synced workspace.",
    howTo:
      "Edits auto-sync to Supabase when signed in. Sign out anytime to let another user log in on the same device.",
  },
  status: {
    id: "status",
    title: "Status & Streak Strip",
    purpose:
      "Tracks monthly completion %, Current Streak, Best Streak (grace days preserve streaks!), top/focus insight, and last save time.",
    howTo:
      "Click the Local/Cloud pill on the right to open Supabase sync status and setup instructions.",
  },
  mobile: {
    id: "mobile",
    title: "Today Only Quick-Log",
    purpose:
      "Focused single-day card designed for fast logging on phones — moment, weight, daily score, and all active columns.",
    howTo:
      "Use the < and > arrows at the top to switch days, and tap + Topics to add columns.",
  },
};
