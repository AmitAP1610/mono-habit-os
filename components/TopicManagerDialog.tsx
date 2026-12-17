"use client";

import { useEffect, useRef, useState } from "react";
import {
  Archive,
  ArrowDown,
  ArrowUp,
  Check,
  Download,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type { ParsedCsvTopicRow, Topic, TopicType } from "@/types/habit";
import {
  getFirstDayOfMonth,
  getLastDayOfMonth,
  getLastDayOfPrevMonth,
  getMonthLabel,
} from "@/lib/date";
import {
  parseTopicsCsv,
  SAMPLE_TOPICS_CSV,
  triggerFileDownload,
} from "@/lib/csv";

type ManagerTab = "manage" | "add" | "csv";

const TOPIC_COLORS = [
  "#D97706",
  "#059669",
  "#0284C7",
  "#7C3AED",
  "#DC2626",
  "#57534E",
] as const;

interface TopicManagerDialogProps {
  open: boolean;
  monthKey: string;
  topics: Topic[];
  onClose: () => void;
  onAddTopic: (input: Omit<Topic, "id" | "user_id" | "sort_order">) => void;
  onUpdateTopic: (id: string, patch: Partial<Topic>) => void;
  onReorderTopic: (id: string, direction: "up" | "down") => void;
  onArchiveTopic: (id: string, archivedAt: string) => void;
  onRestoreTopic: (id: string) => void;
  onDeleteTopic: (id: string) => void;
  onBulkImportTopics: (rows: ParsedCsvTopicRow[], activeFrom: string) => number;
}

function attachLightDismissFallback(dialog: HTMLDialogElement, onClose: () => void) {
  if ("closedBy" in HTMLDialogElement.prototype) return () => {};
  let pressedOutside = false;
  const isOutside = (e: PointerEvent) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  const onDown = (e: PointerEvent) => {
    pressedOutside = isOutside(e);
  };
  const onUp = (e: PointerEvent) => {
    if (pressedOutside && isOutside(e)) onClose();
    pressedOutside = false;
  };
  dialog.addEventListener("pointerdown", onDown);
  dialog.addEventListener("pointerup", onUp);
  return () => {
    dialog.removeEventListener("pointerdown", onDown);
    dialog.removeEventListener("pointerup", onUp);
  };
}

export function TopicManagerDialog({
  open,
  monthKey,
  topics,
  onClose,
  onAddTopic,
  onUpdateTopic,
  onReorderTopic,
  onArchiveTopic,
  onRestoreTopic,
  onDeleteTopic,
  onBulkImportTopics,
}: TopicManagerDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState<ManagerTab>("manage");
  const [showArchived, setShowArchived] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [archivePromptId, setArchivePromptId] = useState<string | null>(null);
  const [deletePromptId, setDeletePromptId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    name: string;
    category: string;
    type: TopicType;
    target_value: string;
    unit: string;
    active_from: string;
    color: string;
  } | null>(null);

  // Add form state
  const [newName, setNewName] = useState("");
  const [newCategory, setNewCategory] = useState("Health");
  const [newType, setNewType] = useState<TopicType>("binary");
  const [newTarget, setNewTarget] = useState("1");
  const [newUnit, setNewUnit] = useState("");
  const [newColor, setNewColor] = useState<string>(TOPIC_COLORS[0]);
  const [newCount, setNewCount] = useState("1");
  const [customActiveFrom, setCustomActiveFrom] = useState<string | null>(null);
  const [addError, setAddError] = useState<string | null>(null);
  const newActiveFrom = customActiveFrom ?? getFirstDayOfMonth(monthKey);

  // CSV state
  const [csvText, setCsvText] = useState("");
  const [csvRows, setCsvRows] = useState<ParsedCsvTopicRow[]>([]);
  const [csvMessage, setCsvMessage] = useState<string | null>(null);
  const [skipDuplicates, setSkipDuplicates] = useState(true);

  const monthLabel = getMonthLabel(monthKey);
  const prevMonthEnd = getLastDayOfPrevMonth(monthKey);
  const currMonthEnd = getLastDayOfMonth(monthKey);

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
    const cleanupFallback = attachLightDismissFallback(dialog, () => dialog.close());
    return () => {
      dialog.removeEventListener("close", handleClose);
      cleanupFallback();
    };
  }, [onClose]);

  const sortedAll = [...topics].sort(
    (a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name),
  );
  const activeList = sortedAll.filter((t) => !t.archived_at);
  const archivedList = sortedAll.filter((t) => Boolean(t.archived_at));

  const startEdit = (t: Topic) => {
    setEditingId(t.id);
    setArchivePromptId(null);
    setEditDraft({
      name: t.name,
      category: t.category,
      type: t.type,
      target_value: String(t.target_value),
      unit: t.unit,
      active_from: t.active_from,
      color: t.color,
    });
  };

  const saveEdit = () => {
    if (!editingId || !editDraft) return;
    const name = editDraft.name.trim();
    if (!name) return;
    const parsedTarget = Number.parseFloat(editDraft.target_value);
    const safeTarget =
      editDraft.type === "binary"
        ? 1
        : Number.isFinite(parsedTarget) && parsedTarget > 0
          ? editDraft.type === "score"
            ? Math.min(5, parsedTarget)
            : parsedTarget
          : editDraft.type === "score"
            ? 4
            : 1;
    onUpdateTopic(editingId, {
      name,
      category: editDraft.category.trim() || "General",
      type: editDraft.type,
      target_value: safeTarget,
      unit: editDraft.type === "binary" ? "" : editDraft.unit.trim(),
      active_from: editDraft.active_from,
      color: editDraft.color,
    });
    setEditingId(null);
    setEditDraft(null);
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) {
      setAddError("Please enter a topic name.");
      return;
    }
    const targetNum = Number.parseFloat(newTarget);
    const safeTarget =
      newType === "binary"
        ? 1
        : Number.isFinite(targetNum) && targetNum > 0
          ? newType === "score"
            ? Math.min(5, targetNum)
            : targetNum
          : newType === "score"
            ? 4
            : 1;

    const count = Math.min(30, Math.max(1, Number.parseInt(newCount, 10) || 1));
    for (let i = 1; i <= count; i++) {
      onAddTopic({
        name: count === 1 ? trimmed : `${trimmed} ${i}`,
        category: newCategory.trim() || "General",
        type: newType,
        target_value: safeTarget,
        unit: newType === "binary" ? "" : newUnit.trim() || (newType === "score" ? "/5" : ""),
        color: newColor,
        active_from: newActiveFrom || getFirstDayOfMonth(monthKey),
        archived_at: null,
      });
    }
    setNewName("");
    setNewTarget(newType === "score" ? "4" : "1");
    setNewUnit("");
    setNewCount("1");
    setCustomActiveFrom(null);
    setAddError(null);
    setTab("manage");
  };

  const runCsvParse = (raw: string) => {
    setCsvText(raw);
    setCsvMessage(null);
    const existing = new Set(topics.map((t) => t.name.trim().toLowerCase()));
    setCsvRows(parseTopicsCsv(raw, existing));
  };

  const importableRows = csvRows.filter(
    (r) => !r.error && (!skipDuplicates || !r.isDuplicate),
  );

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby="topic-manager-title"
      className="mono-dialog"
    >
      {/* Dialog Header */}
      <div className="flex shrink-0 items-center justify-between border-b border-hairline bg-surface-subtle/60 px-5 py-3.5">
        <div>
          <h2 id="topic-manager-title" className="font-mono text-sm font-semibold text-ink">
            Topic Manager &amp; CSV Import
          </h2>
          <p className="text-[11px] text-muted-subtle">
            Archive topics safely without altering historical months.
          </p>
        </div>
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          aria-label="Close topic manager"
          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-hairline bg-surface text-muted-text hover:bg-surface-hover hover:text-ink cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Topic manager sections"
        className="flex shrink-0 gap-1 border-b border-hairline bg-surface px-5 pt-2"
      >
        {(
          [
            { id: "manage", label: `Manage (${activeList.length})` },
            { id: "add", label: "+ Add Topic" },
            { id: "csv", label: "Bulk CSV Upload" },
          ] as const
        ).map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.id)}
              className={`border-b-2 px-3 py-2 font-mono text-xs font-medium transition-colors cursor-pointer ${
                active
                  ? "border-accent text-accent-text"
                  : "border-transparent text-muted-text hover:text-ink"
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Body */}
      <div className="journal-scroll min-h-0 flex-1 overflow-y-auto p-5">
        {tab === "manage" && (
          <div className="space-y-4">
            <div className="space-y-2">
              {activeList.length === 0 ? (
                <p className="rounded-md border border-dashed border-hairline-strong p-6 text-center text-xs text-muted-text">
                  No active topics yet. Switch to &ldquo;+ Add Topic&rdquo; or &ldquo;Bulk CSV Upload&rdquo;.
                </p>
              ) : (
                activeList.map((topic, idx) => {
                  const isEditing = editingId === topic.id && editDraft;
                  const isArchivePrompt = archivePromptId === topic.id;
                  return (
                    <div
                      key={topic.id}
                      className="rounded-md border border-hairline bg-canvas/50 p-2.5 transition-colors hover:bg-surface-hover/50"
                    >
                      {isEditing ? (
                        <div className="space-y-2.5">
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                            <div className="sm:col-span-2">
                              <label className="mb-0.5 block font-mono text-[10px] text-muted-text">
                                Name
                              </label>
                              <input
                                type="text"
                                value={editDraft.name}
                                onChange={(e) =>
                                  setEditDraft({ ...editDraft, name: e.target.value })
                                }
                                className="w-full rounded border border-hairline-strong bg-surface px-2 py-1 text-xs text-ink"
                              />
                            </div>
                            <div>
                              <label className="mb-0.5 block font-mono text-[10px] text-muted-text">
                                Category
                              </label>
                              <input
                                type="text"
                                value={editDraft.category}
                                onChange={(e) =>
                                  setEditDraft({ ...editDraft, category: e.target.value })
                                }
                                className="w-full rounded border border-hairline-strong bg-surface px-2 py-1 text-xs text-ink"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                            <div>
                              <label className="mb-0.5 block font-mono text-[10px] text-muted-text">
                                Type
                              </label>
                              <select
                                value={editDraft.type}
                                onChange={(e) =>
                                  setEditDraft({
                                    ...editDraft,
                                    type: e.target.value as TopicType,
                                  })
                                }
                                className="w-full rounded border border-hairline-strong bg-surface px-2 py-1 text-xs text-ink"
                              >
                                <option value="binary">Binary</option>
                                <option value="numeric">Numeric</option>
                                <option value="score">Rating (0–5)</option>
                              </select>
                            </div>
                            <div>
                              <label className="mb-0.5 block font-mono text-[10px] text-muted-text">
                                Target
                              </label>
                              <input
                                type="number"
                                step="any"
                                min="0.1"
                                disabled={editDraft.type === "binary"}
                                value={editDraft.type === "binary" ? "1" : editDraft.target_value}
                                onChange={(e) =>
                                  setEditDraft({
                                    ...editDraft,
                                    target_value: e.target.value,
                                  })
                                }
                                className="w-full rounded border border-hairline-strong bg-surface px-2 py-1 text-xs text-ink disabled:opacity-50"
                              />
                            </div>
                            <div>
                              <label className="mb-0.5 block font-mono text-[10px] text-muted-text">
                                Unit
                              </label>
                              <input
                                type="text"
                                disabled={editDraft.type === "binary"}
                                value={editDraft.type === "binary" ? "" : editDraft.unit}
                                onChange={(e) =>
                                  setEditDraft({ ...editDraft, unit: e.target.value })
                                }
                                placeholder="L, hrs, pg"
                                className="w-full rounded border border-hairline-strong bg-surface px-2 py-1 text-xs text-ink disabled:opacity-50"
                              />
                            </div>
                            <div>
                              <label className="mb-0.5 block font-mono text-[10px] text-muted-text">
                                Active From
                              </label>
                              <input
                                type="date"
                                value={editDraft.active_from}
                                onChange={(e) =>
                                  setEditDraft({
                                    ...editDraft,
                                    active_from: e.target.value,
                                  })
                                }
                                className="w-full rounded border border-hairline-strong bg-surface px-1.5 py-1 text-[11px] text-ink"
                              />
                            </div>
                          </div>

                          <div className="flex items-center justify-between pt-1">
                            <div className="flex items-center gap-1.5">
                              {TOPIC_COLORS.map((hex) => (
                                <button
                                  key={hex}
                                  type="button"
                                  aria-label={`Color ${hex}`}
                                  onClick={() => setEditDraft({ ...editDraft, color: hex })}
                                  style={{ backgroundColor: hex }}
                                  className={`h-4 w-4 rounded-full cursor-pointer ${
                                    editDraft.color === hex
                                      ? "ring-2 ring-offset-2 ring-ink ring-offset-surface"
                                      : ""
                                  }`}
                                />
                              ))}
                            </div>
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingId(null);
                                  setEditDraft(null);
                                }}
                                className="rounded border border-hairline bg-surface px-2.5 py-1 text-xs text-ink hover:bg-surface-hover cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={saveEdit}
                                className="inline-flex items-center gap-1 rounded bg-accent px-2.5 py-1 text-xs font-medium text-white hover:opacity-90 cursor-pointer"
                              >
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                Save
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: topic.color }}
                              aria-hidden="true"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="truncate text-xs font-semibold text-ink">
                                  {topic.name}
                                </span>
                                <span className="rounded border border-hairline bg-surface px-1.5 py-0.5 font-mono text-[9.5px] text-muted-text">
                                  {topic.category}
                                </span>
                              </div>
                              <div className="font-mono text-[10.5px] text-muted-subtle tabular-nums">
                                {topic.type === "binary"
                                  ? "Binary (X / – / empty)"
                                  : topic.type === "numeric"
                                    ? `Numeric · Target ${topic.target_value}${topic.unit ? ` ${topic.unit}` : ""}`
                                    : `Rating Scale 0–5 · Goal ${topic.target_value}/5`}
                                {" · "}from {topic.active_from}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => onReorderTopic(topic.id, "up")}
                              aria-label={`Move ${topic.name} up`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded border border-hairline bg-surface text-muted-text hover:bg-surface-hover hover:text-ink disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === activeList.length - 1}
                              onClick={() => onReorderTopic(topic.id, "down")}
                              aria-label={`Move ${topic.name} down`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded border border-hairline bg-surface text-muted-text hover:bg-surface-hover hover:text-ink disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => startEdit(topic)}
                              aria-label={`Edit ${topic.name}`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded border border-hairline bg-surface text-muted-text hover:bg-surface-hover hover:text-ink cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDeletePromptId(null);
                                setArchivePromptId(isArchivePrompt ? null : topic.id);
                              }}
                              aria-label={`Archive ${topic.name}`}
                              title="Archive (preserves past months)"
                              className="inline-flex h-7 w-7 items-center justify-center rounded border border-hairline bg-surface text-muted-text hover:bg-accent-soft hover:text-accent-text cursor-pointer"
                            >
                              <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setArchivePromptId(null);
                                setDeletePromptId(deletePromptId === topic.id ? null : topic.id);
                              }}
                              aria-label={`Delete ${topic.name}`}
                              title="Delete permanently"
                              className="inline-flex h-7 w-7 items-center justify-center rounded border border-hairline bg-surface text-muted-text hover:bg-danger-soft hover:text-danger cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      )}

                      {deletePromptId === topic.id && !isEditing && (
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded border border-danger/35 bg-danger-soft px-2.5 py-2 text-[11px]">
                          <span className="text-ink">
                            Permanently delete <strong>{topic.name}</strong> and its logged cells?
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setDeletePromptId(null)}
                              className="rounded border border-hairline bg-surface px-2 py-1 text-[10.5px] font-medium text-ink hover:bg-surface-hover cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteTopic(topic.id);
                                setDeletePromptId(null);
                              }}
                              className="rounded bg-danger px-2 py-1 text-[10.5px] font-medium text-white hover:opacity-90 cursor-pointer"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      )}

                      {isArchivePrompt && !isEditing && (
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded border border-accent/35 bg-accent-soft/45 px-2.5 py-2 text-[11px]">
                          <span className="text-ink">
                            Set <code className="font-mono">archived_at</code> to keep history intact:
                          </span>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                onArchiveTopic(topic.id, prevMonthEnd);
                                setArchivePromptId(null);
                              }}
                              className="rounded border border-hairline bg-surface px-2 py-1 font-mono text-[10.5px] font-medium text-ink hover:bg-surface-hover cursor-pointer"
                            >
                              Hide from {monthLabel} ({prevMonthEnd})
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onArchiveTopic(topic.id, currMonthEnd);
                                setArchivePromptId(null);
                              }}
                              className="rounded bg-accent px-2 py-1 font-mono text-[10.5px] font-medium text-white hover:opacity-90 cursor-pointer"
                            >
                              Keep through {monthLabel} ({currMonthEnd})
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Archived Historical Topics */}
            {archivedList.length > 0 && (
              <div className="border-t border-hairline pt-3">
                <button
                  type="button"
                  onClick={() => setShowArchived((v) => !v)}
                  className="mb-2 flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-muted-subtle hover:text-ink cursor-pointer"
                >
                  <span>Archived Topics ({archivedList.length})</span>
                  <span className="text-[10px] font-normal normal-case">
                    {showArchived ? "Hide" : "Show"}
                  </span>
                </button>
                {showArchived && (
                  <div className="space-y-2">
                    {archivedList.map((topic) => (
                      <div
                        key={topic.id}
                        className="flex items-center justify-between rounded-md border border-dashed border-hairline-strong bg-surface-subtle/50 px-3 py-2"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-medium italic text-muted-text">
                              {topic.name}
                            </span>
                            <span className="font-mono text-[10px] text-muted-subtle">
                              {topic.category}
                            </span>
                          </div>
                          <div className="font-mono text-[10px] text-muted-subtle tabular-nums">
                            Active {topic.active_from} → Archived {topic.archived_at}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onRestoreTopic(topic.id)}
                          className="inline-flex items-center gap-1 rounded border border-hairline bg-surface px-2 py-1 text-[11px] font-medium text-ink hover:bg-surface-hover cursor-pointer"
                        >
                          <RotateCcw className="h-3 w-3" aria-hidden="true" />
                          Restore
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {tab === "add" && (
          <form onSubmit={handleAddSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="new-topic-name"
                  className="mb-1 block font-mono text-[10.5px] font-semibold uppercase tracking-wider text-muted-text"
                >
                  Topic Name *
                </label>
                <input
                  id="new-topic-name"
                  type="text"
                  autoFocus
                  value={newName}
                  onChange={(e) => {
                    setNewName(e.target.value);
                    setAddError(null);
                  }}
                  placeholder="e.g., Spanish Practice"
                  className="w-full rounded-md border border-hairline-strong bg-canvas px-3 py-2 text-xs text-ink focus:bg-surface"
                />
              </div>

              <div>
                <label
                  htmlFor="new-topic-category"
                  className="mb-1 block font-mono text-[10.5px] font-semibold uppercase tracking-wider text-muted-text"
                >
                  Category
                </label>
                <input
                  id="new-topic-category"
                  type="text"
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  placeholder="Health, Work, Mind…"
                  className="w-full rounded-md border border-hairline-strong bg-canvas px-3 py-2 text-xs text-ink focus:bg-surface"
                />
              </div>
            </div>

            <div>
              <span className="mb-1.5 block font-mono text-[10.5px] font-semibold uppercase tracking-wider text-muted-text">
                Tracking Type
              </span>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {(
                  [
                    {
                      value: "binary",
                      title: "Binary (Y/N)",
                      desc: "Done (X), Grace (–), or empty",
                    },
                    {
                      value: "numeric",
                      title: "Numeric Target",
                      desc: "Track value vs. daily goal & unit",
                    },
                    {
                      value: "score",
                      title: "Rating Scale (0–5)",
                      desc: "Daily quality or intensity score",
                    },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      setNewType(opt.value);
                      if (opt.value === "binary") {
                        setNewTarget("1");
                        setNewUnit("");
                        setNewColor("#D97706");
                      } else if (opt.value === "score") {
                        setNewTarget("4");
                        setNewUnit("/5");
                        setNewColor("#059669");
                      } else {
                        setNewTarget("30");
                        setNewUnit("min");
                        setNewColor("#059669");
                      }
                    }}
                    className={`rounded-md border p-2.5 text-left transition-colors cursor-pointer ${
                      newType === opt.value
                        ? "border-accent bg-accent-soft/50"
                        : "border-hairline bg-canvas/60 hover:bg-surface-hover"
                    }`}
                  >
                    <div className="text-xs font-semibold text-ink">{opt.title}</div>
                    <div className="mt-0.5 text-[10.5px] text-muted-subtle">{opt.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <label
                  htmlFor="new-topic-target"
                  className="mb-1 block font-mono text-[10.5px] font-semibold uppercase tracking-wider text-muted-text"
                >
                  Daily Target
                </label>
                <input
                  id="new-topic-target"
                  type="number"
                  step="any"
                  min="0.1"
                  max={newType === "score" ? 5 : undefined}
                  disabled={newType === "binary"}
                  value={newType === "binary" ? "1" : newTarget}
                  onChange={(e) => setNewTarget(e.target.value)}
                  className="w-full rounded-md border border-hairline-strong bg-canvas px-3 py-2 text-xs text-ink disabled:opacity-50 focus:bg-surface"
                />
              </div>

              <div>
                <label
                  htmlFor="new-topic-unit"
                  className="mb-1 block font-mono text-[10.5px] font-semibold uppercase tracking-wider text-muted-text"
                >
                  Unit
                </label>
                <input
                  id="new-topic-unit"
                  type="text"
                  disabled={newType === "binary"}
                  value={newType === "binary" ? "" : newUnit}
                  onChange={(e) => setNewUnit(e.target.value)}
                  placeholder={newType === "score" ? "/5" : "L, hrs, pg"}
                  className="w-full rounded-md border border-hairline-strong bg-canvas px-3 py-2 text-xs text-ink disabled:opacity-50 focus:bg-surface"
                />
              </div>

              <div>
                <label
                  htmlFor="new-topic-active-from"
                  className="mb-1 block font-mono text-[10.5px] font-semibold uppercase tracking-wider text-muted-text"
                >
                  Active From
                </label>
                <input
                  id="new-topic-active-from"
                  type="date"
                  value={newActiveFrom}
                  onChange={(e) => setCustomActiveFrom(e.target.value)}
                  className="w-full rounded-md border border-hairline-strong bg-canvas px-2.5 py-2 text-xs text-ink focus:bg-surface"
                />
              </div>

              <div>
                <label
                  htmlFor="new-topic-count"
                  className="mb-1 block font-mono text-[10.5px] font-semibold uppercase tracking-wider text-muted-text"
                >
                  Count (N)
                </label>
                <input
                  id="new-topic-count"
                  type="number"
                  min="1"
                  max="30"
                  value={newCount}
                  onChange={(e) => setNewCount(e.target.value)}
                  className="w-full rounded-md border border-hairline-strong bg-canvas px-2.5 py-2 font-mono text-xs font-semibold text-accent-text focus:bg-surface"
                />
              </div>
            </div>

            <div>
              <span className="mb-1.5 block font-mono text-[10.5px] font-semibold uppercase tracking-wider text-muted-text">
                Accent Color
              </span>
              <div className="flex items-center gap-2">
                {TOPIC_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Select color ${hex}`}
                    onClick={() => setNewColor(hex)}
                    style={{ backgroundColor: hex }}
                    className={`h-6 w-6 rounded-full cursor-pointer ${
                      newColor === hex
                        ? "ring-2 ring-offset-2 ring-ink ring-offset-surface"
                        : ""
                    }`}
                  />
                ))}
              </div>
            </div>

            {addError && (
              <p role="alert" className="text-xs font-medium text-danger">
                {addError}
              </p>
            )}

            <div className="flex justify-end gap-2 border-t border-hairline pt-3">
              <button
                type="button"
                onClick={() => setTab("manage")}
                className="rounded-md border border-hairline bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-hover cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3.5 py-1.5 text-xs font-medium text-white hover:opacity-90 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add {Math.max(1, Number.parseInt(newCount, 10) || 1) > 1 ? `${Math.min(30, Number.parseInt(newCount, 10) || 1)} Topics` : "Topic"}
              </button>
            </div>
          </form>
        )}

        {tab === "csv" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-hairline bg-surface-subtle/60 p-3">
              <div className="text-xs text-muted-text">
                Columns:{" "}
                <code className="rounded bg-surface px-1.5 py-0.5 font-mono text-[11px] text-ink border border-hairline">
                  Topic, Category, Type, Target, Unit
                </code>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    triggerFileDownload(
                      "mono-topics-template.csv",
                      SAMPLE_TOPICS_CSV,
                      "text/csv;charset=utf-8",
                    )
                  }
                  className="inline-flex items-center gap-1 rounded border border-hairline bg-surface px-2.5 py-1 text-[11px] font-medium text-ink hover:bg-surface-hover cursor-pointer"
                >
                  <Download className="h-3 w-3" aria-hidden="true" />
                  Template
                </button>
                <label className="inline-flex items-center gap-1 rounded bg-ink px-2.5 py-1 text-[11px] font-medium text-surface hover:opacity-90 cursor-pointer">
                  <Upload className="h-3 w-3" aria-hidden="true" />
                  <span>Upload .csv</span>
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = () => {
                        if (typeof reader.result === "string") {
                          runCsvParse(reader.result);
                        }
                      };
                      reader.readAsText(file);
                      e.target.value = "";
                    }}
                  />
                </label>
              </div>
            </div>

            <div>
              <label
                htmlFor="csv-paste-area"
                className="mb-1 flex items-center justify-between font-mono text-[10.5px] uppercase tracking-wider text-muted-text"
              >
                <span>Or paste CSV rows</span>
                <button
                  type="button"
                  onClick={() => runCsvParse(SAMPLE_TOPICS_CSV)}
                  className="font-mono text-[10.5px] normal-case tracking-normal text-accent-text hover:underline cursor-pointer"
                >
                  Load sample rows
                </button>
              </label>
              <textarea
                id="csv-paste-area"
                rows={5}
                value={csvText}
                onChange={(e) => runCsvParse(e.target.value)}
                placeholder={"Topic,Category,Type,Target,Unit\nMorning Sunlight,Health,binary,1,\nMobility Flow,Fitness,numeric,15,min"}
                className="w-full rounded-md border border-hairline-strong bg-canvas p-2.5 font-mono text-[11.5px] text-ink focus:bg-surface"
              />
            </div>

            {csvRows.length > 0 && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-medium text-ink tabular-nums">
                    Preview: {csvRows.length} rows ({importableRows.length} ready)
                  </span>
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-muted-text cursor-pointer">
                    <input
                      type="checkbox"
                      checked={skipDuplicates}
                      onChange={(e) => setSkipDuplicates(e.target.checked)}
                    />
                    Skip duplicate names
                  </label>
                </div>

                <div className="max-h-48 overflow-auto rounded-md border border-hairline">
                  <table className="w-full border-collapse text-left font-mono text-[11px]">
                    <thead className="sticky top-0 bg-surface-subtle text-[10px] uppercase text-muted-text">
                      <tr>
                        <th className="border-b border-hairline px-2 py-1.5">Topic</th>
                        <th className="border-b border-hairline px-2 py-1.5">Category</th>
                        <th className="border-b border-hairline px-2 py-1.5">Type</th>
                        <th className="border-b border-hairline px-2 py-1.5">Target</th>
                        <th className="border-b border-hairline px-2 py-1.5">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {csvRows.map((row) => (
                        <tr key={row.rowIndex} className="border-b border-hairline/70 last:border-b-0">
                          <td className="px-2 py-1.5 font-medium text-ink">{row.topic || "—"}</td>
                          <td className="px-2 py-1.5 text-muted-text">{row.category}</td>
                          <td className="px-2 py-1.5 text-muted-text">{row.type}</td>
                          <td className="px-2 py-1.5 tabular-nums text-muted-text">
                            {row.type === "binary" ? "1" : `${row.target} ${row.unit}`}
                          </td>
                          <td className="px-2 py-1.5">
                            {row.error ? (
                              <span className="text-danger">{row.error}</span>
                            ) : row.isDuplicate ? (
                              <span className="text-muted-subtle">Duplicate</span>
                            ) : (
                              <span className="text-sage-text">Ready</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {csvMessage && (
              <p className="rounded-md border border-sage/30 bg-sage-soft/50 px-3 py-2 text-xs font-medium text-sage-text">
                {csvMessage}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-3">
              <div className="flex items-center gap-2 text-[11px] text-muted-subtle">
                <label htmlFor="csv-active-from">Active from:</label>
                <input
                  id="csv-active-from"
                  type="date"
                  value={newActiveFrom}
                  onChange={(e) => setCustomActiveFrom(e.target.value)}
                  className="rounded border border-hairline-strong bg-canvas px-2 py-1 font-mono text-[11px] text-ink"
                />
              </div>
              <button
                type="button"
                disabled={importableRows.length === 0}
                onClick={() => {
                  const count = onBulkImportTopics(importableRows, newActiveFrom);
                  setCsvMessage(`Imported ${count} topic${count === 1 ? "" : "s"} into ${monthLabel}.`);
                  setCsvText("");
                  setCsvRows([]);
                }}
                className="inline-flex items-center gap-1.5 rounded-md bg-sage px-3.5 py-1.5 text-xs font-medium text-white hover:opacity-90 disabled:opacity-40 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                Import {importableRows.length} Topics
              </button>
            </div>
          </div>
        )}
      </div>
    </dialog>
  );
}
