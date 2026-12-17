"use client";

import { Flame, Trophy, Cloud, HardDrive } from "lucide-react";
import type { GuideSectionId } from "@/types/habit";
import { formatTimeShort } from "@/lib/date";
import { SectionHelpTip } from "@/components/SectionHelpTip";

interface BottomStatusStripProps {
  overallPct: number;
  currentStreak: number;
  bestStreak: number;
  lastSyncedAt: string | null;
  syncSource: "local" | "supabase";
  insightText: string;
  onOpenSyncDialog: () => void;
  onGuideSection: (id: GuideSectionId) => void;
}

export function BottomStatusStrip({
  overallPct,
  currentStreak,
  bestStreak,
  lastSyncedAt,
  syncSource,
  insightText,
  onOpenSyncDialog,
  onGuideSection,
}: BottomStatusStripProps) {
  const radius = 11;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, overallPct));
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  return (
    <footer
      onMouseEnter={() => onGuideSection("status")}
      className="flex h-12 shrink-0 items-center justify-between gap-3 border-t border-hairline bg-surface px-3.5 md:px-4"
    >
      {/* Left metrics cluster */}
      <div className="flex min-w-0 items-center gap-3 md:gap-4">
        {/* Mini Completion Donut/Ring */}
        <div className="flex shrink-0 items-center gap-2">
          <svg
            width={28}
            height={28}
            viewBox="0 0 28 28"
            className="block -rotate-90"
            aria-hidden="true"
          >
            <circle
              cx={14}
              cy={14}
              r={radius}
              fill="none"
              stroke="var(--border-strong)"
              strokeWidth={3}
            />
            <circle
              cx={14}
              cy={14}
              r={radius}
              fill="none"
              stroke="var(--accent)"
              strokeWidth={3}
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              className="transition-[stroke-dashoffset] duration-300"
            />
          </svg>
          <div className="leading-none">
            <div className="font-mono text-xl font-bold text-ink tabular-nums sm:text-2xl">
              {clamped}%
            </div>
          </div>
        </div>

        <div className="h-5 w-px shrink-0 bg-hairline" aria-hidden="true" />

        {/* Current Streak */}
        <div
          className="flex shrink-0 items-center gap-1.5"
          title="Grace days preserve your streak"
        >
          <Flame className="h-4 w-4 text-accent" aria-hidden="true" />
          <span className="font-mono text-xl font-bold leading-none text-ink tabular-nums sm:text-2xl">
            {currentStreak}d
          </span>
          <span className="hidden text-xs font-medium text-muted-subtle sm:inline">
            Streak
          </span>
        </div>

        {/* Best Streak */}
        <div className="hidden shrink-0 items-center gap-1.5 sm:flex">
          <Trophy className="h-4 w-4 text-sage" aria-hidden="true" />
          <span className="font-mono text-xl font-bold leading-none text-ink tabular-nums sm:text-2xl">
            {bestStreak}d
          </span>
          <span className="text-xs font-medium text-muted-subtle">Best</span>
        </div>

        <div className="hidden h-5 w-px shrink-0 bg-hairline md:block" aria-hidden="true" />

        {/* Auto-generated Insight */}
        <p
          className="hidden min-w-0 truncate text-[13px] text-muted-text md:block"
          title={insightText}
        >
          {insightText}
        </p>
        <SectionHelpTip
          sectionId="status"
          onInspect={onGuideSection}
          className="hidden md:inline-flex"
        />
      </div>

      {/* Right cluster: Shortcuts hint + Last Synced */}
      <div className="flex shrink-0 items-center gap-3">
        <div className="hidden items-center gap-2 text-xs text-muted-subtle xl:flex">
          <span>
            <kbd className="rounded border border-hairline bg-canvas px-1.5 py-0.5 font-mono text-[11px] font-medium text-ink">
              T
            </kbd>{" "}
            Today
          </span>
          <span>
            <kbd className="rounded border border-hairline bg-canvas px-1.5 py-0.5 font-mono text-[11px] font-medium text-ink">
              ↑↓←→
            </kbd>{" "}
            Move
          </span>
          <span>
            <kbd className="rounded border border-hairline bg-canvas px-1.5 py-0.5 font-mono text-[11px] font-medium text-ink">
              Space
            </kbd>{" "}
            Cycle
          </span>
          <span>
            <kbd className="rounded border border-hairline bg-canvas px-1.5 py-0.5 font-mono text-[11px] font-medium text-ink">
              S
            </kbd>{" "}
            Grace
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenSyncDialog}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-hairline bg-canvas px-2.5 font-mono text-xs font-medium text-muted-text transition-colors hover:bg-surface-hover hover:text-ink cursor-pointer tabular-nums"
        >
          {syncSource === "supabase" ? (
            <Cloud className="h-3.5 w-3.5 text-sage" aria-hidden="true" />
          ) : (
            <HardDrive className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
          )}
          <span className="h-1.5 w-1.5 rounded-full bg-sage" aria-hidden="true" />
          <span>
            {syncSource === "supabase" ? "Cloud" : "Local"} ·{" "}
            {lastSyncedAt ? formatTimeShort(lastSyncedAt) : "Ready"}
          </span>
        </button>
      </div>
    </footer>
  );
}
