"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { ChevronDown, ChevronUp, Plus, Trash2, X } from "lucide-react";
import type {
  CustomRow,
  DailyLog,
  GuideSectionId,
  MatrixCellCoord,
  Topic,
  TopicEntry,
  TopicType,
} from "@/types/habit";
import {
  isTopicActiveOnDate,
  makeEntryKey,
  type MonthDayMeta,
} from "@/lib/date";
import { SectionHelpTip } from "@/components/SectionHelpTip";

const SCORE_VALUES = [0, 1, 2, 3, 4, 5] as const;
const DOT_COL_WIDTH = 26;
const PLOT_WIDTH = DOT_COL_WIDTH * 6; // 156px
const DEFAULT_ROW_HEIGHT = 34;

/**
 * Splits long vertical column names into balanced lines (max ~14 chars each)
 * so every word stays visible without overlapping indicator dots or making
 * the sticky header row overly tall.
 */
function splitVerticalLabel(name: string, maxChars = 14): string[] {
  const cleaned = name.trim().replace(/\s+/g, " ");
  if (!cleaned) return [""];
  if (cleaned.length <= maxChars) return [cleaned];

  const words = cleaned.split(" ");
  if (words.length === 1) {
    const chunks: string[] = [];
    for (let i = 0; i < cleaned.length; i += maxChars) {
      chunks.push(cleaned.slice(i, i + maxChars));
    }
    return chunks;
  }

  if (cleaned.length <= maxChars * 2 + 1) {
    let bestIdx = 1;
    let bestMax = Number.POSITIVE_INFINITY;
    for (let i = 1; i < words.length; i++) {
      const leftLen = words.slice(0, i).join(" ").length;
      const rightLen = words.slice(i).join(" ").length;
      const worst = Math.max(leftLen, rightLen);
      if (worst < bestMax) {
        bestMax = worst;
        bestIdx = i;
      }
    }
    if (bestMax <= maxChars + 2) {
      return [
        words.slice(0, bestIdx).join(" "),
        words.slice(bestIdx).join(" "),
      ];
    }
  }

  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current = `${current} ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);

  return lines.flatMap((line) => {
    if (line.length <= maxChars + 4 || line.includes(" ")) return [line];
    const chunks: string[] = [];
    for (let i = 0; i < line.length; i += maxChars) {
      chunks.push(line.slice(i, i + maxChars));
    }
    return chunks;
  });
}

interface MatrixRowItem {
  key: string;
  isCustom: boolean;
  customRow?: CustomRow;
  day?: MonthDayMeta;
}

interface TrackingMatrixProps {
  monthKey: string;
  days: MonthDayMeta[];
  customRows: CustomRow[];
  showWeightColumn: boolean;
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
  onCycleBinary: (topicId: string, rowKey: string) => void;
  onToggleGrace: (topicId: string, rowKey: string) => void;
  onSetNumeric: (topicId: string, rowKey: string, value: number | null) => void;
  onSetWeight: (rowKey: string, weight: number | null) => void;
  onSetDailyScore: (rowKey: string, score: number | null) => void;
  onOpenTopics: () => void;
  onAddQuickColumns: (params: {
    baseName: string;
    count: number;
    category: string;
    type: TopicType;
    target: number;
    unit: string;
  }) => void;
  onToggleWeightColumn: () => void;
  onAddCustomRows: (count: number, labelPrefix?: string) => void;
  onRenameCustomRow: (id: string, label: string) => void;
  onDeleteCustomRow: (id: string) => void;
  onDeleteTopic: (id: string) => void;
  onHideDayRow: (iso: string) => void;
  hiddenDaysCount: number;
  onRestoreHiddenDays: () => void;
  onGuideSection: (id: GuideSectionId) => void;
}

interface ContextMenuState {
  x: number;
  y: number;
  topic?: Topic;
  isWeight?: boolean;
  rowItem?: MatrixRowItem;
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
  customRows,
  showWeightColumn,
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
  onAddQuickColumns,
  onToggleWeightColumn,
  onAddCustomRows,
  onRenameCustomRow,
  onDeleteCustomRow,
  onDeleteTopic,
  onHideDayRow,
  hiddenDaysCount,
  onRestoreHiddenDays,
  onGuideSection,
}: TrackingMatrixProps) {
  const scrollWrapRef = useRef<HTMLDivElement>(null);
  const tbodyRef = useRef<HTMLTableSectionElement>(null);
  const plotTdRefs = useRef<(HTMLTableCellElement | null)[]>([]);
  const rowRefs = useRef<(HTMLTableRowElement | null)[]>([]);
  const cellBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const [inlineDraft, setInlineDraft] = useState<string>("");
  const inlineInputRef = useRef<HTMLInputElement | null>(null);

  const [colPopoverOpen, setColPopoverOpen] = useState(false);
  const [colName, setColName] = useState("");
  const [colCategory, setColCategory] = useState("General");
  const [colType, setColType] = useState<TopicType>("binary");
  const [colTarget, setColTarget] = useState("1");
  const [colUnit, setColUnit] = useState("");
  const [colCount, setColCount] = useState("1");

  const [rowCountInput, setRowCountInput] = useState("1");
  const [rowPrefixInput, setRowPrefixInput] = useState("");
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const contextMenuRef = useRef<HTMLDivElement>(null);
  const [hoveredCol, setHoveredCol] = useState<number | null>(null);
  const [scrollState, setScrollState] = useState({
    canScrollUp: false,
    canScrollDown: false,
  });

  const updateScrollState = useCallback(() => {
    const el = scrollWrapRef.current;
    if (!el) return;
    setScrollState({
      canScrollUp: el.scrollTop > 2,
      canScrollDown: el.scrollTop + el.clientHeight < el.scrollHeight - 2,
    });
  }, []);

  const handleScrollMatrix = useCallback((direction: "up" | "down") => {
    const el = scrollWrapRef.current;
    if (!el) return;
    const step = Math.max(220, Math.round(el.clientHeight * 0.65));
    el.scrollBy({
      top: direction === "up" ? -step : step,
      behavior: "smooth",
    });
  }, []);

  const openContextMenu = useCallback(
    (
      e: React.MouseEvent,
      payload: Omit<ContextMenuState, "x" | "y">,
    ) => {
      e.preventDefault();
      e.stopPropagation();
      const menuW = 224;
      const menuH = 110;
      const maxX = Math.max(8, window.innerWidth - menuW - 8);
      const maxY = Math.max(8, window.innerHeight - menuH - 8);
      setContextMenu({
        x: Math.min(e.clientX, maxX),
        y: Math.min(e.clientY, maxY),
        ...payload,
      });
    },
    [],
  );

  useEffect(() => {
    if (!contextMenu) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (
        contextMenuRef.current &&
        !contextMenuRef.current.contains(e.target as Node)
      ) {
        setContextMenu(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setContextMenu(null);
    };
    const handleScroll = () => setContextMenu(null);
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("scroll", handleScroll, true);
    window.addEventListener("resize", handleScroll);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("scroll", handleScroll, true);
      window.removeEventListener("resize", handleScroll);
    };
  }, [contextMenu]);

  const allRows: MatrixRowItem[] = useMemo(
    () => [
      ...days.map((d) => ({ key: d.iso, isCustom: false, day: d })),
      ...customRows.map((cr) => ({
        key: `custom:${cr.id}`,
        isCustom: true,
        customRow: cr,
      })),
    ],
    [days, customRows],
  );

  const weightOffset = showWeightColumn ? 1 : 0;
  const scoreColIdx = weightOffset + activeTopics.length;

  const activeContextCol = hoveredCol ?? focusedCell?.col ?? null;
  const activeColContext = useMemo(() => {
    if (activeContextCol === null) return null;
    if (showWeightColumn && activeContextCol === 0) {
      return { name: "Weight", hint: "kg" };
    }
    if (activeContextCol === scoreColIdx) {
      return { name: "Daily Score", hint: "0–5 Dot Plot" };
    }
    const topic = activeTopics[activeContextCol - weightOffset];
    if (!topic) return null;
    const hint =
      topic.type === "numeric"
        ? `${topic.target_value}${topic.unit ? ` ${topic.unit}` : ""}`
        : topic.type === "score"
          ? "0–5"
          : "Y/N";
    return { name: topic.name, hint };
  }, [activeContextCol, showWeightColumn, scoreColIdx, activeTopics, weightOffset]);

  useEffect(() => {
    const el = scrollWrapRef.current;
    if (!el) return;
    updateScrollState();
    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => updateScrollState())
        : null;
    ro?.observe(el);
    const stage = el.querySelector("[data-matrix-stage]");
    if (ro && stage) ro.observe(stage);
    el.addEventListener("scroll", updateScrollState, { passive: true });
    window.addEventListener("resize", updateScrollState);
    return () => {
      ro?.disconnect();
      el.removeEventListener("scroll", updateScrollState);
      window.removeEventListener("resize", updateScrollState);
    };
  }, [updateScrollState, activeTopics.length, allRows.length, monthKey, showWeightColumn]);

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
    height: allRows.length * DEFAULT_ROW_HEIGHT,
    points: [],
  });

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
    const height = tbodyRect.height || allRows.length * DEFAULT_ROW_HEIGHT;

    const colStep = width / 6;
    const pts: PlotPoint[] = [];
    for (let i = 0; i < allRows.length; i++) {
      const rowItem = allRows[i]!;
      const score = dailyLogs[rowItem.key]?.daily_score;
      if (score === null || score === undefined) continue;
      const tr = rowRefs.current[i];
      if (!tr) continue;
      const trRect = tr.getBoundingClientRect();
      pts.push({
        x: colStep * score + colStep / 2,
        y: trRect.top - tbodyRect.top + trRect.height / 2,
        score,
        iso: rowItem.key,
      });
    }

    setSvgMetrics({ top: originTop, left: originLeft, width, height, points: pts });
  }, [allRows, dailyLogs]);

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
  }, [measurePlot, activeTopics.length, monthKey, showWeightColumn]);

  useEffect(() => {
    if (jumpNonce === 0) return;
    const todayIdx = allRows.findIndex((r) => r.key === todayIso);
    if (todayIdx >= 0) {
      rowRefs.current[todayIdx]?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }
  }, [jumpNonce, allRows, todayIso]);

  useEffect(() => {
    if (!focusedCell || editingCell) return;
    const key = `${focusedCell.row}:${focusedCell.col}`;
    const btn = cellBtnRefs.current[key];
    if (btn && document.activeElement !== btn) {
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

  useEffect(() => {
    if (editingCell && inlineInputRef.current) {
      inlineInputRef.current.focus();
      inlineInputRef.current.select();
    }
  }, [editingCell]);

  const beginEditWeight = (row: number, rowKey: string) => {
    const val = dailyLogs[rowKey]?.weight_kg;
    setInlineDraft(val === null || val === undefined ? "" : String(val));
    onFocusCell({ row, col: 0 });
    onStartEditing({ row, col: 0 });
  };

  const beginEditNumeric = (
    row: number,
    col: number,
    topic: Topic,
    rowKey: string,
  ) => {
    const val = topicEntries[makeEntryKey(topic.id, rowKey)]?.numeric_value;
    setInlineDraft(val === null || val === undefined ? "" : String(val));
    onFocusCell({ row, col });
    onStartEditing({ row, col });
  };

  const commitInlineEdit = (coord: MatrixCellCoord, moveRowDelta = 0) => {
    const item = allRows[coord.row];
    if (!item) {
      onStartEditing(null);
      return;
    }

    const trimmed = inlineDraft.trim();
    if (showWeightColumn && coord.col === 0) {
      if (trimmed === "") {
        onSetWeight(item.key, null);
      } else {
        const num = Number.parseFloat(trimmed);
        if (!Number.isNaN(num) && num >= 0 && num <= 500) {
          onSetWeight(item.key, Math.round(num * 10) / 10);
        }
      }
    } else {
      const tIdx = coord.col - weightOffset;
      const topic = activeTopics[tIdx];
      if (topic) {
        if (trimmed === "") {
          onSetNumeric(topic.id, item.key, null);
        } else if (trimmed === "-" || trimmed.toLowerCase() === "s") {
          onToggleGrace(topic.id, item.key);
        } else {
          const num = Number.parseFloat(trimmed);
          if (!Number.isNaN(num) && num >= 0) {
            const finalVal =
              topic.type === "score"
                ? Math.min(5, Math.max(0, Math.round(num)))
                : Math.round(num * 100) / 100;
            onSetNumeric(topic.id, item.key, finalVal);
          }
        }
      }
    }

    const nextRow = Math.max(0, Math.min(allRows.length - 1, coord.row + moveRowDelta));
    onStartEditing(null);
    onFocusCell({ row: nextRow, col: coord.col });
    window.requestAnimationFrame(() => {
      cellBtnRefs.current[`${nextRow}:${coord.col}`]?.focus({ preventScroll: false });
    });
  };

  const handleQuickColSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const n = Math.min(30, Math.max(1, Number.parseInt(colCount, 10) || 1));
    const parsedTarget = Number.parseFloat(colTarget);
    const safeTarget =
      colType === "binary"
        ? 1
        : Number.isFinite(parsedTarget) && parsedTarget > 0
          ? colType === "score"
            ? Math.min(5, parsedTarget)
            : parsedTarget
          : colType === "score"
            ? 4
            : 1;
    onAddQuickColumns({
      baseName: colName.trim() || (n > 1 ? "Habit" : "New Habit"),
      count: n,
      category: colCategory.trim() || "General",
      type: colType,
      target: safeTarget,
      unit: colType === "binary" ? "" : colUnit.trim() || (colType === "score" ? "/5" : ""),
    });
    setColName("");
    setColCount("1");
    setColPopoverOpen(false);
  };

  const handleAddRows = () => {
    const n = Math.min(50, Math.max(1, Number.parseInt(rowCountInput, 10) || 1));
    onAddCustomRows(n, rowPrefixInput.trim() || undefined);
    setRowCountInput("1");
    setRowPrefixInput("");
    onGuideSection("custom_rows");
  };

  const polylinePoints = svgMetrics.points.map((p) => `${p.x},${p.y}`).join(" ");

  return (
    <section
      aria-label="Habit tracking matrix and daily score plot"
      onMouseEnter={() => onGuideSection("matrix")}
      className="relative flex min-h-0 min-w-0 flex-col bg-surface"
    >
      {/* Pane Sub-header / Controls */}
      <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-hairline bg-surface-subtle px-3.5">
        <div className="flex min-w-0 items-center gap-2 overflow-hidden">
          <span className="shrink-0 text-xs font-semibold uppercase tracking-wider text-muted-text">
            Tracking Matrix
          </span>
          <SectionHelpTip sectionId="matrix" onInspect={onGuideSection} />
          {activeColContext ? (
            <div
              className="hidden min-w-0 items-center gap-1.5 rounded border border-hairline-strong bg-surface px-2 py-0.5 text-xs sm:flex"
              aria-live="polite"
            >
              <span className="truncate font-semibold text-ink">
                {activeColContext.name}
              </span>
              <span className="shrink-0 font-mono text-[11px] text-muted-subtle tabular-nums">
                {activeColContext.hint}
              </span>
            </div>
          ) : (
            <div className="hidden items-center gap-3 text-xs text-muted-subtle lg:flex">
              <span className="inline-flex items-center gap-1">
                <span className="font-mono font-bold text-accent">X</span> Done
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="font-mono font-bold text-muted">–</span> Grace
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-sage" aria-hidden="true" /> Numeric / Trend
              </span>
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <span className="hidden font-mono text-xs text-muted-subtle tabular-nums sm:inline">
            {activeTopics.length} cols · {allRows.length} rows
          </span>
          <div
            className="inline-flex items-center overflow-hidden rounded-md border border-hairline-strong bg-surface"
            role="group"
            aria-label="Scroll matrix vertically"
          >
            <button
              type="button"
              onClick={() => handleScrollMatrix("up")}
              disabled={!scrollState.canScrollUp}
              aria-label="Scroll up"
              title="Scroll rows up"
              className="inline-flex h-8 w-8 items-center justify-center border-r border-hairline text-muted-text transition-colors hover:bg-surface-hover hover:text-ink disabled:cursor-not-allowed disabled:opacity-35 cursor-pointer"
            >
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => handleScrollMatrix("down")}
              disabled={!scrollState.canScrollDown}
              aria-label="Scroll down"
              title="Scroll rows down"
              className="inline-flex h-8 w-8 items-center justify-center text-muted-text transition-colors hover:bg-surface-hover hover:text-ink disabled:cursor-not-allowed disabled:opacity-35 cursor-pointer"
            >
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              setColPopoverOpen((v) => !v);
              onGuideSection("columns");
            }}
            onMouseEnter={() => onGuideSection("columns")}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-accent/50 bg-accent-soft px-3 text-xs font-semibold text-accent-text hover:opacity-90 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add Column</span>
          </button>
        </div>
      </div>

      {/* Inline Quick-Add Column(s) Drawer Panel */}
      {colPopoverOpen && (
        <form
          onSubmit={handleQuickColSubmit}
          onMouseEnter={() => onGuideSection("columns")}
          className="shrink-0 space-y-2.5 border-b border-hairline bg-canvas px-4 py-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-ink">
              Add 1 or N Custom Columns
            </span>
            <div className="flex items-center gap-3">
              <label className="inline-flex items-center gap-1.5 text-xs text-muted-text cursor-pointer">
                <input
                  type="checkbox"
                  checked={showWeightColumn}
                  onChange={onToggleWeightColumn}
                />
                Show Weight (kg) column
              </label>
              <button
                type="button"
                onClick={onOpenTopics}
                className="text-xs font-medium text-accent-text hover:underline cursor-pointer"
              >
                Full Manager / CSV
              </button>
              <button
                type="button"
                onClick={() => setColPopoverOpen(false)}
                aria-label="Close quick add column form"
                className="rounded p-1 text-muted-subtle hover:bg-surface-hover hover:text-ink cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-2.5">
            <div className="min-w-[160px] flex-1">
              <label className="mb-1 block text-xs text-muted-subtle">
                Column Name (prefix if N &gt; 1)
              </label>
              <input
                type="text"
                autoFocus
                value={colName}
                onChange={(e) => setColName(e.target.value)}
                placeholder="e.g., Water, Gym, Coding…"
                className="h-9 w-full rounded-md border border-hairline-strong bg-surface px-2.5 text-sm text-ink"
              />
            </div>

            <div className="w-[120px]">
              <label className="mb-1 block text-xs text-muted-subtle">
                Category
              </label>
              <input
                type="text"
                value={colCategory}
                onChange={(e) => setColCategory(e.target.value)}
                placeholder="Health"
                className="h-9 w-full rounded-md border border-hairline-strong bg-surface px-2.5 text-sm text-ink"
              />
            </div>

            <div className="w-[130px]">
              <label className="mb-1 block text-xs text-muted-subtle">
                Type
              </label>
              <select
                value={colType}
                onChange={(e) => {
                  const next = e.target.value as TopicType;
                  setColType(next);
                  if (next === "binary") {
                    setColTarget("1");
                    setColUnit("");
                  } else if (next === "score") {
                    setColTarget("4");
                    setColUnit("/5");
                  } else {
                    setColTarget("1");
                    setColUnit("");
                  }
                }}
                className="h-9 w-full rounded-md border border-hairline-strong bg-surface px-2 text-sm text-ink"
              >
                <option value="binary">Binary (Y/N)</option>
                <option value="numeric">Numeric</option>
                <option value="score">Score (0–5)</option>
              </select>
            </div>

            {colType !== "binary" && (
              <>
                <div className="w-[74px]">
                  <label className="mb-1 block text-xs text-muted-subtle">
                    Target
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0.1"
                    max={colType === "score" ? 5 : undefined}
                    value={colTarget}
                    onChange={(e) => setColTarget(e.target.value)}
                    className="no-spinners h-9 w-full rounded-md border border-hairline-strong bg-surface px-2 text-center text-sm text-ink tabular-nums"
                  />
                </div>
                <div className="w-[72px]">
                  <label className="mb-1 block text-xs text-muted-subtle">
                    Unit
                  </label>
                  <input
                    type="text"
                    value={colUnit}
                    onChange={(e) => setColUnit(e.target.value)}
                    placeholder="L, hrs"
                    className="h-9 w-full rounded-md border border-hairline-strong bg-surface px-2 text-sm text-ink"
                  />
                </div>
              </>
            )}

            <div className="w-[72px]">
              <label className="mb-1 block text-xs text-muted-subtle">
                Count (N)
              </label>
              <input
                type="number"
                min="1"
                max="30"
                value={colCount}
                onChange={(e) => setColCount(e.target.value)}
                className="no-spinners h-9 w-full rounded-md border border-hairline-strong bg-surface px-2 text-center text-sm font-semibold text-accent-text tabular-nums"
              />
            </div>

            <button
              type="submit"
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-accent px-3.5 text-sm font-semibold text-white hover:opacity-90 cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add {Math.max(1, Number.parseInt(colCount, 10) || 1) > 1 ? `${Math.min(30, Number.parseInt(colCount, 10) || 1)} Cols` : "Col"}
            </button>
          </div>
        </form>
      )}

      {/* Subtle Empty-State Hint Banner (keeps the full blank grid usable!) */}
      {activeTopics.length === 0 && !colPopoverOpen && (
        <div
          onMouseEnter={() => onGuideSection("columns")}
          className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-hairline bg-surface-subtle/50 px-3.5 py-2 text-[13px]"
        >
          <span className="text-muted-text">
            Blank tracker — click <strong className="text-accent-text">Add Column</strong> to add any number of habit or metric columns, or add custom rows below.
          </span>
          <button
            type="button"
            onClick={() => {
              setColPopoverOpen(true);
              onGuideSection("columns");
            }}
            className="text-[13px] font-semibold text-accent-text hover:underline cursor-pointer"
          >
            Add your first column →
          </button>
        </div>
      )}

      {/* Scrollable Matrix Container */}
      <div
        ref={scrollWrapRef}
        role="region"
        aria-label="Monthly habit matrix"
        tabIndex={0}
        className="journal-scroll min-h-0 flex-1 overflow-auto touch-pan-x touch-pan-y focus:outline-none"
      >
        <div data-matrix-stage className="relative w-max min-w-full">
          <table className="w-full border-separate border-spacing-0 text-sm">
            <caption className="sr-only">
              Daily tracking matrix for {monthKey}
            </caption>

            <thead className="sticky top-0 z-20 bg-surface">
              <tr className="h-[168px]">
                {/* Sticky Day Corner */}
                <th
                  scope="col"
                  className="sticky left-0 z-30 w-16 min-w-16 border-b border-r border-hairline bg-surface-subtle px-2 pb-2.5 text-left align-bottom text-xs font-semibold uppercase tracking-wider text-muted-text"
                >
                  Day
                </th>

                {/* Optional Weight (kg) Header */}
                {showWeightColumn && (
                  <th
                    scope="col"
                    onMouseEnter={() => onGuideSection("weight")}
                    onContextMenu={(e) => openContextMenu(e, { isWeight: true })}
                    style={{
                      backgroundColor:
                        focusedCell?.col === 0
                          ? "var(--header-focus-bg)"
                          : "var(--surface)",
                    }}
                    title="Right-click to hide Weight column"
                    className="w-[68px] min-w-[68px] border-b border-r border-hairline px-1 pt-3 pb-2.5 align-bottom"
                  >
                    <div className="flex flex-col items-center justify-end gap-1.5">
                      <SectionHelpTip sectionId="weight" onInspect={onGuideSection} />
                      <span className="vertical-header shrink-0 text-[13px] font-semibold uppercase tracking-wide text-ink">
                        Weight
                      </span>
                      <span className="rounded bg-sage-soft px-1.5 py-0.5 font-mono text-[11px] font-semibold text-sage-text">
                        kg
                      </span>
                    </div>
                  </th>
                )}

                {/* Dynamic User-Added Topic Headers */}
                {activeTopics.map((topic, tIdx) => {
                  const colIdx = weightOffset + tIdx;
                  const pct = topicCompletionById[topic.id];
                  const isFocusedCol = focusedCell?.col === colIdx;
                  const isArchived = Boolean(topic.archived_at);
                  const colWidthClass =
                    topic.type === "numeric"
                      ? "w-[64px] min-w-[64px]"
                      : "w-[52px] min-w-[52px]";
                  return (
                    <th
                      key={topic.id}
                      scope="col"
                      onMouseEnter={() => onGuideSection("columns")}
                      onContextMenu={(e) => openContextMenu(e, { topic })}
                      style={{
                        backgroundColor: isFocusedCol
                          ? "var(--header-focus-bg)"
                          : "var(--surface)",
                      }}
                      title={`${topic.name} (${topic.category}) · ${
                        topic.type === "binary"
                          ? "Binary habit"
                          : topic.type === "numeric"
                            ? `Target ${topic.target_value}${topic.unit ? ` ${topic.unit}` : ""}`
                            : `Rating 0–5 (goal ${topic.target_value}/5)`
                      }${isArchived ? ` · Archived ${topic.archived_at}` : ""} · Right-click to delete`}
                      className={`${colWidthClass} border-b border-r border-hairline px-1 pt-3 pb-2.5 align-bottom`}
                    >
                      <div className="flex flex-col items-center justify-end gap-1.5">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${
                            topic.type === "binary"
                              ? "bg-accent"
                              : topic.type === "numeric"
                                ? "bg-sage"
                                : "border-[1.5px] border-sage bg-transparent"
                          }`}
                          aria-hidden="true"
                        />
                        <span className="sr-only">{topic.name}</span>
                        <span
                          aria-hidden="true"
                          className={`flex shrink-0 flex-row items-end justify-center gap-0.5 text-[12px] font-medium uppercase tracking-normal leading-none ${
                            isArchived ? "italic text-muted-subtle" : "text-ink"
                          }`}
                        >
                          {splitVerticalLabel(topic.name).map((line, lineIdx) => (
                            <span
                              key={lineIdx}
                              className="vertical-header shrink-0"
                            >
                              {line}
                            </span>
                          ))}
                        </span>
                        <span className="shrink-0 font-mono text-[11px] font-medium leading-none text-muted-subtle tabular-nums">
                          {topic.type === "numeric"
                            ? `${topic.target_value}${topic.unit}`
                            : topic.type === "score"
                              ? "0–5"
                              : isArchived
                                ? "arch"
                                : "Y/N"}
                        </span>
                        <span
                          className={`shrink-0 font-mono text-xs font-semibold leading-none tabular-nums ${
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

                {/* Inline "+ Col" Header Cell */}
                <th
                  scope="col"
                  onMouseEnter={() => onGuideSection("columns")}
                  className="w-[46px] min-w-[46px] border-b border-r border-hairline bg-surface-subtle/50 px-1 pb-2.5 align-bottom"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setColPopoverOpen(true);
                      onGuideSection("columns");
                    }}
                    aria-label="Add one or more columns"
                    title="Add 1 or N columns"
                    className="flex h-[126px] w-full flex-col items-center justify-end gap-1.5 rounded py-1 text-muted-subtle transition-colors hover:bg-accent-soft hover:text-accent-text cursor-pointer"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span className="vertical-header text-xs font-semibold uppercase tracking-wide">
                      Add Col
                    </span>
                  </button>
                </th>

                {/* 0–5 Daily Score Dot Plot Header */}
                <th
                  scope="col"
                  onMouseEnter={() => onGuideSection("dotplot")}
                  style={{
                    width: PLOT_WIDTH,
                    minWidth: PLOT_WIDTH,
                    backgroundColor:
                      focusedCell?.col === scoreColIdx
                        ? "var(--header-focus-bg)"
                        : "var(--surface)",
                  }}
                  className="border-b border-hairline px-0 pb-2 align-bottom"
                >
                  <div className="flex flex-col items-center justify-end gap-2">
                    <div className="flex items-center gap-1">
                      <span className="text-xs font-semibold uppercase tracking-wider text-muted-text">
                        Daily Score
                      </span>
                      <SectionHelpTip sectionId="dotplot" onInspect={onGuideSection} />
                    </div>
                    <span className="text-[11px] font-medium text-sage-text">
                      0–5 Dot Plot
                    </span>
                    <div className="grid w-full grid-cols-6 border-t border-hairline/70 pt-1.5 text-center font-mono text-xs font-semibold text-muted-text tabular-nums">
                      {SCORE_VALUES.map((n) => (
                        <span key={n}>{n}</span>
                      ))}
                    </div>
                  </div>
                </th>
              </tr>
            </thead>

            <tbody ref={tbodyRef} onMouseLeave={() => setHoveredCol(null)}>
              {allRows.map((item, rowIdx) => {
                const isCustom = item.isCustom;
                const isToday = !isCustom && item.key === todayIso;
                const isActiveRow =
                  item.key === activeRowIso || focusedCell?.row === rowIdx;
                const log = dailyLogs[item.key];
                const weight = log?.weight_kg ?? null;
                const dailyScore = log?.daily_score ?? null;

                const rowBgStyle = isToday
                  ? { backgroundColor: "var(--accent-row)" }
                  : isActiveRow
                    ? { backgroundColor: "var(--surface-hover)" }
                    : !isCustom && item.day?.isWeekend
                      ? { backgroundColor: "var(--weekend-bg)" }
                      : undefined;

                const isEditingWeight =
                  showWeightColumn &&
                  editingCell?.row === rowIdx &&
                  editingCell.col === 0;
                const isFocusedWeight =
                  showWeightColumn &&
                  focusedCell?.row === rowIdx &&
                  focusedCell.col === 0;

                return (
                  <tr
                    key={item.key}
                    ref={(el) => {
                      rowRefs.current[rowIdx] = el;
                    }}
                    data-day-row={item.key}
                    style={rowBgStyle}
                    className="matrix-row group"
                  >
                    {/* Sticky Row Label */}
                    <th
                      scope="row"
                      onClick={() => onSelectActiveDay(item.key)}
                      onContextMenu={(e) => openContextMenu(e, { rowItem: item })}
                      onMouseEnter={() =>
                        onGuideSection(isCustom ? "custom_rows" : "matrix")
                      }
                      title="Right-click to delete row"
                      style={{
                        backgroundColor: isToday
                          ? "var(--accent-soft)"
                          : isActiveRow
                            ? "var(--surface-hover)"
                            : !isCustom && item.day?.isWeekend
                              ? "var(--surface-subtle)"
                              : "var(--surface)",
                      }}
                      className={`sticky left-0 z-10 h-[34px] border-b border-r border-hairline px-2 text-left font-mono text-xs font-normal tabular-nums ${
                        isToday
                          ? "border-l-[3px] border-l-accent font-bold text-accent-text"
                          : isCustom
                            ? "border-l-[3px] border-l-sage/70 text-sage-text"
                            : "text-muted-text"
                      }`}
                    >
                      {isCustom && item.customRow ? (
                        <input
                          type="text"
                          aria-label={`Rename custom row ${item.customRow.label}`}
                          value={item.customRow.label}
                          onChange={(e) =>
                            onRenameCustomRow(item.customRow!.id, e.target.value)
                          }
                          onFocus={() => onGuideSection("custom_rows")}
                          className="w-full min-w-0 bg-transparent font-sans text-xs font-medium text-sage-text focus:bg-surface focus:outline-none"
                        />
                      ) : (
                        <div className="flex items-center justify-between cursor-pointer">
                          <span>{item.day?.dayPadded}</span>
                          <span className="text-[11px] opacity-75">
                            {item.day?.weekdayLetter}
                          </span>
                        </div>
                      )}
                    </th>

                    {/* Optional Weight (kg) Cell */}
                    {showWeightColumn && (
                      <td
                        onMouseEnter={() => {
                          onGuideSection("weight");
                          setHoveredCol(0);
                        }}
                        onContextMenu={(e) =>
                          openContextMenu(e, { isWeight: true, rowItem: item })
                        }
                        title={`Weight (kg) · ${item.key}`}
                        className="h-[34px] border-b border-r border-hairline p-0 align-middle"
                      >
                        {isEditingWeight ? (
                          <input
                            ref={inlineInputRef}
                            type="number"
                            step="0.1"
                            min="0"
                            max="500"
                            aria-label={`Weight kg for ${item.key}`}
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
                            className="no-spinners h-[33px] w-full bg-surface px-1 text-center font-mono text-[13px] font-semibold text-sage-text tabular-nums outline-2 -outline-offset-2 outline-accent"
                          />
                        ) : (
                          <button
                            ref={(el) => {
                              cellBtnRefs.current[`${rowIdx}:0`] = el;
                            }}
                            type="button"
                            data-matrix-cell="true"
                            aria-label={`Weight on ${item.key}: ${weight !== null ? `${weight} kg` : "empty"}`}
                            onClick={() => {
                              onSelectActiveDay(item.key);
                              onGuideSection("weight");
                              beginEditWeight(rowIdx, item.key);
                            }}
                            onFocus={() => {
                              onFocusCell({ row: rowIdx, col: 0 });
                              onSelectActiveDay(item.key);
                              onGuideSection("weight");
                            }}
                            className={`flex h-[33px] w-full items-center justify-center font-mono text-[13px] tabular-nums transition-colors hover:bg-surface-hover cursor-text ${
                              weight !== null
                                ? "font-medium text-sage-text"
                                : "text-muted/45"
                            } ${isFocusedWeight ? "matrix-cell-focused" : ""}`}
                          >
                            {weight !== null ? weight.toFixed(1) : "·"}
                          </button>
                        )}
                      </td>
                    )}

                    {/* Dynamic Topic Cells */}
                    {activeTopics.map((topic, tIdx) => {
                      const colIdx = weightOffset + tIdx;
                      const activeOnDay = isCustom
                        ? true
                        : isTopicActiveOnDate(topic, item.key);
                      const entry = topicEntries[makeEntryKey(topic.id, item.key)];
                      const isFocused =
                        focusedCell?.row === rowIdx && focusedCell.col === colIdx;
                      const isEditing =
                        editingCell?.row === rowIdx && editingCell.col === colIdx;

                      if (!activeOnDay) {
                        return (
                          <td
                            key={topic.id}
                            className="h-[34px] border-b border-r border-hairline p-0 text-center align-middle"
                          >
                            <button
                              ref={(el) => {
                                cellBtnRefs.current[`${rowIdx}:${colIdx}`] = el;
                              }}
                              type="button"
                              aria-label={`${topic.name} inactive on ${item.key}`}
                              onFocus={() => {
                                onFocusCell({ row: rowIdx, col: colIdx });
                                onSelectActiveDay(item.key);
                              }}
                              className={`flex h-[33px] w-full items-center justify-center font-mono text-xs text-muted/40 ${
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
                            onMouseEnter={() => {
                              onGuideSection("columns");
                              setHoveredCol(colIdx);
                            }}
                            onContextMenu={(e) =>
                              openContextMenu(e, { topic, rowItem: item })
                            }
                            title={`${topic.name} (Y/N) · ${item.key}`}
                            className="h-[34px] border-b border-r border-hairline p-0 align-middle"
                          >
                            <button
                              ref={(el) => {
                                cellBtnRefs.current[`${rowIdx}:${colIdx}`] = el;
                              }}
                              type="button"
                              data-matrix-cell="true"
                              aria-label={`${topic.name} on ${item.key}: ${
                                status === "done"
                                  ? "done"
                                  : status === "skipped"
                                    ? "grace day skipped"
                                    : "empty"
                              }`}
                              onClick={() => {
                                onSelectActiveDay(item.key);
                                onFocusCell({ row: rowIdx, col: colIdx });
                                onCycleBinary(topic.id, item.key);
                              }}
                              onFocus={() => {
                                onFocusCell({ row: rowIdx, col: colIdx });
                                onSelectActiveDay(item.key);
                                onGuideSection("columns");
                              }}
                              className={`flex h-[33px] w-full items-center justify-center font-mono text-sm font-bold tabular-nums transition-colors cursor-pointer ${
                                status === "done"
                                  ? "bg-accent-soft text-accent-text hover:opacity-90"
                                  : status === "skipped"
                                    ? "bg-surface-subtle text-muted hover:bg-surface-hover"
                                    : "text-transparent hover:bg-surface-hover hover:text-muted/45"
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
                          onMouseEnter={() => {
                            onGuideSection("columns");
                            setHoveredCol(colIdx);
                          }}
                          onContextMenu={(e) =>
                            openContextMenu(e, { topic, rowItem: item })
                          }
                          title={`${topic.name} (${
                            topic.type === "numeric"
                              ? `Target ${topic.target_value}${topic.unit ? ` ${topic.unit}` : ""}`
                              : `0–5 (goal ${topic.target_value}/5)`
                          }) · ${item.key}`}
                          className="relative h-[34px] border-b border-r border-hairline p-0 align-middle"
                        >
                          {isEditing ? (
                            <input
                              ref={inlineInputRef}
                              type="number"
                              step={topic.type === "score" ? "1" : "any"}
                              min="0"
                              max={topic.type === "score" ? "5" : undefined}
                              aria-label={`${topic.name} value for ${item.key}`}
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
                                  onToggleGrace(topic.id, item.key);
                                  onStartEditing(null);
                                  window.requestAnimationFrame(() =>
                                    cellBtnRefs.current[`${rowIdx}:${colIdx}`]?.focus(),
                                  );
                                }
                              }}
                              className="no-spinners h-[33px] w-full bg-surface px-1 text-center font-mono text-[13px] font-semibold text-sage-text tabular-nums outline-2 -outline-offset-2 outline-accent"
                            />
                          ) : (
                            <button
                              ref={(el) => {
                                cellBtnRefs.current[`${rowIdx}:${colIdx}`] = el;
                              }}
                              type="button"
                              data-matrix-cell="true"
                              aria-label={`${topic.name} on ${item.key}: ${
                                isSkipped
                                  ? "grace day skipped"
                                  : numVal !== null
                                    ? `${numVal}${topic.unit ? ` ${topic.unit}` : ""}`
                                    : "empty"
                              }`}
                              onClick={() => {
                                onSelectActiveDay(item.key);
                                onGuideSection("columns");
                                beginEditNumeric(rowIdx, colIdx, topic, item.key);
                              }}
                              onFocus={() => {
                                onFocusCell({ row: rowIdx, col: colIdx });
                                onSelectActiveDay(item.key);
                                onGuideSection("columns");
                              }}
                              className={`relative flex h-[33px] w-full flex-col items-center justify-center overflow-hidden font-mono text-[13px] tabular-nums transition-colors hover:bg-surface-hover cursor-text ${
                                isSkipped
                                  ? "bg-surface-subtle font-bold text-muted"
                                  : metTarget
                                    ? "bg-sage-soft font-semibold text-sage-text"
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
                                  className="absolute bottom-0 left-0 h-[3px] transition-all"
                                  style={{
                                    width: `${pctFill}%`,
                                    backgroundColor: metTarget
                                      ? "var(--sage)"
                                      : "var(--accent)",
                                    opacity: metTarget ? 0.95 : 0.7,
                                  }}
                                />
                              )}
                            </button>
                          )}
                        </td>
                      );
                    })}

                    {/* Spacer cell aligned under "+ Add Col" */}
                    <td
                      aria-hidden="true"
                      className="h-[34px] border-b border-r border-hairline bg-surface-subtle/20 p-0"
                    />

                    {/* 0–5 Daily Score Dot Plot Cell */}
                    <td
                      ref={(el) => {
                        plotTdRefs.current[rowIdx] = el;
                      }}
                      onMouseEnter={() => {
                        onGuideSection("dotplot");
                        setHoveredCol(scoreColIdx);
                      }}
                      onContextMenu={(e) =>
                        openContextMenu(e, { rowItem: item })
                      }
                      title={`Daily Score (0–5) · ${item.key}`}
                      style={{ width: PLOT_WIDTH, minWidth: PLOT_WIDTH }}
                      className={`relative h-[34px] border-b border-hairline p-0 align-middle ${
                        focusedCell?.row === rowIdx && focusedCell.col === scoreColIdx
                          ? "matrix-cell-focused"
                          : ""
                      }`}
                    >
                      <div className="relative z-[2] grid h-[33px] w-full grid-cols-6">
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
                              aria-label={`Daily score ${scoreVal} of 5 for ${item.key}`}
                              aria-pressed={isSelected}
                              onFocus={() => {
                                onFocusCell({ row: rowIdx, col: scoreColIdx });
                                onSelectActiveDay(item.key);
                                onGuideSection("dotplot");
                              }}
                              onClick={() => {
                                onSelectActiveDay(item.key);
                                onFocusCell({ row: rowIdx, col: scoreColIdx });
                                onSetDailyScore(
                                  item.key,
                                  isSelected ? null : scoreVal,
                                );
                              }}
                              className="group/dot relative flex h-full w-full items-center justify-center focus:outline-none cursor-pointer"
                            >
                              <span
                                aria-hidden="true"
                                className="pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-hairline/55"
                              />
                              {isSelected ? (
                                <span
                                  aria-hidden="true"
                                  className="relative z-[3] h-3 w-3 rounded-full bg-sage ring-2 ring-surface"
                                />
                              ) : (
                                <span
                                  aria-hidden="true"
                                  className="relative z-[3] h-2 w-2 rounded-full bg-transparent transition-colors group-hover/dot:bg-sage/45"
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
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={0.9}
                points={polylinePoints}
              />
            </svg>
          )}
        </div>
      </div>

      {/* Bottom "+ Add Row / + N Rows" Bar */}
      <div
        onMouseEnter={() => onGuideSection("custom_rows")}
        className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-hairline bg-surface-subtle px-3.5 py-2"
      >
        <div className="flex items-center gap-2 text-xs text-muted-text">
          <span className="font-semibold uppercase tracking-wide">Add Rows</span>
          <SectionHelpTip sectionId="custom_rows" onInspect={onGuideSection} />
          <span className="hidden text-muted-subtle sm:inline">
            ({customRows.length} custom added)
          </span>
          {hiddenDaysCount > 0 && (
            <button
              type="button"
              onClick={onRestoreHiddenDays}
              className="rounded border border-accent/40 bg-accent-soft px-2 py-0.5 text-xs font-semibold text-accent-text hover:opacity-90 cursor-pointer"
            >
              Restore {hiddenDaysCount} removed {hiddenDaysCount === 1 ? "day" : "days"}
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            aria-label="Custom row label prefix"
            value={rowPrefixInput}
            onChange={(e) => setRowPrefixInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleAddRows();
            }}
            placeholder="Row label (optional)"
            className="h-8 w-40 rounded-md border border-hairline-strong bg-surface px-2.5 text-[13px] text-ink placeholder:text-muted/70"
          />
          <label className="inline-flex items-center gap-1.5 text-xs text-muted-subtle">
            <span>N:</span>
            <input
              type="number"
              min="1"
              max="50"
              aria-label="Number of custom rows to add"
              value={rowCountInput}
              onChange={(e) => setRowCountInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleAddRows();
              }}
              className="no-spinners h-8 w-14 rounded-md border border-hairline-strong bg-surface px-1.5 text-center text-sm font-semibold text-sage-text tabular-nums"
            />
          </label>
          <button
            type="button"
            onClick={handleAddRows}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-sage/50 bg-sage-soft px-3 text-xs font-semibold text-sage-text hover:opacity-90 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              Add {Math.max(1, Number.parseInt(rowCountInput, 10) || 1) > 1 ? `${Math.min(50, Number.parseInt(rowCountInput, 10) || 1)} Rows` : "Row"}
            </span>
          </button>
        </div>
      </div>
      {/* Right-Click Context Menu for Row & Column Deletion */}
      {contextMenu && (
        <div
          ref={contextMenuRef}
          role="menu"
          aria-label="Row and column actions"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          className="fixed z-50 w-56 rounded-lg border border-hairline-strong bg-surface p-1.5 shadow-xl"
        >
          {contextMenu.topic && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onDeleteTopic(contextMenu.topic!.id);
                setContextMenu(null);
              }}
              className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm font-medium text-danger transition-colors hover:bg-danger-soft cursor-pointer"
            >
              <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">
                Delete column &ldquo;{contextMenu.topic.name}&rdquo;
              </span>
            </button>
          )}

          {contextMenu.isWeight && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onToggleWeightColumn();
                setContextMenu(null);
              }}
              className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm font-medium text-ink transition-colors hover:bg-surface-hover cursor-pointer"
            >
              <Trash2 className="h-4 w-4 shrink-0 text-danger" aria-hidden="true" />
              <span>Hide Weight (kg) column</span>
            </button>
          )}

          {(contextMenu.topic || contextMenu.isWeight) && contextMenu.rowItem && (
            <div className="my-1 h-px bg-hairline" />
          )}

          {contextMenu.rowItem && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                const row = contextMenu.rowItem!;
                if (row.isCustom && row.customRow) {
                  onDeleteCustomRow(row.customRow.id);
                } else {
                  onHideDayRow(row.key);
                }
                setContextMenu(null);
              }}
              className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm font-medium text-danger transition-colors hover:bg-danger-soft cursor-pointer"
            >
              <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">
                Delete row{" "}
                {contextMenu.rowItem.isCustom && contextMenu.rowItem.customRow
                  ? `"${contextMenu.rowItem.customRow.label}"`
                  : contextMenu.rowItem.day?.dayPadded ?? contextMenu.rowItem.key}
              </span>
            </button>
          )}
        </div>
      )}
    </section>
  );
}
