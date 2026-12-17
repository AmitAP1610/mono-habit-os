"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { X } from "lucide-react";
import type { HabitStoreData } from "@/types/habit";
import {
  computeMonthAnalytics,
  computeYearlyHeatmap,
  type AnalyticsScope,
  type HeatmapCell,
} from "@/lib/analytics";
import {
  formatReadableDate,
  getMonthLabel,
  getMonthShortLabel,
} from "@/lib/date";

interface AnalyticsDrawerProps {
  open: boolean;
  data: HabitStoreData;
  monthKey: string;
  todayIso: string;
  onClose: () => void;
  onUpdateTargetWeight: (targetKg: number) => void;
}

const HEAT_COLORS: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: "var(--surface-subtle)",
  1: "color-mix(in oklab, var(--accent) 24%, var(--surface))",
  2: "color-mix(in oklab, var(--accent) 48%, var(--surface))",
  3: "color-mix(in oklab, var(--accent) 74%, var(--surface))",
  4: "var(--accent)",
};

export function AnalyticsDrawer({
  open,
  data,
  monthKey,
  todayIso,
  onClose,
  onUpdateTargetWeight,
}: AnalyticsDrawerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const [scope, setScope] = useState<AnalyticsScope>("mtd");
  const [targetWeightDraft, setTargetWeightDraft] = useState<string | null>(null);
  const [hoveredHeatCell, setHoveredHeatCell] = useState<HeatmapCell | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleClose = () => {
      dialog.returnValue = "";
      onClose();
    };
    dialog.addEventListener("close", handleClose);
    return () => dialog.removeEventListener("close", handleClose);
  }, [onClose]);

  // Recalculate instantly on every click/edit in the main sheet
  const analytics = useMemo(
    () => computeMonthAnalytics(data, monthKey, todayIso, scope),
    [data, monthKey, todayIso, scope],
  );

  const heatmap = useMemo(
    () => computeYearlyHeatmap(data, monthKey),
    [data, monthKey],
  );

  // Build 53-week grid columns for GitHub-style yearly heatmap
  const heatmapWeeks = useMemo(() => {
    const weeks: (HeatmapCell | null)[][] = [];
    if (heatmap.cells.length === 0) return weeks;
    const firstDow = heatmap.cells[0]!.dow;
    let currentWeek: (HeatmapCell | null)[] = Array(firstDow).fill(null);

    for (const cell of heatmap.cells) {
      currentWeek.push(cell);
      if (currentWeek.length === 7) {
        weeks.push(currentWeek);
        currentWeek = [];
      }
    }
    if (currentWeek.length > 0) {
      while (currentWeek.length < 7) currentWeek.push(null);
      weeks.push(currentWeek);
    }
    return weeks;
  }, [heatmap.cells]);

  const monthMarkers = useMemo(() => {
    const markers: { weekIdx: number; label: string }[] = [];
    let lastMonth = -1;
    heatmapWeeks.forEach((wk, wIdx) => {
      const firstReal = wk.find((c) => c !== null);
      if (firstReal && firstReal.month !== lastMonth) {
        lastMonth = firstReal.month;
        markers.push({ weekIdx: wIdx, label: getMonthShortLabel(firstReal.month) });
      }
    });
    return markers;
  }, [heatmapWeeks]);

  const donutData =
    analytics.overallPossibleUnits > 0
      ? [
          { name: "Done", value: analytics.overallDoneUnits, fill: "var(--accent)" },
          { name: "Left", value: analytics.overallLeftUnits, fill: "var(--border-strong)" },
        ]
      : [{ name: "Empty", value: 1, fill: "var(--border)" }];

  // Dynamic Y domain for weight chart so dashed target line & curve always fit comfortably
  const weights = analytics.trendPoints
    .map((p) => p.weight)
    .filter((w): w is number => w !== null);
  const weightMin =
    weights.length > 0
      ? Math.floor(Math.min(...weights, data.settings.target_weight_kg) - 0.8)
      : Math.floor(data.settings.target_weight_kg - 2);
  const weightMax =
    weights.length > 0
      ? Math.ceil(Math.max(...weights, data.settings.target_weight_kg) + 0.8)
      : Math.ceil(data.settings.target_weight_kg + 2);

  const monthLabel = getMonthLabel(monthKey);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="analytics-drawer-title"
      className="mono-drawer"
      onClick={(e) => {
        if (sheetRef.current && !sheetRef.current.contains(e.target as Node)) {
          dialogRef.current?.close();
        }
      }}
    >
      <div
        ref={sheetRef}
        className="flex h-full w-full flex-col bg-canvas text-ink"
      >
        {/* Header */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-hairline bg-surface px-5 py-3.5">
          <div>
            <h2 id="analytics-drawer-title" className="font-mono text-sm font-semibold text-ink">
              Live Analytics <span className="text-accent">{"//"}</span> {monthLabel}
            </h2>
            <p className="text-[11px] text-muted-subtle tabular-nums">
              {analytics.insightText}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div
              className="inline-flex rounded-md border border-hairline bg-canvas p-0.5 font-mono text-[10.5px]"
              role="group"
              aria-label="Calculation window"
            >
              <button
                type="button"
                onClick={() => setScope("mtd")}
                className={`rounded px-2 py-1 cursor-pointer ${
                  scope === "mtd"
                    ? "bg-surface font-semibold text-ink shadow-xs"
                    : "text-muted-text hover:text-ink"
                }`}
              >
                To Date
              </button>
              <button
                type="button"
                onClick={() => setScope("full")}
                className={`rounded px-2 py-1 cursor-pointer ${
                  scope === "full"
                    ? "bg-surface font-semibold text-ink shadow-xs"
                    : "text-muted-text hover:text-ink"
                }`}
              >
                Full Month
              </button>
            </div>
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label="Close analytics drawer"
              autoFocus
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-hairline bg-surface text-muted-text hover:bg-surface-hover hover:text-ink cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Scrollable Charts Area */}
        <div className="journal-scroll grid-paper min-h-0 flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Row 1: Donut + Weekly Comparison */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* 1. Overall Monthly Score Donut */}
            <div className="rounded-lg border border-hairline bg-surface p-4">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-muted-text">
                  1. Overall Monthly Score
                </h3>
                <span className="font-mono text-[10px] text-muted-subtle tabular-nums">
                  {analytics.overallGraceDays} grace excluded
                </span>
              </div>

              <div className="relative h-[185px] w-full">
                {open && (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={donutData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={56}
                        outerRadius={78}
                        paddingAngle={analytics.overallPossibleUnits > 0 ? 2 : 0}
                        startAngle={90}
                        endAngle={-270}
                        stroke="none"
                        isAnimationActive={false}
                      >
                        {donutData.map((entry) => (
                          <Cell key={entry.name} fill={entry.fill} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          background: "var(--surface)",
                          border: "1px solid var(--border)",
                          borderRadius: 6,
                          fontSize: 11,
                          fontFamily: "var(--font-mono)",
                          color: "var(--ink)",
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                )}
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="font-mono text-2xl font-bold text-ink tabular-nums">
                    {analytics.overallPct}%
                  </span>
                  <span className="font-mono text-[10px] text-muted-subtle">
                    {analytics.overallDoneUnits}/{analytics.overallPossibleUnits}
                  </span>
                </div>
              </div>

              <div className="mt-1 flex items-center justify-center gap-4 font-mono text-[11px] text-muted-text tabular-nums">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-accent" aria-hidden="true" />
                  Done: {analytics.overallDoneUnits}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-hairline-strong" aria-hidden="true" />
                  Left: {analytics.overallLeftUnits}
                </span>
              </div>
            </div>

            {/* 2. Weekly Progress Comparison Bar Chart */}
            <div className="rounded-lg border border-hairline bg-surface p-4">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-muted-text">
                  2. Weekly Progress (W1–W5)
                </h3>
                <span className="font-mono text-[10px] text-muted-subtle">
                  % completion
                </span>
              </div>

              <div className="h-[205px] w-full">
                {open && (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={analytics.weeklyBars}
                      margin={{ top: 10, right: 6, left: -24, bottom: 0 }}
                    >
                      <CartesianGrid
                        stroke="var(--border)"
                        strokeDasharray="3 3"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="week"
                        tick={{ fontSize: 10, fill: "var(--muted-text)" }}
                        axisLine={{ stroke: "var(--border)" }}
                        tickLine={false}
                      />
                      <YAxis
                        domain={[0, 100]}
                        tick={{ fontSize: 10, fill: "var(--muted-text)" }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        formatter={(value, _name, item) => [
                          `${value}% (${item.payload.done}/${item.payload.total})`,
                          "Completion",
                        ]}
                        contentStyle={{
                          background: "var(--surface)",
                          border: "1px solid var(--border)",
                          borderRadius: 6,
                          fontSize: 11,
                          fontFamily: "var(--font-mono)",
                          color: "var(--ink)",
                        }}
                      />
                      <Bar
                        dataKey="pct"
                        fill="var(--accent)"
                        radius={[3, 3, 0, 0]}
                        maxBarSize={34}
                        isAnimationActive={false}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          </div>

          {/* 3. Topic Leaderboard */}
          <div className="rounded-lg border border-hairline bg-surface p-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-muted-text">
                3. Topic Leaderboard
              </h3>
              <div className="hidden grid-cols-[64px_64px_64px_46px] gap-2 font-mono text-[9.5px] uppercase tracking-wider text-muted-subtle sm:grid text-right">
                <span>Goal</span>
                <span>Done</span>
                <span>Left</span>
                <span>%</span>
              </div>
            </div>

            <div className="space-y-2.5">
              {analytics.leaderboard.length === 0 ? (
                <p className="text-xs text-muted-subtle">No active topics in this month.</p>
              ) : (
                analytics.leaderboard.map((row) => {
                  const pct = row.pct ?? 0;
                  const barColor =
                    row.topic.type === "binary" ? "var(--accent)" : "var(--sage)";
                  return (
                    <div key={row.topic.id} className="space-y-1">
                      <div className="grid grid-cols-1 items-center gap-1 sm:grid-cols-[1fr_64px_64px_64px_46px] sm:gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: barColor }}
                            aria-hidden="true"
                          />
                          <span className="truncate text-xs font-medium text-ink">
                            {row.topic.name}
                          </span>
                          {row.topic.archived_at && (
                            <span className="rounded bg-surface-subtle px-1 py-0.5 font-mono text-[9px] text-muted-subtle">
                              arch
                            </span>
                          )}
                          {row.skippedCount > 0 && (
                            <span className="font-mono text-[9.5px] text-muted-subtle">
                              {row.skippedCount}–
                            </span>
                          )}
                        </div>
                        <div className="flex justify-between font-mono text-[11px] tabular-nums sm:contents sm:text-right">
                          <span className="text-muted-subtle">
                            <span className="sm:hidden">G: </span>
                            {row.goalLabel}
                          </span>
                          <span className="text-ink font-medium">
                            <span className="sm:hidden">D: </span>
                            {row.doneLabel}
                          </span>
                          <span className="text-muted-text">
                            <span className="sm:hidden">L: </span>
                            {row.leftLabel}
                          </span>
                          <span
                            className={`font-semibold ${
                              row.pct === null
                                ? "text-muted-subtle"
                                : pct >= 80
                                  ? "text-sage-text"
                                  : pct >= 55
                                    ? "text-accent-text"
                                    : "text-muted-text"
                            }`}
                          >
                            {row.pct === null ? "—" : `${pct}%`}
                          </span>
                        </div>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle">
                        <div
                          className="h-full rounded-full transition-[width] duration-200"
                          style={{
                            width: `${Math.min(100, pct)}%`,
                            backgroundColor: barColor,
                          }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* 4. Weight & Daily Score Trend Line */}
          <div className="rounded-lg border border-hairline bg-surface p-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-muted-text">
                4. Weight &amp; Daily Score Trend
              </h3>
              <div className="flex items-center gap-2 font-mono text-[10.5px] text-muted-subtle">
                <label htmlFor="target-weight-input">Target (kg):</label>
                <input
                  id="target-weight-input"
                  type="number"
                  step="0.5"
                  min="20"
                  max="300"
                  value={targetWeightDraft ?? String(data.settings.target_weight_kg)}
                  onChange={(e) => {
                    setTargetWeightDraft(e.target.value);
                    const n = Number.parseFloat(e.target.value);
                    if (!Number.isNaN(n) && n >= 20 && n <= 300) {
                      onUpdateTargetWeight(n);
                    }
                  }}
                  onBlur={() => setTargetWeightDraft(null)}
                  className="no-spinners w-14 rounded border border-hairline bg-canvas px-1.5 py-0.5 text-center text-[11px] font-semibold text-sage-text tabular-nums"
                />
              </div>
            </div>

            <div className="h-[225px] w-full">
              {open && (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={analytics.trendPoints}
                    margin={{ top: 10, right: 8, left: -16, bottom: 0 }}
                  >
                    <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="day"
                      tick={{ fontSize: 10, fill: "var(--muted-text)" }}
                      axisLine={{ stroke: "var(--border)" }}
                      tickLine={false}
                      interval="preserveStartEnd"
                    />
                    <YAxis
                      yAxisId="weight"
                      domain={[weightMin, weightMax]}
                      tick={{ fontSize: 10, fill: "var(--sage-text)" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      yAxisId="score"
                      orientation="right"
                      domain={[0, 5]}
                      ticks={[0, 1, 2, 3, 4, 5]}
                      tick={{ fontSize: 10, fill: "var(--accent-text)" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        background: "var(--surface)",
                        border: "1px solid var(--border)",
                        borderRadius: 6,
                        fontSize: 11,
                        fontFamily: "var(--font-mono)",
                        color: "var(--ink)",
                      }}
                      labelFormatter={(d) => `${monthLabel} ${d}`}
                    />
                    <ReferenceLine
                      yAxisId="weight"
                      y={data.settings.target_weight_kg}
                      stroke="var(--sage)"
                      strokeDasharray="5 4"
                      strokeOpacity={0.75}
                      label={{
                        value: `Goal ${data.settings.target_weight_kg}kg`,
                        position: "insideTopRight",
                        fill: "var(--sage-text)",
                        fontSize: 10,
                      }}
                    />
                    <Line
                      yAxisId="weight"
                      type="monotone"
                      dataKey="weight"
                      name="Weight (kg)"
                      stroke="var(--sage)"
                      strokeWidth={2}
                      dot={{ r: 2.5, fill: "var(--sage)" }}
                      connectNulls
                      isAnimationActive={false}
                    />
                    <Line
                      yAxisId="score"
                      type="monotone"
                      dataKey="score"
                      name="Daily Score"
                      stroke="var(--accent)"
                      strokeWidth={1.75}
                      strokeDasharray="2 2"
                      dot={{ r: 2, fill: "var(--accent)" }}
                      connectNulls
                      isAnimationActive={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </div>

            <div className="mt-2 flex flex-wrap items-center justify-center gap-4 font-mono text-[10.5px] text-muted-text">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-4 bg-sage" aria-hidden="true" /> Weight (kg)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0 w-4 border-t-2 border-dashed border-sage" aria-hidden="true" /> Target Weight
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-4 bg-accent" aria-hidden="true" /> Daily Score (0–5)
              </span>
            </div>
          </div>

          {/* 5. Contribution Heatmap (Yearly Consistency Overview) */}
          <div className="rounded-lg border border-hairline bg-surface p-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-muted-text">
                5. {heatmap.year} Consistency Heatmap
              </h3>
              <span className="font-mono text-[10.5px] text-muted-subtle tabular-nums">
                {heatmap.loggedDays} active days logged
              </span>
            </div>

            <div className="journal-scroll overflow-x-auto pb-1">
              <div className="w-max">
                {/* Month labels */}
                <div className="relative mb-1 h-4 text-[9.5px] font-mono text-muted-subtle">
                  {monthMarkers.map((m) => (
                    <span
                      key={m.label + m.weekIdx}
                      className="absolute top-0"
                      style={{ left: m.weekIdx * 13 }}
                    >
                      {m.label}
                    </span>
                  ))}
                </div>

                {/* Week columns */}
                <div className="flex gap-[2px]">
                  {heatmapWeeks.map((week, wIdx) => (
                    <div key={wIdx} className="flex flex-col gap-[2px]">
                      {week.map((cell, dIdx) =>
                        cell ? (
                          <button
                            key={cell.iso}
                            type="button"
                            aria-label={`${cell.iso}: ${
                              cell.pct === null ? "no data" : `${cell.pct}% complete`
                            }`}
                            onMouseEnter={() => setHoveredHeatCell(cell)}
                            onFocus={() => setHoveredHeatCell(cell)}
                            onMouseLeave={() => setHoveredHeatCell(null)}
                            style={{ backgroundColor: HEAT_COLORS[cell.level] }}
                            className={`h-[11px] w-[11px] rounded-[2px] border border-hairline/40 transition-transform hover:scale-125 cursor-pointer ${
                              cell.iso === todayIso ? "ring-1 ring-ink" : ""
                            }`}
                          />
                        ) : (
                          <span key={dIdx} className="h-[11px] w-[11px]" />
                        ),
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-mono text-muted-subtle">
              <span className="min-h-4 truncate">
                {hoveredHeatCell
                  ? `${formatReadableDate(hoveredHeatCell.iso)} — ${
                      hoveredHeatCell.pct === null
                        ? "No logs"
                        : `${hoveredHeatCell.pct}% (${hoveredHeatCell.doneCount}/${hoveredHeatCell.totalCount})`
                    }${hoveredHeatCell.moment ? ` · "${hoveredHeatCell.moment}"` : ""}`
                  : "Hover any cell to inspect day consistency."}
              </span>
              <div className="flex items-center gap-1 shrink-0">
                <span>Less</span>
                {([0, 1, 2, 3, 4] as const).map((lvl) => (
                  <span
                    key={lvl}
                    className="h-[10px] w-[10px] rounded-[2px] border border-hairline/40"
                    style={{ backgroundColor: HEAT_COLORS[lvl] }}
                    aria-hidden="true"
                  />
                ))}
                <span>More</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </dialog>
  );
}
