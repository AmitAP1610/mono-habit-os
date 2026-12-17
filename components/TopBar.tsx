"use client";

import { useLayoutEffect } from "react";
import {
  BarChart3,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Compass,
  Moon,
  Plus,
  Sun,
} from "lucide-react";
import type { GuideSectionId, ThemeMode } from "@/types/habit";
import { THEME_STORAGE_KEY } from "@/lib/storage";
import { ExportBackupMenu } from "@/components/ExportBackupMenu";

interface TopBarProps {
  monthLabel: string;
  isCurrentMonth: boolean;
  theme: ThemeMode;
  guideEnabled: boolean;
  supabaseConfigured: boolean;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onJumpToday: () => void;
  onOpenTopics: () => void;
  onOpenAnalytics: () => void;
  onToggleTheme: () => void;
  onToggleGuide: () => void;
  onGuideSection: (id: GuideSectionId) => void;
  onExportMonthCsv: () => void;
  onExportJsonBackup: () => void;
  onRestoreJsonFile: (file: File) => void;
  onOpenSyncDialog: () => void;
  onLoadSampleDemo: () => void;
  onClearAllBlank: () => void;
}

export function TopBar({
  monthLabel,
  isCurrentMonth,
  theme,
  guideEnabled,
  supabaseConfigured,
  onPrevMonth,
  onNextMonth,
  onJumpToday,
  onOpenTopics,
  onOpenAnalytics,
  onToggleTheme,
  onToggleGuide,
  onGuideSection,
  onExportMonthCsv,
  onExportJsonBackup,
  onRestoreJsonFile,
  onOpenSyncDialog,
  onLoadSampleDemo,
  onClearAllBlank,
}: TopBarProps) {
  // Keep <html> data-theme and <meta name="color-scheme"> in sync (incl. React StrictMode dev remount)
  useLayoutEffect(() => {
    const saved = (() => {
      try {
        const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
        return raw === "dark" || raw === "light" ? raw : theme;
      } catch {
        return theme;
      }
    })();
    document.documentElement.setAttribute("data-theme", saved);
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) meta.setAttribute("content", saved);
  }, [theme]);

  return (
    <header className="flex h-auto min-h-12 shrink-0 flex-wrap items-center justify-between gap-2 border-b border-hairline bg-surface px-3 py-1.5 md:h-12 md:flex-nowrap md:px-4 md:py-0">
      {/* Left: Brand */}
      <div className="flex min-w-0 items-center gap-2.5">
        <span
          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded border border-accent/40 bg-accent-soft font-mono text-[11px] font-bold text-accent-text"
          aria-hidden="true"
        >
          M
        </span>
        <h1 className="truncate font-mono text-xs font-semibold tracking-tight text-ink sm:text-[13px]">
          MONO <span className="text-accent">{"//"}</span> Habit &amp; Life OS
        </h1>
      </div>

      {/* Center: Month Switcher + Today (desktop inline, wraps cleanly on mobile) */}
      <nav
        aria-label="Month navigation"
        className="order-3 flex w-full items-center justify-between gap-1.5 border-t border-hairline pt-1.5 md:order-2 md:w-auto md:justify-center md:border-t-0 md:pt-0"
      >
        <div className="inline-flex items-center rounded-md border border-hairline bg-canvas/70">
          <button
            type="button"
            onClick={onPrevMonth}
            aria-label="Previous month"
            className="inline-flex h-7 w-7 items-center justify-center rounded-l-md text-muted-text transition-colors hover:bg-surface-hover hover:text-ink cursor-pointer"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <span
            className="min-w-[126px] border-x border-hairline px-2.5 text-center font-mono text-xs font-semibold text-ink tabular-nums"
            aria-live="polite"
          >
            {monthLabel}
          </span>
          <button
            type="button"
            onClick={onNextMonth}
            aria-label="Next month"
            className="inline-flex h-7 w-7 items-center justify-center rounded-r-md text-muted-text transition-colors hover:bg-surface-hover hover:text-ink cursor-pointer"
          >
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          onClick={onJumpToday}
          className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-xs font-medium transition-colors cursor-pointer ${
            isCurrentMonth
              ? "border-accent/40 bg-accent-soft text-accent-text hover:opacity-90"
              : "border-hairline bg-surface text-ink hover:bg-surface-hover"
          }`}
        >
          <CalendarDays className="h-3 w-3" aria-hidden="true" />
          <span>Today</span>
        </button>
      </nav>

      {/* Right: Actions */}
      <div className="order-2 flex items-center gap-1.5 md:order-3">
        <button
          type="button"
          onClick={onOpenTopics}
          onMouseEnter={() => onGuideSection("topics")}
          onFocus={() => onGuideSection("topics")}
          className="inline-flex h-8 items-center gap-1 rounded-md border border-hairline bg-surface px-2.5 text-xs font-medium text-ink transition-colors hover:bg-surface-hover cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5 text-accent-text" aria-hidden="true" />
          <span className="hidden sm:inline">Topic / CSV</span>
          <span className="sm:hidden">Topics</span>
        </button>

        <button
          type="button"
          onClick={onOpenAnalytics}
          onMouseEnter={() => onGuideSection("analytics")}
          onFocus={() => onGuideSection("analytics")}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-hairline bg-surface px-2.5 text-xs font-medium text-ink transition-colors hover:bg-surface-hover cursor-pointer"
        >
          <BarChart3 className="h-3.5 w-3.5 text-sage-text" aria-hidden="true" />
          <span className="hidden sm:inline">Analytics</span>
        </button>

        <div
          onMouseEnter={() => onGuideSection("backup")}
          onFocus={() => onGuideSection("backup")}
        >
          <ExportBackupMenu
            monthLabel={monthLabel}
            supabaseConfigured={supabaseConfigured}
            onExportMonthCsv={onExportMonthCsv}
            onExportJsonBackup={onExportJsonBackup}
            onRestoreJsonFile={onRestoreJsonFile}
            onOpenSyncDialog={onOpenSyncDialog}
            onLoadSampleDemo={onLoadSampleDemo}
            onClearAllBlank={onClearAllBlank}
          />
        </div>

        <button
          type="button"
          onClick={onToggleGuide}
          aria-pressed={guideEnabled}
          aria-label={guideEnabled ? "Hide section guide" : "Show section guide"}
          title="Toggle live section guide bar"
          className={`inline-flex h-8 items-center gap-1 rounded-md border px-2 text-xs font-medium transition-colors cursor-pointer ${
            guideEnabled
              ? "border-accent/50 bg-accent-soft text-accent-text"
              : "border-hairline bg-surface text-muted-text hover:bg-surface-hover hover:text-ink"
          }`}
        >
          <Compass className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden xl:inline">Guide</span>
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          title={theme === "dark" ? "Crisp Linen (Light)" : "Midnight Slate (Dark)"}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-hairline bg-surface text-ink transition-colors hover:bg-surface-hover cursor-pointer"
        >
          {theme === "dark" ? (
            <Sun className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
          ) : (
            <Moon className="h-3.5 w-3.5 text-muted-text" aria-hidden="true" />
          )}
        </button>
      </div>
    </header>
  );
}
