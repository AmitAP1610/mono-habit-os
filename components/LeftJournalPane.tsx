"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import type { CustomRow, DailyLog, GuideSectionId, MonthNote } from "@/types/habit";
import { getMonthLabel, shiftMonthKey, type MonthDayMeta } from "@/lib/date";
import { SectionHelpTip } from "@/components/SectionHelpTip";

interface LeftJournalPaneProps {
  monthKey: string;
  days: MonthDayMeta[];
  customRows: CustomRow[];
  todayIso: string;
  activeRowIso: string | null;
  jumpNonce: number;
  dailyLogs: Record<string, DailyLog>;
  monthNote: MonthNote;
  onSelectActiveDay: (iso: string) => void;
  onSaveMoment: (iso: string, text: string) => void;
  onSaveMonthNote: (patch: Partial<Pick<MonthNote, "biggest_win" | "slowed_down" | "one_adjustment" | "next_month_note">>) => void;
  onGuideSection: (id: GuideSectionId) => void;
}

export function LeftJournalPane({
  monthKey,
  days,
  customRows,
  todayIso,
  activeRowIso,
  jumpNonce,
  dailyLogs,
  monthNote,
  onSelectActiveDay,
  onSaveMoment,
  onSaveMonthNote,
  onGuideSection,
}: LeftJournalPaneProps) {
  const [notesExpanded, setNotesExpanded] = useState(true);
  const [editingDraft, setEditingDraft] = useState<{ iso: string; value: string } | null>(null);
  const rowRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  useEffect(() => {
    if (jumpNonce === 0) return;
    const el = rowRefs.current[todayIso];
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [jumpNonce, todayIso]);

  const loggedMomentsCount = days.filter(
    (d) => (dailyLogs[d.iso]?.moment_text ?? "").trim().length > 0,
  ).length;

  const nextMonthLabel = getMonthLabel(shiftMonthKey(monthKey, 1));

  const commitDraft = (iso: string) => {
    if (editingDraft && editingDraft.iso === iso) {
      const currentSaved = dailyLogs[iso]?.moment_text ?? "";
      if (editingDraft.value !== currentSaved) {
        onSaveMoment(iso, editingDraft.value);
      }
      setEditingDraft(null);
    }
  };

  return (
    <aside
      aria-label="Journal and monthly reflection"
      className="flex min-h-0 min-w-0 flex-col border-r border-hairline bg-surface"
    >
      {/* Pane Header */}
      <div
        onMouseEnter={() => onGuideSection("moments")}
        className="flex h-10 shrink-0 items-center justify-between border-b border-hairline bg-surface-subtle px-3"
      >
        <div className="flex items-center gap-1.5">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-text">
            Memorable Moments
          </span>
          <SectionHelpTip sectionId="moments" onInspect={onGuideSection} />
          <span className="rounded border border-hairline bg-surface px-1.5 py-0.5 font-mono text-[10px] text-muted-subtle tabular-nums">
            {loggedMomentsCount}/{days.length}
          </span>
        </div>
        <span className="font-mono text-[10px] text-muted-subtle">
          Auto-saves
        </span>
      </div>

      {/* Scrollable Days 1–31 (+ any custom rows) Memorable Moments Log */}
      <div
        onMouseEnter={() => onGuideSection("moments")}
        className="journal-scroll min-h-0 flex-1 overflow-y-auto"
      >
        {days.map((day, idx) => {
          const isToday = day.iso === todayIso;
          const isActive = day.iso === activeRowIso;
          const savedText = dailyLogs[day.iso]?.moment_text ?? "";
          const value =
            editingDraft && editingDraft.iso === day.iso
              ? editingDraft.value
              : savedText;

          return (
            <div
              key={day.iso}
              ref={(el) => {
                rowRefs.current[day.iso] = el;
              }}
              onClick={() => onSelectActiveDay(day.iso)}
              style={
                isToday
                  ? { backgroundColor: "var(--accent-row)" }
                  : isActive
                    ? { backgroundColor: "var(--surface-hover)" }
                    : day.isWeekend
                      ? { backgroundColor: "var(--weekend-bg)" }
                      : undefined
              }
              className={`matrix-row group flex items-center border-b border-hairline/80 transition-colors ${
                isToday
                  ? "border-l-[3px] border-l-accent pl-2"
                  : "border-l-[3px] border-l-transparent pl-2"
              }`}
            >
              <label
                htmlFor={`moment-${day.iso}`}
                className={`flex w-10 shrink-0 select-none items-center gap-1 font-mono text-[11px] tabular-nums cursor-text ${
                  isToday
                    ? "font-bold text-accent-text"
                    : day.isWeekend
                      ? "text-muted-subtle"
                      : "text-muted-text"
                }`}
              >
                <span>{day.dayPadded}</span>
                <span className="text-[9px] opacity-80">{day.weekdayLetter}</span>
              </label>

              <input
                ref={(el) => {
                  inputRefs.current[day.iso] = el;
                }}
                id={`moment-${day.iso}`}
                type="text"
                value={value}
                placeholder={isToday ? "Log today's moment…" : "—"}
                onFocus={() => {
                  onSelectActiveDay(day.iso);
                  onGuideSection("moments");
                  setEditingDraft({ iso: day.iso, value: savedText });
                }}
                onChange={(e) => {
                  setEditingDraft({ iso: day.iso, value: e.target.value });
                }}
                onBlur={() => commitDraft(day.iso)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    commitDraft(day.iso);
                    const nextDay = days[idx + 1];
                    if (nextDay) {
                      inputRefs.current[nextDay.iso]?.focus();
                    } else if (customRows[0]) {
                      inputRefs.current[`custom:${customRows[0].id}`]?.focus();
                    } else {
                      e.currentTarget.blur();
                    }
                  } else if (e.key === "Escape") {
                    e.preventDefault();
                    setEditingDraft(null);
                    e.currentTarget.blur();
                  }
                }}
                className="h-full min-w-0 flex-1 truncate bg-transparent pr-2.5 text-[12px] text-ink placeholder:text-muted/60 focus:bg-surface focus:outline-none"
              />
            </div>
          );
        })}

        {/* Extra Custom Row Notes */}
        {customRows.length > 0 && (
          <>
            <div
              onMouseEnter={() => onGuideSection("custom_rows")}
              className="flex h-6 items-center gap-1.5 border-b border-hairline bg-surface-subtle px-2.5 font-mono text-[9.5px] font-semibold uppercase tracking-wider text-muted-subtle"
            >
              <span>Custom Rows ({customRows.length})</span>
              <SectionHelpTip sectionId="custom_rows" onInspect={onGuideSection} />
            </div>
            {customRows.map((cr, idx) => {
              const key = `custom:${cr.id}`;
              const savedText = dailyLogs[key]?.moment_text ?? "";
              const value =
                editingDraft && editingDraft.iso === key
                  ? editingDraft.value
                  : savedText;
              const isActive = activeRowIso === key;
              return (
                <div
                  key={cr.id}
                  onMouseEnter={() => onGuideSection("custom_rows")}
                  onClick={() => onSelectActiveDay(key)}
                  style={isActive ? { backgroundColor: "var(--surface-hover)" } : undefined}
                  className="matrix-row flex items-center border-b border-hairline/80 border-l-[3px] border-l-sage/60 pl-2"
                >
                  <label
                    htmlFor={`moment-${key}`}
                    title={cr.label}
                    className="w-16 shrink-0 truncate pr-1 font-mono text-[10px] font-medium text-sage-text cursor-text"
                  >
                    {cr.label}
                  </label>
                  <input
                    ref={(el) => {
                      inputRefs.current[key] = el;
                    }}
                    id={`moment-${key}`}
                    type="text"
                    value={value}
                    placeholder="Note for custom row…"
                    onFocus={() => {
                      onSelectActiveDay(key);
                      onGuideSection("custom_rows");
                      setEditingDraft({ iso: key, value: savedText });
                    }}
                    onChange={(e) => setEditingDraft({ iso: key, value: e.target.value })}
                    onBlur={() => commitDraft(key)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        commitDraft(key);
                        const nextCr = customRows[idx + 1];
                        if (nextCr) inputRefs.current[`custom:${nextCr.id}`]?.focus();
                        else e.currentTarget.blur();
                      } else if (e.key === "Escape") {
                        e.preventDefault();
                        setEditingDraft(null);
                        e.currentTarget.blur();
                      }
                    }}
                    className="h-full min-w-0 flex-1 truncate bg-transparent pr-2.5 text-[12px] text-ink placeholder:text-muted/60 focus:bg-surface focus:outline-none"
                  />
                </div>
              );
            })}
          </>
        )}
      </div>

      {/* Pinned Bottom Reflection + Next Month Staging Area */}
      <div className="shrink-0 border-t border-hairline-strong bg-canvas">
        <div
          onMouseEnter={() => onGuideSection("reflection")}
          className="flex items-center justify-between border-b border-hairline px-3 py-1.5"
        >
          <div className="flex items-center gap-1.5">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-text">
              Monthly Reflection &amp; Staging
            </span>
            <SectionHelpTip sectionId="reflection" onInspect={onGuideSection} />
          </div>
          <button
            type="button"
            onClick={() => setNotesExpanded((v) => !v)}
            aria-expanded={notesExpanded}
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10px] text-muted-subtle hover:bg-surface-hover hover:text-ink cursor-pointer"
          >
            {notesExpanded ? (
              <>
                <span>Collapse</span>
                <ChevronDown className="h-3 w-3" aria-hidden="true" />
              </>
            ) : (
              <>
                <span>Expand</span>
                <ChevronUp className="h-3 w-3" aria-hidden="true" />
              </>
            )}
          </button>
        </div>

        {notesExpanded && (
          <div className="space-y-2 p-2.5">
            {/* Compact 3-prompt Monthly Reflection Box */}
            <div
              onMouseEnter={() => onGuideSection("reflection")}
              onFocus={() => onGuideSection("reflection")}
              className="rounded-md border border-hairline bg-surface p-2 space-y-1.5"
            >
              <div>
                <label
                  htmlFor={`reflect-win-${monthKey}`}
                  className="mb-0.5 block font-mono text-[9.5px] font-semibold uppercase tracking-wider text-sage-text"
                >
                  Biggest Win
                </label>
                <input
                  id={`reflect-win-${monthKey}`}
                  type="text"
                  value={monthNote.biggest_win}
                  onChange={(e) => onSaveMonthNote({ biggest_win: e.target.value })}
                  placeholder="What went right this month?"
                  className="w-full rounded border border-transparent bg-surface-subtle px-2 py-1 text-[11.5px] text-ink placeholder:text-muted/70 focus:border-accent/60 focus:bg-surface focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor={`reflect-slow-${monthKey}`}
                  className="mb-0.5 block font-mono text-[9.5px] font-semibold uppercase tracking-wider text-muted-text"
                >
                  What Slowed Me Down
                </label>
                <input
                  id={`reflect-slow-${monthKey}`}
                  type="text"
                  value={monthNote.slowed_down}
                  onChange={(e) => onSaveMonthNote({ slowed_down: e.target.value })}
                  placeholder="Friction, triggers, or energy drains…"
                  className="w-full rounded border border-transparent bg-surface-subtle px-2 py-1 text-[11.5px] text-ink placeholder:text-muted/70 focus:border-accent/60 focus:bg-surface focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor={`reflect-adj-${monthKey}`}
                  className="mb-0.5 block font-mono text-[9.5px] font-semibold uppercase tracking-wider text-accent-text"
                >
                  One Adjustment
                </label>
                <input
                  id={`reflect-adj-${monthKey}`}
                  type="text"
                  value={monthNote.one_adjustment}
                  onChange={(e) => onSaveMonthNote({ one_adjustment: e.target.value })}
                  placeholder="Single tweak to try next month…"
                  className="w-full rounded border border-transparent bg-surface-subtle px-2 py-1 text-[11.5px] text-ink placeholder:text-muted/70 focus:border-accent/60 focus:bg-surface focus:outline-none"
                />
              </div>
            </div>

            {/* Dedicated Next Month Staging Note */}
            <div
              onMouseEnter={() => onGuideSection("staging")}
              onFocus={() => onGuideSection("staging")}
              className="rounded-md border border-hairline bg-surface p-2"
            >
              <label
                htmlFor={`staging-${monthKey}`}
                className="mb-1 flex items-center justify-between font-mono text-[9.5px] font-semibold uppercase tracking-wider text-muted-text"
              >
                <span className="inline-flex items-center gap-1">
                  Next Month Staging Note
                  <SectionHelpTip sectionId="staging" onInspect={onGuideSection} />
                </span>
                <span className="font-normal normal-case tracking-normal text-muted-subtle">
                  → {nextMonthLabel}
                </span>
              </label>
              <textarea
                id={`staging-${monthKey}`}
                rows={2}
                value={monthNote.next_month_note}
                onChange={(e) => onSaveMonthNote({ next_month_note: e.target.value })}
                placeholder="Habits to add, archive, or tweak next month…"
                className="w-full resize-none rounded border border-transparent bg-surface-subtle px-2 py-1 text-[11.5px] leading-snug text-ink placeholder:text-muted/70 focus:border-accent/60 focus:bg-surface focus:outline-none"
              />
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
