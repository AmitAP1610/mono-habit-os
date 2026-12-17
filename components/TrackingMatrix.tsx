"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type {
  DailyLog,
  MatrixCellCoord,
  Topic,
  TopicEntry,
} from "@/types/habit";
import {
  isTopicActiveOnDate,
  makeEntryKey,
  type MonthDayMeta,
} from "@/lib/date";

const SCORE_VALUES = [0, 1, 2, 3, 4, 5] as const;
const DOT_COL_WIDTH = 24;
const PLOT_WIDTH = DOT_COL_WIDTH * 6; // 144px
const DEFAULT_ROW_HEIGHT = 30;

interface TrackingMatrixProps {
  monthKey: string;
  days: MonthDayMeta[];
  todayIso: string;
  activeTopics: Topic[];
  topicCompletionById: Record<string, number | null>;
  dailyLogs: Record<string, DailyLog>;
  topicEntries: Record<string, TopicEntry>;
  focusedCell: MatrixCellCoord | null;
  activeRowIso: string | null;
  jumpNonce: number;
  editingCell: MatrixCellCoord | null;
  onFocusCell: (coord: MatrixCellCoord) => void;
  onStartEditing: (coord: MatrixCellCoord | null) => void;
  onSelectActiveDay: (iso: string) => void;
  onCycleBinary: (topicId: string, iso: string) => void;
  onToggleGrace: (topicId: string, iso: string) => void;
  onSetNumeric: (topicId: string, iso: string, value: number | null) => void;
  onSetWeight: (iso: string, weight: number | null) => void;
  onSetDailyScore: (iso: string, score: number | null) => void;
  onOpenTopics: () => void;
}

interface PlotPoint {
  x: number;
  y: number;
  score: number;
  iso: string;
}

export function TrackingMatrix({
  monthKey,
  days,
  todayIso,
  activeTopics,
  topicCompletionById,
  dailyLogs,
  topicEntries,
  focusedCell,
  activeRowIso,
  jumpNonce,
  editingCell,
  onFocusCell,
  onStartEditing,
  onSelectActiveDay,
  onCycleBinary,
  onToggleGrace,
  onSetNumeric,
  onSetWeight,
  onSetDailyScore,
  onOpenTopics,
}: TrackingMatrixProps) {
  const scrollWrapRef = useRef<HTMLDivElement>(null);
  const tbodyRef = useRef<HTMLTableSectionElement>(null);
  const plotTdRefs = useRef<(HTMLTableCellElement | null)[]>([]);
  const rowRefs = useRef<(HTMLTableRowElement | null)[]>([]);
  const cellBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const [inlineDraft, setInlineDraft] = useState<string>("");
  const inlineInputRef = useRef<HTMLInputElement | null>(null);

  const [svgMetrics, setSvgMetrics] = useState<{
    top: number;
    left: number;
    width: number;
    height: number;
    points: PlotPoint[];
  }>({
    top: 0,
    left: 0,
    width: PLOT_WIDTH,
    height: days.length * DEFAULT_ROW_HEIGHT,
    points: [],
  });

  const scoreColIdx = activeTopics.length + 1;

  // Measure exact row/dot positions so the vertical SVG line connects dots with sub-pixel accuracy
  const measurePlot = useCallback(() => {
    const tableWrap = scrollWrapRef.current?.querySelector(
      "[data-matrix-stage]",
    ) as HTMLElement | null;
    const tbody = tbodyRef.current;
    const firstPlotTd = plotTdRefs.current[0];
    if (!tableWrap || !tbody || !firstPlotTd) return;

    const stageRect = tableWrap.getBoundingClientRect();
    const tbodyRect = tbody.getBoundingClientRect();
    const firstTdRect = firstPlotTd.getBoundingClientRect();

    const originTop = tbodyRect.top - stageRect.top;
    const originLeft = firstTdRect.left - stageRect.left;
    const width = firstTdRect.width || PLOT_WIDTH;
    const height = tbodyRect.height || days.length * DEFAULT_ROW_HEIGHT;

    const colStep = width / 6;
    const pts: PlotPoint[] = [];
    for (let i = 0; i < days.length; i++) {
      const day = days[i]!;
      const score = dailyLogs[day.iso]?.daily_score;
      if (score === null || score === undefined) continue;
      const tr = rowRefs.current[i];
      if (!tr) continue;
      const trRect = tr.getBoundingClientRect();
      pts.push({
        x: colStep * score + colStep / 2,
        y: trRect.top - tbodyRect.top + trRect.height / 2,
        score,
        iso: day.iso,
      });
    }

    setSvgMetrics({ top: originTop, left: originLeft, width, height, points: pts });
  }, [days, dailyLogs]);

  useLayoutEffect(() => {
    measurePlot();
    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => measurePlot())
        : null;
    const stage = scrollWrapRef.current?.querySelector("[data-matrix-stage]");
    if (ro && stage) ro.observe(stage);
    window.addEventListener("resize", measurePlot);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", measurePlot);
    };
  }, [measurePlot, activeTopics.length, monthKey]);

  // Jump scroll to Today's row when Today button or 'T' shortcut fires
  useEffect(() => {
    if (jumpNonce === 0) return;
    const todayIdx = days.findIndex((d) => d.iso === todayIso);
    if (todayIdx >= 0) {
      rowRefs.current[todayIdx]?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }
  }, [jumpNonce, days, todayIso]);

  // Keep focused cell scrolled into view and browser focus synchronized when not inline-editing
  useEffect(() => {
    if (!focusedCell || editingCell) return;
    const key = `${focusedCell.row}:${focusedCell.col}`;
    const btn = cellBtnRefs.current[key];
    if (btn && document.activeElement !== btn) {
      // Only steal focus if user isn't currently typing inside an input/textarea outside matrix
      const active = document.activeElement;
      const typingElsewhere =
        active &&
        (active.tagName === "INPUT" ||
          active.tagName === "TEXTAREA" ||
          active.tagName === "SELECT");
      if (!typingElsewhere) {
        btn.focus({ preventScroll: false });
      }
    }
  }, [focusedCell, editingCell]);

  // Auto-focus & select text when entering inline edit mode
  useEffect(() => {
    if (editingCell && inlineInputRef.current) {
      inlineInputRef.current.focus();
      inlineInputRef.current.select();
    }
  }, [editingCell]);

  const beginEditWeight = (row: number, iso: string) => {
    const val = dailyLogs[iso]?.weight_kg;
    setInlineDraft(val === null || val === undefined ? "" : String(val));
    onFocusCell({ row, col: 0 });
    onStartEditing({ row, col: 0 });
  };

  const beginEditNumeric = (row: number, col: number, topic: Topic, iso: string) => {
    const val = topicEntries[makeEntryKey(topic.id, iso)]?.numeric_value;
    setInlineDraft(val === null || val === undefined ? "" : String(val));
    onFocusCell({ row, col });
    onStartEditing({ row, col });
  };

  const commitInlineEdit = (
    coord: MatrixCellCoord,
    moveRowDelta = 0,
  ) => {
    const day = days[coord.row];
    if (!day) {
      onStartEditing(null);
      return;
    }

    const trimmed = inlineDraft.trim();
    if (coord.col === 0) {
      if (trimmed === "") {
        onSetWeight(day.iso, null);
      } else {
        const num = Number.parseFloat(trimmed);
        if (!Number.isNaN(num) && num >= 0 && num <= 500) {
          onSetWeight(day.iso, Math.round(num * 10) / 10);
        }
      }
    } else if (coord.col >= 1 && coord.col <= activeTopics.length) {
      const topic = activeTopics[coord.col - 1]!;
      if (trimmed === "") {
        onSetNumeric(topic.id, day.iso, null);
      } else if (trimmed === "-" || trimmed.toLowerCase() === "s") {
        onToggleGrace(topic.id, day.iso);
      } else {
        const num = Number.parseFloat(trimmed);
        if (!Number.isNaN(num) && num >= 0) {
          const finalVal =
            topic.type === "score"
              ? Math.min(5, Math.max(0, Math.round(num)))
              : Math.round(num * 100) / 100;
          onSetNumeric(topic.id, day.iso, finalVal);
        }
      }
    }

    const nextRow = Math.max(0, Math.min(days.length - 1, coord.row + moveRowDelta));
    onStartEditing(null);
    onFocusCell({ row: nextRow, col: coord.col });
    window.requestAnimationFrame(() => {
      cellBtnRefs.current[`${nextRow}:${coord.col}`]?.focus({ preventScroll: false });
    });
  };

  // Build SVG path for connected line through logged scores
  const polylinePoints = svgMetrics.points.map((p) => `${p.x},${p.y}`).join(" ");

  return (
    <section
      aria-label="Habit tracking matrix and daily score plot"
      className="flex min-h-0 min-w-0 flex-col bg-surface"
    >
      {/* Pane Sub-header / Legend */}
      <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-hairline bg-surface-subtle/70 px-3">
        <div className="flex items-center gap-3 overflow-hidden">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-text shrink-0">
            Tracking Matrix
          </span>
          <div className="hidden items-center gap-2.5 text-[10.5px] font-mono text-muted-subtle sm:flex">
            <span className="inline-flex items-center gap-1">
              <span className="font-bold text-accent">X</span> Done
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="font-bold text-muted">–</span> Grace
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-sage" aria-hidden="true" /> Numeric / Trend
            </span>
          </div>
        </div>
        <span className="font-mono text-[10px] text-muted-subtle shrink-0 tabular-nums">
          {activeTopics.length} topics
        </span>
      </div>

      {/* Scrollable Matrix Container */}
      <div
        ref={scrollWrapRef}
        role="region"
        aria-label="Monthly habit matrix"
        tabIndex={0}
        className="journal-scroll min-h-0 flex-1 overflow-auto focus:outline-none"
      >
        {activeTopics.length === 0 ? (
          <div className="grid-paper flex h-full min-h-[260px] flex-col items-center justify-center p-8 text-center">
            <p className="font-mono text-sm font-medium text-ink">
              No active topics for this month
            </p>
            <p className="mt-1 max-w-xs text-xs text-muted-text">
              Add a habit or import a CSV sheet to start tracking this month.
            </p>
            <button
              type="button"
              onClick={onOpenTopics}
              className="mt-4 rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-white hover:opacity-90 cursor-pointer"
            >
              + Add Topic / CSV
            </button>
          </div>
        ) : (
          <div data-matrix-stage className="relative w-max min-w-full">
            <table className="w-full border-separate border-spacing-0 text-xs">
              <caption className="sr-only">
                Daily tracking matrix for {monthKey}
              </caption>

              <thead className="sticky top-0 z-20 bg-surface">
                <tr className="h-[132px]">
                  {/* Sticky Day Corner */}
                  <th
                    scope="col"
                    className="sticky left-0 z-30 w-12 min-w-12 border-b border-r border-hairline bg-surface-subtle px-1.5 pb-2 text-left align-bottom font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-text"
                  >
                    Day
                  </th>

                  {/* Weight (kg) Header */}
                  <th
                    scope="col"
                    className={`w-[62px] min-w-[62px] border-b border-r border-hairline px-1 pb-2 align-bottom font-mono ${
                      focusedCell?.col === 0 ? "bg-accent-soft/50" : "bg-surface"
                    }`}
                  >
                    <div className="flex flex-col items-center justify-end gap-1.5">
                      <span className="vertical-header text-[11px] font-semibold text-ink">
                        Weight
                      </span>
                      <span className="rounded bg-sage-soft px-1 py-0.5 text-[9px] font-medium text-sage-text">
                        kg
                      </span>
                    </div>
                  </th>

                  {/* Dynamic Topic Headers */}
                  {activeTopics.map((topic, tIdx) => {
                    const colIdx = tIdx + 1;
                    const pct = topicCompletionById[topic.id];
                    const isFocusedCol = focusedCell?.col === colIdx;
                    const isArchived = Boolean(topic.archived_at);
                    const colWidthClass =
                      topic.type === "numeric"
                        ? "w-[58px] min-w-[58px]"
                        : "w-[46px] min-w-[46px]";
                    return (
                      <th
                        key={topic.id}
                        scope="col"
                        title={`${topic.name} (${topic.category}) · ${
                          topic.type === "binary"
                            ? "Binary habit"
                            : topic.type === "numeric"
                              ? `Target ${topic.target_value}${topic.unit ? ` ${topic.unit}` : ""}`
                              : `Rating 0–5 (goal ${topic.target_value}/5)`
                        }${isArchived ? ` · Archived ${topic.archived_at}` : ""}`}
                        className={`${colWidthClass} border-b border-r border-hairline px-1 pb-2 align-bottom font-mono transition-colors ${
                          isFocusedCol ? "bg-accent-soft/50" : "bg-surface"
                        }`}
                      >
                        <div className="flex h-full flex-col items-center justify-end gap-1.5">
                          <span
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                              topic.type === "binary"
                                ? "bg-accent"
                                : topic.type === "numeric"
                                  ? "bg-sage"
                                  : "ring-1.5 ring-sage bg-transparent"
                            }`}
                            aria-hidden="true"
                          />
                          <span
                            className={`vertical-header max-h-[82px] overflow-hidden text-ellipsis text-[11px] font-medium leading-none ${
                              isArchived ? "italic text-muted-subtle" : "text-ink"
                            }`}
                          >
                            {topic.name}
                          </span>
                          <span className="text-[9px] font-medium text-muted-subtle leading-none">
                            {topic.type === "numeric"
                              ? `${topic.target_value}${topic.unit}`
                              : topic.type === "score"
                                ? "0–5"
                                : isArchived
                                  ? "arch"
                                  : "Y/N"}
                          </span>
                          <span
                            className={`text-[9.5px] font-semibold tabular-nums leading-none ${
                              pct === null
                                ? "text-muted-subtle"
                                : pct >= 80
                                  ? "text-sage-text"
                                  : pct >= 55
                                    ? "text-accent-text"
                                    : "text-muted-text"
                            }`}
                          >
                            {pct === null ? "—" : `${pct}%`}
                          </span>
                        </div>
                      </th>
                    );
                  })}

                  {/* 0–5 Daily Score Dot Plot Header */}
                  <th
                    scope="col"
                    style={{ width: PLOT_WIDTH, minWidth: PLOT_WIDTH }}
                    className={`border-b border-hairline px-0 pb-1.5 align-bottom font-mono ${
                      focusedCell?.col === scoreColIdx ? "bg-accent-soft/50" : "bg-surface"
                    }`}
                  >
                    <div className="flex flex-col items-center justify-end gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-text">
                        Daily Score
                      </span>
                      <span className="text-[9px] text-sage-text font-medium">
                        0–5 Dot Plot
                      </span>
                      <div className="grid w-full grid-cols-6 border-t border-hairline/70 pt-1 text-center text-[10px] font-semibold text-muted-text tabular-nums">
                        {SCORE_VALUES.map((n) => (
                          <span key={n}>{n}</span>
                        ))}
                      </div>
                    </div>
                  </th>
                </tr>
              </thead>

              <tbody ref={tbodyRef}>
                {days.map((day, rowIdx) => {
                  const isToday = day.iso === todayIso;
                  const isActiveRow =
                    day.iso === activeRowIso || focusedCell?.row === rowIdx;
                  const log = dailyLogs[day.iso];
                  const weight = log?.weight_kg ?? null;
                  const dailyScore = log?.daily_score ?? null;

                  const rowBgStyle = isToday
                    ? { backgroundColor: "var(--accent-row)" }
                    : isActiveRow
                      ? { backgroundColor: "var(--surface-hover)" }
                      : day.isWeekend
                        ? { backgroundColor: "var(--weekend-bg)" }
                        : undefined;

                  const isEditingWeight =
                    editingCell?.row === rowIdx && editingCell.col === 0;
                  const isFocusedWeight =
                    focusedCell?.row === rowIdx && focusedCell.col === 0;

                  return (
                    <tr
                      key={day.iso}
                      ref={(el) => {
                        rowRefs.current[rowIdx] = el;
                      }}
                      data-day-row={day.iso}
                      style={rowBgStyle}
                      className="matrix-row group"
                    >
                      {/* Sticky Day Cell */}
                      <th
                        scope="row"
                        onClick={() => onSelectActiveDay(day.iso)}
                        style={{
                          backgroundColor: isToday
                            ? "var(--accent-soft)"
                            : isActiveRow
                              ? "var(--surface-hover)"
                              : day.isWeekend
                                ? "var(--surface-subtle)"
                                : "var(--surface)",
                        }}
                        className={`sticky left-0 z-10 h-[30px] border-b border-r border-hairline px-1.5 text-left font-mono text-[11px] font-normal tabular-nums cursor-pointer ${
                          isToday ? "border-l-[3px] border-l-accent font-bold text-accent-text" : "text-muted-text"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span>{day.dayPadded}</span>
                          <span className="text-[9px] opacity-80">{day.weekdayLetter}</span>
                        </div>
                      </th>

                      {/* Weight (kg) Cell */}
                      <td className="h-[30px] border-b border-r border-hairline p-0 align-middle">
                        {isEditingWeight ? (
                          <input
                            ref={inlineInputRef}
                            type="number"
                            step="0.1"
                            min="0"
                            max="500"
                            aria-label={`Weight kg for ${day.iso}`}
                            value={inlineDraft}
                            onChange={(e) => setInlineDraft(e.target.value)}
                            onBlur={() => commitInlineEdit({ row: rowIdx, col: 0 }, 0)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                commitInlineEdit({ row: rowIdx, col: 0 }, 1);
                              } else if (e.key === "Escape") {
                                e.preventDefault();
                                onStartEditing(null);
                                window.requestAnimationFrame(() =>
                                  cellBtnRefs.current[`${rowIdx}:0`]?.focus(),
                                );
                              }
                            }}
                            className="no-spinners h-[29px] w-full bg-surface px-1 text-center font-mono text-[11px] font-semibold text-sage-text tabular-nums outline-2 -outline-offset-2 outline-accent"
                          />
                        ) : (
                          <button
                            ref={(el) => {
                              cellBtnRefs.current[`${rowIdx}:0`] = el;
                            }}
                            type="button"
                            data-matrix-cell="true"
                            aria-label={`Weight on ${day.iso}: ${weight !== null ? `${weight} kg` : "empty"}`}
                            onClick={() => {
                              onSelectActiveDay(day.iso);
                              beginEditWeight(rowIdx, day.iso);
                            }}
                            onFocus={() => {
                              onFocusCell({ row: rowIdx, col: 0 });
                              onSelectActiveDay(day.iso);
                            }}
                            className={`flex h-[29px] w-full items-center justify-center font-mono text-[11px] tabular-nums transition-colors hover:bg-surface-hover cursor-text ${
                              weight !== null ? "font-medium text-sage-text" : "text-muted/50"
                            } ${isFocusedWeight ? "matrix-cell-focused" : ""}`}
                          >
                            {weight !== null ? weight.toFixed(1) : "·"}
                          </button>
                        )}
                      </td>

                      {/* Dynamic Topic Cells */}
                      {activeTopics.map((topic, tIdx) => {
                        const colIdx = tIdx + 1;
                        const activeOnDay = isTopicActiveOnDate(topic, day.iso);
                        const entry = topicEntries[makeEntryKey(topic.id, day.iso)];
                        const isFocused =
                          focusedCell?.row === rowIdx && focusedCell.col === colIdx;
                        const isEditing =
                          editingCell?.row === rowIdx && editingCell.col === colIdx;

                        if (!activeOnDay) {
                          return (
                            <td
                              key={topic.id}
                              className="h-[30px] border-b border-r border-hairline p-0 text-center align-middle"
                            >
                              <button
                                ref={(el) => {
                                  cellBtnRefs.current[`${rowIdx}:${colIdx}`] = el;
                                }}
                                type="button"
                                aria-label={`${topic.name} inactive on ${day.iso}`}
                                onFocus={() => {
                                  onFocusCell({ row: rowIdx, col: colIdx });
                                  onSelectActiveDay(day.iso);
                                }}
                                className={`flex h-[29px] w-full items-center justify-center font-mono text-[10px] text-muted/40 ${
                                  isFocused ? "matrix-cell-focused" : ""
                                }`}
                              >
                                /
                              </button>
                            </td>
                          );
                        }

                        if (topic.type === "binary") {
                          const status = entry?.status ?? "empty";
                          return (
                            <td
                              key={topic.id}
                              className="h-[30px] border-b border-r border-hairline p-0 align-middle"
                            >
                              <button
                                ref={(el) => {
                                  cellBtnRefs.current[`${rowIdx}:${colIdx}`] = el;
                                }}
                                type="button"
                                data-matrix-cell="true"
                                aria-label={`${topic.name} on ${day.iso}: ${
                                  status === "done"
                                    ? "done"
                                    : status === "skipped"
                                      ? "grace day skipped"
                                      : "empty"
                                }`}
                                onClick={() => {
                                  onSelectActiveDay(day.iso);
                                  onFocusCell({ row: rowIdx, col: colIdx });
                                  onCycleBinary(topic.id, day.iso);
                                }}
                                onFocus={() => {
                                  onFocusCell({ row: rowIdx, col: colIdx });
                                  onSelectActiveDay(day.iso);
                                }}
                                className={`flex h-[29px] w-full items-center justify-center font-mono text-[12px] font-bold transition-colors cursor-pointer ${
                                  status === "done"
                                    ? "bg-accent-soft/85 text-accent-text hover:bg-accent-soft"
                                    : status === "skipped"
                                      ? "bg-surface-subtle/80 text-muted hover:bg-surface-hover"
                                      : "text-transparent hover:bg-surface-hover hover:text-muted/40"
                                } ${isFocused ? "matrix-cell-focused" : ""}`}
                              >
                                {status === "done"
                                  ? "X"
                                  : status === "skipped"
                                    ? "–"
                                    : "·"}
                              </button>
                            </td>
                          );
                        }

                        // Numeric Target or Rating Scale (0–5)
                        const isSkipped = entry?.status === "skipped";
                        const numVal = entry?.numeric_value ?? null;
                        const target = topic.target_value || 1;
                        const pctFill =
                          numVal !== null && numVal > 0
                            ? Math.min(100, Math.round((numVal / target) * 100))
                            : 0;
                        const metTarget = numVal !== null && numVal >= target;

                        return (
                          <td
                            key={topic.id}
                            className="relative h-[30px] border-b border-r border-hairline p-0 align-middle"
                          >
                            {isEditing ? (
                              <input
                                ref={inlineInputRef}
                                type="number"
                                step={topic.type === "score" ? "1" : "any"}
                                min="0"
                                max={topic.type === "score" ? "5" : undefined}
                                aria-label={`${topic.name} value for ${day.iso}`}
                                value={inlineDraft}
                                onChange={(e) => setInlineDraft(e.target.value)}
                                onBlur={() =>
                                  commitInlineEdit({ row: rowIdx, col: colIdx }, 0)
                                }
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    commitInlineEdit({ row: rowIdx, col: colIdx }, 1);
                                  } else if (e.key === "Escape") {
                                    e.preventDefault();
                                    onStartEditing(null);
                                    window.requestAnimationFrame(() =>
                                      cellBtnRefs.current[`${rowIdx}:${colIdx}`]?.focus(),
                                    );
                                  } else if (e.key.toLowerCase() === "s") {
                                    e.preventDefault();
                                    onToggleGrace(topic.id, day.iso);
                                    onStartEditing(null);
                                    window.requestAnimationFrame(() =>
                                      cellBtnRefs.current[`${rowIdx}:${colIdx}`]?.focus(),
                                    );
                                  }
                                }}
                                className="no-spinners h-[29px] w-full bg-surface px-1 text-center font-mono text-[11px] font-semibold text-sage-text tabular-nums outline-2 -outline-offset-2 outline-accent"
                              />
                            ) : (
                              <button
                                ref={(el) => {
                                  cellBtnRefs.current[`${rowIdx}:${colIdx}`] = el;
                                }}
                                type="button"
                                data-matrix-cell="true"
                                aria-label={`${topic.name} on ${day.iso}: ${
                                  isSkipped
                                    ? "grace day skipped"
                                    : numVal !== null
                                      ? `${numVal}${topic.unit ? ` ${topic.unit}` : ""}`
                                      : "empty"
                                }`}
                                onClick={() => {
                                  onSelectActiveDay(day.iso);
                                  beginEditNumeric(rowIdx, colIdx, topic, day.iso);
                                }}
                                onFocus={() => {
                                  onFocusCell({ row: rowIdx, col: colIdx });
                                  onSelectActiveDay(day.iso);
                                }}
                                className={`relative flex h-[29px] w-full flex-col items-center justify-center overflow-hidden font-mono text-[11px] tabular-nums transition-colors hover:bg-surface-hover cursor-text ${
                                  isSkipped
                                    ? "bg-surface-subtle/80 text-muted font-bold"
                                    : metTarget
                                      ? "bg-sage-soft/55 font-semibold text-sage-text"
                                      : numVal !== null && numVal > 0
                                        ? "text-ink"
                                        : "text-muted/45"
                                } ${isFocused ? "matrix-cell-focused" : ""}`}
                              >
                                <span className="relative z-[1] leading-none">
                                  {isSkipped
                                    ? "–"
                                    : numVal !== null
                                      ? topic.type === "score"
                                        ? numVal
                                        : Number.isInteger(numVal)
                                          ? numVal
                                          : numVal.toFixed(1)
                                      : "·"}
                                </span>
                                {!isSkipped && pctFill > 0 && (
                                  <span
                                    aria-hidden="true"
                                    className="absolute bottom-0 left-0 h-[2px] transition-all"
                                    style={{
                                      width: `${pctFill}%`,
                                      backgroundColor: metTarget
                                        ? "var(--sage)"
                                        : "var(--accent)",
                                      opacity: metTarget ? 0.9 : 0.65,
                                    }}
                                  />
                                )}
                              </button>
                            )}
                          </td>
                        );
                      })}

                      {/* 0–5 Daily Score Dot Plot Cell */}
                      <td
                        ref={(el) => {
                          plotTdRefs.current[rowIdx] = el;
                        }}
                        style={{ width: PLOT_WIDTH, minWidth: PLOT_WIDTH }}
                        className={`relative h-[30px] border-b border-hairline p-0 align-middle ${
                          focusedCell?.row === rowIdx && focusedCell.col === scoreColIdx
                            ? "matrix-cell-focused"
                            : ""
                        }`}
                      >
                        <div className="relative z-[2] grid h-[29px] w-full grid-cols-6">
                          {SCORE_VALUES.map((scoreVal) => {
                            const isSelected = dailyScore === scoreVal;
                            return (
                              <button
                                key={scoreVal}
                                ref={
                                  scoreVal === 0
                                    ? (el) => {
                                        cellBtnRefs.current[`${rowIdx}:${scoreColIdx}`] = el;
                                      }
                                    : undefined
                                }
                                type="button"
                                tabIndex={scoreVal === 0 ? 0 : -1}
                                aria-label={`Daily score ${scoreVal} of 5 for ${day.iso}`}
                                aria-pressed={isSelected}
                                onFocus={() => {
                                  onFocusCell({ row: rowIdx, col: scoreColIdx });
                                  onSelectActiveDay(day.iso);
                                }}
                                onClick={() => {
                                  onSelectActiveDay(day.iso);
                                  onFocusCell({ row: rowIdx, col: scoreColIdx });
                                  onSetDailyScore(
                                    day.iso,
                                    isSelected ? null : scoreVal,
                                  );
                                }}
                                className="group/dot relative flex h-full w-full items-center justify-center focus:outline-none cursor-pointer"
                              >
                                {/* Subtle vertical hairline column guide */}
                                <span
                                  aria-hidden="true"
                                  className="pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-hairline/55"
                                />
                                {isSelected ? (
                                  <span
                                    aria-hidden="true"
                                    className="relative z-[3] h-2.5 w-2.5 rounded-full bg-sage ring-2 ring-surface"
                                  />
                                ) : (
                                  <span
                                    aria-hidden="true"
                                    className="relative z-[3] h-1.5 w-1.5 rounded-full bg-transparent transition-colors group-hover/dot:bg-sage/45"
                                  />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {/* Continuous Vertical SVG Line Graph connecting plotted 0–5 dots */}
            {svgMetrics.points.length >= 2 && (
              <svg
                aria-hidden="true"
                width={svgMetrics.width}
                height={svgMetrics.height}
                viewBox={`0 0 ${svgMetrics.width} ${svgMetrics.height}`}
                className="pointer-events-none absolute z-[1]"
                style={{
                  top: svgMetrics.top,
                  left: svgMetrics.left,
                }}
              >
                <polyline
                  fill="none"
                  stroke="var(--sage)"
                  strokeWidth={1.75}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity={0.9}
                  points={polylinePoints}
                />
              </svg>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
