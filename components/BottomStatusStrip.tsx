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
  const radius = 10;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, overallPct));
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  return (
    <footer
      onMouseEnter={() => onGuideSection("status")}
      className="flex h-11 shrink-0 items-center justify-between gap-3 border-t border-hairline bg-surface px-3 md:px-4"
    >
      {/* Left metrics cluster */}
      <div className="flex min-w-0 items-center gap-3 md:gap-4">
        {/* Mini Completion Donut/Ring */}
        <div className="flex items-center gap-2 shrink-0">
          <svg
            width={26}
            height={26}
            viewBox="0 0 26 26"
            className="block -rotate-90"
            aria-hidden="true"
          >
            <circle
              cx={13}
              cy={13}
              r={radius}
              fill="none"
              stroke="var(--border-strong)"
              strokeWidth={2.75}
            />
            <circle
              cx={13}
              cy={13}
              r={radius}
              fill="none"
              stroke="var(--accent)"
              strokeWidth={2.75}
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              className="transition-[stroke-dashoffset] duration-300"
            />
          </svg>
          <div className="leading-tight">
            <div className="font-mono text-xs font-bold text-ink tabular-nums">
              {clamped}%
            </div>
            <div className="hidden text-[9.5px] font-mono uppercase tracking-wider text-muted-subtle sm:block">
              Month
            </div>
          </div>
        </div>

        <div className="h-5 w-px bg-hairline shrink-0" aria-hidden="true" />

        {/* Current Streak */}
        <div className="flex items-center gap-1.5 shrink-0" title="Grace days preserve your streak">
          <Flame className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
          <span className="font-mono text-xs font-semibold text-ink tabular-nums">
            {currentStreak}d
          </span>
          <span className="hidden text-[10px] font-mono uppercase tracking-wider text-muted-subtle sm:inline">
            Streak
          </span>
        </div>

        {/* Best Streak */}
        <div className="hidden items-center gap-1.5 shrink-0 sm:flex">
          <Trophy className="h-3.5 w-3.5 text-sage" aria-hidden="true" />
          <span className="font-mono text-xs font-semibold text-ink tabular-nums">
            {bestStreak}d
          </span>
          <span className="text-[10px] font-mono uppercase tracking-wider text-muted-subtle">
            Best
          </span>
        </div>

        <div className="hidden h-5 w-px bg-hairline shrink-0 md:block" aria-hidden="true" />

        {/* Auto-generated Insight */}
        <p
          className="hidden min-w-0 truncate font-mono text-[11px] text-muted-text md:block"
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
        <div className="hidden items-center gap-2 font-mono text-[10px] text-muted-subtle xl:flex">
          <span>
            <kbd className="rounded border border-hairline bg-canvas px-1 py-0.5 text-[9.5px] text-ink">
              T
            </kbd>{" "}
            Today
          </span>
          <span>
            <kbd className="rounded border border-hairline bg-canvas px-1 py-0.5 text-[9.5px] text-ink">
              ↑↓←→
            </kbd>{" "}
            Move
          </span>
          <span>
            <kbd className="rounded border border-hairline bg-canvas px-1 py-0.5 text-[9.5px] text-ink">
              Space
            </kbd>{" "}
            Cycle
          </span>
          <span>
            <kbd className="rounded border border-hairline bg-canvas px-1 py-0.5 text-[9.5px] text-ink">
              S
            </kbd>{" "}
            Grace
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenSyncDialog}
          className="inline-flex items-center gap-1.5 rounded-md border border-hairline bg-canvas/80 px-2 py-1 font-mono text-[10.5px] text-muted-text transition-colors hover:bg-surface-hover hover:text-ink cursor-pointer"
        >
          {syncSource === "supabase" ? (
            <Cloud className="h-3 w-3 text-sage" aria-hidden="true" />
          ) : (
            <HardDrive className="h-3 w-3 text-accent" aria-hidden="true" />
          )}
          <span className="h-1.5 w-1.5 rounded-full bg-sage" aria-hidden="true" />
          <span className="tabular-nums">
            {syncSource === "supabase" ? "Cloud" : "Local"} ·{" "}
            {lastSyncedAt ? formatTimeShort(lastSyncedAt) : "Ready"}
          </span>
        </button>
      </div>
    </footer>
  );
}
