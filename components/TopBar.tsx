"use client";

import { useLayoutEffect } from "react";
import {
  BarChart3,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Compass,
  LogIn,
  Moon,
  Plus,
  Sun,
  User,
} from "lucide-react";
import type { GuideSectionId, ThemeMode } from "@/types/habit";
import { THEME_STORAGE_KEY } from "@/lib/storage";
import { ExportBackupMenu } from "@/components/ExportBackupMenu";
import type { AuthenticatedUser } from "@/components/AuthDialog";

interface TopBarProps {
  monthLabel: string;
  isCurrentMonth: boolean;
  theme: ThemeMode;
  guideEnabled: boolean;
  supabaseConfigured: boolean;
  user: AuthenticatedUser | null;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onJumpToday: () => void;
  onOpenTopics: () => void;
  onOpenAnalytics: () => void;
  onOpenAuth: () => void;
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
  user,
  onPrevMonth,
  onNextMonth,
  onJumpToday,
  onOpenTopics,
  onOpenAnalytics,
  onOpenAuth,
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
    <header className="flex h-auto min-h-14 shrink-0 flex-wrap items-center justify-between gap-2.5 border-b border-hairline bg-surface px-3.5 py-2 md:h-14 md:flex-nowrap md:px-4 md:py-0">
      {/* Left: Brand Title */}
      <div className="flex min-w-0 items-center gap-2.5">
        <span
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded border border-accent/40 bg-accent-soft font-mono text-sm font-bold text-accent-text"
          aria-hidden="true"
        >
          M
        </span>
        <h1 className="truncate text-base font-semibold tracking-tight text-ink">
          MONO <span className="text-accent">{"//"}</span> Habit &amp; Life OS
        </h1>
      </div>

      {/* Center: Month Heading + Today */}
      <nav
        aria-label="Month navigation"
        className="order-3 flex w-full items-center justify-between gap-2 border-t border-hairline pt-2 md:order-2 md:w-auto md:justify-center md:border-t-0 md:pt-0"
      >
        <div className="inline-flex items-center rounded-md border border-hairline bg-canvas">
          <button
            type="button"
            onClick={onPrevMonth}
            aria-label="Previous month"
            className="inline-flex h-9 w-9 items-center justify-center rounded-l-md text-muted-text transition-colors hover:bg-surface-hover hover:text-ink cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <span
            className="min-w-[126px] border-x border-hairline px-3 text-center text-xl font-bold leading-none tracking-tight text-ink tabular-nums"
            aria-live="polite"
          >
            {monthLabel}
          </span>
          <button
            type="button"
            onClick={onNextMonth}
            aria-label="Next month"
            className="inline-flex h-9 w-9 items-center justify-center rounded-r-md text-muted-text transition-colors hover:bg-surface-hover hover:text-ink cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          onClick={onJumpToday}
          className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-3 text-sm font-semibold transition-colors cursor-pointer ${
            isCurrentMonth
              ? "border-accent/40 bg-accent-soft text-accent-text hover:opacity-90"
              : "border-hairline bg-surface text-ink hover:bg-surface-hover"
          }`}
        >
          <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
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
          className="inline-flex h-9 items-center gap-1.5 rounded-md border border-hairline bg-surface px-3 text-sm font-medium text-ink transition-colors hover:bg-surface-hover cursor-pointer"
        >
          <Plus className="h-4 w-4 text-accent-text" aria-hidden="true" />
          <span className="hidden sm:inline">Topic / CSV</span>
          <span className="sm:hidden">Topics</span>
        </button>

        <button
          type="button"
          onClick={onOpenAnalytics}
          onMouseEnter={() => onGuideSection("analytics")}
          onFocus={() => onGuideSection("analytics")}
          className="inline-flex h-9 items-center gap-1.5 rounded-md border border-hairline bg-surface px-3 text-sm font-medium text-ink transition-colors hover:bg-surface-hover cursor-pointer"
        >
          <BarChart3 className="h-4 w-4 text-sage-text" aria-hidden="true" />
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

        {/* Account / Google Login Button */}
        <button
          type="button"
          onClick={onOpenAuth}
          onMouseEnter={() => onGuideSection("account")}
          onFocus={() => onGuideSection("account")}
          className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-3 text-sm font-medium transition-colors cursor-pointer ${
            user
              ? "border-sage/45 bg-sage-soft text-sage-text hover:opacity-90"
              : "border-accent/40 bg-accent-soft text-accent-text hover:opacity-90"
          }`}
        >
          {user ? (
            <>
              <User className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden max-w-[110px] truncate sm:inline">
                {user.label}
              </span>
            </>
          ) : (
            <>
              <LogIn className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Sign In</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={onToggleGuide}
          aria-pressed={guideEnabled}
          aria-label={guideEnabled ? "Hide section guide" : "Show section guide"}
          title="Toggle live section guide bar"
          className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-2.5 text-sm font-medium transition-colors cursor-pointer ${
            guideEnabled
              ? "border-accent/50 bg-accent-soft text-accent-text"
              : "border-hairline bg-surface text-muted-text hover:bg-surface-hover hover:text-ink"
          }`}
        >
          <Compass className="h-4 w-4" aria-hidden="true" />
          <span className="hidden xl:inline">Guide</span>
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          title={theme === "dark" ? "Crisp Linen (Light)" : "Obsidian Black (Dark)"}
          className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-hairline bg-surface text-ink transition-colors hover:bg-surface-hover cursor-pointer"
        >
          {theme === "dark" ? (
            <Sun className="h-4 w-4 text-accent" aria-hidden="true" />
          ) : (
            <Moon className="h-4 w-4 text-muted-text" aria-hidden="true" />
          )}
        </button>
      </div>
    </header>
  );
}
