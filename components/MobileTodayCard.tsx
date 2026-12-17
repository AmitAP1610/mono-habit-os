"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, Minus, Plus } from "lucide-react";
import type {
  DailyLog,
  MonthNote,
  Topic,
  TopicEntry,
} from "@/types/habit";
import {
  formatReadableDate,
  isTopicActiveOnDate,
  makeEntryKey,
  shiftIsoDate,
} from "@/lib/date";

interface MobileTodayCardProps {
  selectedIso: string;
  todayIso: string;
  topics: Topic[];
  dailyLog: DailyLog | undefined;
  topicEntries: Record<string, TopicEntry>;
  monthNote: MonthNote;
  overallPct: number;
  currentStreak: number;
  onSelectDate: (iso: string) => void;
  onSaveMoment: (iso: string, text: string) => void;
  onSetWeight: (iso: string, weight: number | null) => void;
  onSetDailyScore: (iso: string, score: number | null) => void;
  onCycleBinary: (topicId: string, iso: string) => void;
  onToggleGrace: (topicId: string, iso: string) => void;
  onSetNumeric: (topicId: string, iso: string, value: number | null) => void;
  onSaveMonthNote: (patch: Partial<Pick<MonthNote, "biggest_win" | "slowed_down" | "one_adjustment" | "next_month_note">>) => void;
}

export function MobileTodayCard({
  selectedIso,
  todayIso,
  topics,
  dailyLog,
  topicEntries,
  monthNote,
  overallPct,
  currentStreak,
  onSelectDate,
  onSaveMoment,
  onSetWeight,
  onSetDailyScore,
  onCycleBinary,
  onToggleGrace,
  onSetNumeric,
  onSaveMonthNote,
}: MobileTodayCardProps) {
  const [showNotes, setShowNotes] = useState(false);
  const activeTodayTopics = topics
    .filter((t) => isTopicActiveOnDate(t, selectedIso))
    .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));

  const isToday = selectedIso === todayIso;
  const score = dailyLog?.daily_score ?? null;

  return (
    <main className="grid-paper journal-scroll flex-1 overflow-y-auto p-3 pb-6">
      <div className="mx-auto max-w-md rounded-xl border border-hairline bg-surface shadow-xs overflow-hidden">
        {/* Card Header: Day Switcher */}
        <div className="flex items-center justify-between border-b border-hairline bg-surface-subtle/70 px-3 py-2.5">
          <button
            type="button"
            onClick={() => onSelectDate(shiftIsoDate(selectedIso, -1))}
            aria-label="Previous day"
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-hairline bg-surface text-ink cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>

          <div className="text-center">
            <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-accent-text">
              {isToday ? "Today Only · Quick Log" : "Day Quick Log"}
            </div>
            <div className="font-mono text-xs font-semibold text-ink">
              {formatReadableDate(selectedIso)}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onSelectDate(shiftIsoDate(selectedIso, 1))}
            aria-label="Next day"
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-hairline bg-surface text-ink cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Mini Month Progress Strip */}
        <div className="flex items-center justify-between border-b border-hairline px-4 py-2 font-mono text-[11px] tabular-nums">
          <span className="text-muted-text">
            Month <strong className="text-ink">{overallPct}%</strong>
          </span>
          <span className="text-muted-text">
            Streak <strong className="text-accent-text">{currentStreak}d</strong>
          </span>
          {!isToday && (
            <button
              type="button"
              onClick={() => onSelectDate(todayIso)}
              className="rounded border border-accent/40 bg-accent-soft px-2 py-0.5 text-[10.5px] font-semibold text-accent-text cursor-pointer"
            >
              Jump Today
            </button>
          )}
        </div>

        <div className="space-y-4 p-4">
          {/* Memorable Moment */}
          <div>
            <label
              htmlFor="mobile-moment"
              className="mb-1 block font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-text"
            >
              Memorable Moment
            </label>
            <input
              id="mobile-moment"
              type="text"
              value={dailyLog?.moment_text ?? ""}
              onChange={(e) => onSaveMoment(selectedIso, e.target.value)}
              placeholder="One line worth remembering…"
              className="w-full rounded-md border border-hairline bg-canvas px-3 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:bg-surface focus:outline-none"
            />
          </div>

          {/* Weight + Daily Score */}
          <div className="grid grid-cols-[100px_1fr] gap-3">
            <div>
              <label
                htmlFor="mobile-weight"
                className="mb-1 block font-mono text-[10px] font-semibold uppercase tracking-wider text-sage-text"
              >
                Weight (kg)
              </label>
              <input
                id="mobile-weight"
                type="number"
                step="0.1"
                value={dailyLog?.weight_kg ?? ""}
                onChange={(e) => {
                  const v = e.target.value.trim();
                  if (v === "") onSetWeight(selectedIso, null);
                  else {
                    const n = Number.parseFloat(v);
                    if (!Number.isNaN(n)) onSetWeight(selectedIso, n);
                  }
                }}
                placeholder="73.0"
                className="no-spinners h-11 w-full rounded-md border border-hairline bg-canvas px-2 text-center font-mono text-sm font-semibold text-sage-text tabular-nums focus:border-sage focus:bg-surface focus:outline-none"
              />
            </div>

            <div>
              <span className="mb-1 block font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-text">
                Daily Score (0–5)
              </span>
              <div className="grid grid-cols-6 gap-1">
                {[0, 1, 2, 3, 4, 5].map((n) => {
                  const active = score === n;
                  return (
                    <button
                      key={n}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onSetDailyScore(selectedIso, active ? null : n)}
                      className={`h-11 rounded-md border font-mono text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                        active
                          ? "border-sage bg-sage text-white"
                          : "border-hairline bg-canvas text-ink hover:bg-surface-hover"
                      }`}
                    >
                      {n}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Habits & Topics List */}
          <div className="space-y-2 pt-1">
            <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-text">
              Daily Habits ({activeTodayTopics.length})
            </div>

            {activeTodayTopics.length === 0 && (
              <div className="rounded-lg border border-dashed border-hairline-strong bg-canvas/60 p-4 text-center text-xs text-muted-text">
                Blank tracker — tap <strong className="font-mono text-accent-text">+ Topics</strong> in the top bar to add your own habits or metrics.
              </div>
            )}

            {activeTodayTopics.map((topic) => {
              const entry = topicEntries[makeEntryKey(topic.id, selectedIso)];
              const status = entry?.status ?? "empty";
              const numVal = entry?.numeric_value ?? null;

              if (topic.type === "binary") {
                return (
                  <button
                    key={topic.id}
                    type="button"
                    onClick={() => onCycleBinary(topic.id, selectedIso)}
                    className={`flex min-h-[48px] w-full items-center justify-between rounded-lg border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                      status === "done"
                        ? "border-accent/50 bg-accent-soft/75"
                        : status === "skipped"
                          ? "border-hairline-strong bg-surface-subtle"
                          : "border-hairline bg-canvas/70 hover:bg-surface-hover"
                    }`}
                  >
                    <div>
                      <div className="text-sm font-medium text-ink">{topic.name}</div>
                      <div className="font-mono text-[10px] text-muted-subtle">
                        {topic.category} · Tap: Done → Grace → Clear
                      </div>
                    </div>
                    <span
                      className={`inline-flex h-8 w-8 items-center justify-center rounded-md border font-mono text-sm font-bold ${
                        status === "done"
                          ? "border-accent bg-accent text-white"
                          : status === "skipped"
                            ? "border-muted bg-surface text-muted"
                            : "border-hairline-strong bg-surface text-transparent"
                      }`}
                    >
                      {status === "done" ? "X" : status === "skipped" ? "–" : "·"}
                    </span>
                  </button>
                );
              }

              if (topic.type === "score") {
                return (
                  <div
                    key={topic.id}
                    className="rounded-lg border border-hairline bg-canvas/70 p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-sm font-medium text-ink">{topic.name}</div>
                        <div className="font-mono text-[10px] text-muted-subtle">
                          Goal {topic.target_value}/5
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onToggleGrace(topic.id, selectedIso)}
                        className={`rounded border px-2 py-1 font-mono text-[10.5px] cursor-pointer ${
                          status === "skipped"
                            ? "border-muted bg-surface-subtle font-semibold text-ink"
                            : "border-hairline bg-surface text-muted-subtle"
                        }`}
                      >
                        {status === "skipped" ? "Grace –" : "Grace"}
                      </button>
                    </div>
                    <div className="grid grid-cols-6 gap-1">
                      {[0, 1, 2, 3, 4, 5].map((n) => {
                        const active = status !== "skipped" && numVal === n;
                        return (
                          <button
                            key={n}
                            type="button"
                            onClick={() =>
                              onSetNumeric(topic.id, selectedIso, active ? null : n)
                            }
                            className={`h-9 rounded border font-mono text-xs font-semibold tabular-nums cursor-pointer ${
                              active
                                ? "border-sage bg-sage text-white"
                                : "border-hairline bg-surface text-ink"
                            }`}
                          >
                            {n}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              }

              // Numeric Target
              const step = topic.target_value <= 5 ? 0.5 : 5;
              const pct =
                numVal !== null && topic.target_value > 0
                  ? Math.min(100, Math.round((numVal / topic.target_value) * 100))
                  : 0;
              return (
                <div
                  key={topic.id}
                  className="rounded-lg border border-hairline bg-canvas/70 p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-ink">
                        {topic.name}
                      </div>
                      <div className="font-mono text-[10px] text-muted-subtle tabular-nums">
                        Target {topic.target_value} {topic.unit}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleGrace(topic.id, selectedIso)}
                      className={`shrink-0 rounded border px-2 py-1 font-mono text-[10.5px] cursor-pointer ${
                        status === "skipped"
                          ? "border-muted bg-surface-subtle font-semibold text-ink"
                          : "border-hairline bg-surface text-muted-subtle"
                      }`}
                    >
                      {status === "skipped" ? "Grace –" : "Grace"}
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label={`Decrease ${topic.name}`}
                      onClick={() => {
                        const curr = numVal ?? 0;
                        const next = Math.max(0, Math.round((curr - step) * 100) / 100);
                        onSetNumeric(topic.id, selectedIso, next);
                      }}
                      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-hairline bg-surface text-ink cursor-pointer"
                    >
                      <Minus className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <div className="relative flex-1">
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={status === "skipped" ? "" : numVal ?? ""}
                        placeholder={status === "skipped" ? "–" : "0"}
                        onChange={(e) => {
                          const v = e.target.value.trim();
                          if (v === "") onSetNumeric(topic.id, selectedIso, null);
                          else {
                            const n = Number.parseFloat(v);
                            if (!Number.isNaN(n) && n >= 0) {
                              onSetNumeric(topic.id, selectedIso, n);
                            }
                          }
                        }}
                        className="no-spinners h-10 w-full rounded-md border border-hairline bg-surface px-2 text-center font-mono text-sm font-semibold text-sage-text tabular-nums"
                      />
                    </div>
                    <button
                      type="button"
                      aria-label={`Increase ${topic.name}`}
                      onClick={() => {
                        const curr = numVal ?? 0;
                        const next = Math.round((curr + step) * 100) / 100;
                        onSetNumeric(topic.id, selectedIso, next);
                      }}
                      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-hairline bg-surface text-ink cursor-pointer"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle">
                    <div
                      className="h-full rounded-full transition-[width]"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: pct >= 100 ? "var(--sage)" : "var(--accent)",
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Collapsible Monthly Reflection */}
          <div className="border-t border-hairline pt-3">
            <button
              type="button"
              onClick={() => setShowNotes((v) => !v)}
              className="flex w-full items-center justify-between font-mono text-[10.5px] font-semibold uppercase tracking-wider text-muted-text cursor-pointer"
            >
              <span>Monthly Reflection &amp; Staging</span>
              <span>{showNotes ? "Hide" : "Show"}</span>
            </button>

            {showNotes && (
              <div className="mt-2.5 space-y-2">
                <input
                  type="text"
                  value={monthNote.biggest_win}
                  onChange={(e) => onSaveMonthNote({ biggest_win: e.target.value })}
                  placeholder="Biggest Win…"
                  className="w-full rounded border border-hairline bg-canvas px-2.5 py-2 text-xs text-ink"
                />
                <input
                  type="text"
                  value={monthNote.slowed_down}
                  onChange={(e) => onSaveMonthNote({ slowed_down: e.target.value })}
                  placeholder="What Slowed Me Down…"
                  className="w-full rounded border border-hairline bg-canvas px-2.5 py-2 text-xs text-ink"
                />
                <input
                  type="text"
                  value={monthNote.one_adjustment}
                  onChange={(e) => onSaveMonthNote({ one_adjustment: e.target.value })}
                  placeholder="One Adjustment…"
                  className="w-full rounded border border-hairline bg-canvas px-2.5 py-2 text-xs text-ink"
                />
                <textarea
                  rows={2}
                  value={monthNote.next_month_note}
                  onChange={(e) => onSaveMonthNote({ next_month_note: e.target.value })}
                  placeholder="Next Month Staging Note…"
                  className="w-full resize-none rounded border border-hairline bg-canvas px-2.5 py-2 text-xs text-ink"
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
