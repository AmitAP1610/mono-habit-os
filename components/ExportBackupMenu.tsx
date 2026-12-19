"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  Cloud,
  Download,
  Eraser,
  FileSpreadsheet,
  FileJson,
  Sparkles,
  Upload,
} from "lucide-react";

interface ExportBackupMenuProps {
  monthLabel: string;
  supabaseConfigured: boolean;
  onExportMonthCsv: () => void;
  onExportJsonBackup: () => void;
  onRestoreJsonFile: (file: File) => void;
  onOpenSyncDialog: () => void;
  onLoadSampleDemo: () => void;
  onClearAllBlank: () => void;
}

export function ExportBackupMenu({
  monthLabel,
  supabaseConfigured,
  onExportMonthCsv,
  onExportJsonBackup,
  onRestoreJsonFile,
  onOpenSyncDialog,
  onLoadSampleDemo,
  onClearAllBlank,
}: ExportBackupMenuProps) {
  const [open, setOpen] = useState(false);
  const [confirmMode, setConfirmMode] = useState<"clear" | "demo" | null>(null);
  const menuId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setConfirmMode(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        setConfirmMode(null);
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          setConfirmMode(null);
        }}
        aria-expanded={open}
        aria-controls={menuId}
        aria-haspopup="menu"
        className="inline-flex h-9 items-center gap-1.5 rounded-md border border-hairline bg-surface px-3 text-sm font-medium text-ink transition-colors hover:bg-surface-hover cursor-pointer"
      >
        <Download className="h-4 w-4 text-muted-text" aria-hidden="true" />
        <span className="hidden lg:inline">Export / Backup</span>
        <span className="sr-only sm:not-sr-only sm:inline lg:hidden">Backup</span>
      </button>

      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        aria-label="Restore JSON backup file"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onRestoreJsonFile(file);
          e.target.value = "";
          setOpen(false);
        }}
      />

      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label="Export and backup actions"
          className="fixed inset-x-3 top-28 z-50 max-h-[calc(100dvh-8rem)] overflow-y-auto rounded-lg border border-hairline bg-surface p-2 shadow-lg md:absolute md:inset-x-auto md:right-0 md:top-[calc(100%+6px)] md:max-h-none md:w-72 md:overflow-visible"
        >
          <div className="px-2.5 py-1.5 text-xs font-semibold uppercase tracking-wide text-muted-subtle">
            Export &amp; Restore
          </div>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onExportMonthCsv();
              setOpen(false);
            }}
            className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm text-ink transition-colors hover:bg-surface-hover cursor-pointer"
          >
            <FileSpreadsheet className="h-4 w-4 shrink-0 text-sage-text" aria-hidden="true" />
            <div>
              <div className="font-medium">Export Month CSV</div>
              <div className="text-xs text-muted-subtle">{monthLabel} sheet</div>
            </div>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onExportJsonBackup();
              setOpen(false);
            }}
            className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm text-ink transition-colors hover:bg-surface-hover cursor-pointer"
          >
            <FileJson className="h-4 w-4 shrink-0 text-accent-text" aria-hidden="true" />
            <div>
              <div className="font-medium">Full JSON Backup</div>
              <div className="text-xs text-muted-subtle">All columns, rows &amp; notes</div>
            </div>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => fileInputRef.current?.click()}
            className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm text-ink transition-colors hover:bg-surface-hover cursor-pointer"
          >
            <Upload className="h-4 w-4 shrink-0 text-muted-text" aria-hidden="true" />
            <div>
              <div className="font-medium">Restore JSON Backup</div>
              <div className="text-xs text-muted-subtle">Validate &amp; import file</div>
            </div>
          </button>

          <div className="my-1.5 h-px bg-hairline" />

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onOpenSyncDialog();
              setOpen(false);
            }}
            className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm text-ink transition-colors hover:bg-surface-hover cursor-pointer"
          >
            <Cloud
              className={`h-4 w-4 shrink-0 ${supabaseConfigured ? "text-sage-text" : "text-muted-text"}`}
              aria-hidden="true"
            />
            <div>
              <div className="font-medium">Supabase Cloud Sync</div>
              <div className="text-xs text-muted-subtle">
                {supabaseConfigured ? "Configured · manage sync" : "Local-first · setup guide"}
              </div>
            </div>
          </button>

          <div className="my-1.5 h-px bg-hairline" />

          {!confirmMode ? (
            <div className="space-y-0.5">
              <button
                type="button"
                role="menuitem"
                onClick={() => setConfirmMode("demo")}
                className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm text-ink transition-colors hover:bg-surface-hover cursor-pointer"
              >
                <Sparkles className="h-4 w-4 shrink-0 text-accent-text" aria-hidden="true" />
                <div>
                  <div className="font-medium">Load Sample Demo Data</div>
                  <div className="text-xs text-muted-subtle">Preview Nov &amp; Dec 2026</div>
                </div>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => setConfirmMode("clear")}
                className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm text-muted-text transition-colors hover:bg-danger-soft hover:text-danger cursor-pointer"
              >
                <Eraser className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Clear All / Blank Tracker</span>
              </button>
            </div>
          ) : (
            <div className="rounded-md border border-danger/30 bg-danger-soft p-2.5">
              <p className="mb-2 text-xs text-ink">
                {confirmMode === "demo"
                  ? "Replace current tracker with sample Nov & Dec 2026 data?"
                  : "Erase all columns, rows, logs, and notes back to blank?"}
              </p>
              <div className="flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setConfirmMode(null)}
                  className="rounded border border-hairline bg-surface px-2.5 py-1 text-xs font-medium text-ink hover:bg-surface-hover cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (confirmMode === "demo") onLoadSampleDemo();
                    else onClearAllBlank();
                    setConfirmMode(null);
                    setOpen(false);
                  }}
                  className={`rounded px-2.5 py-1 text-xs font-medium text-white hover:opacity-90 cursor-pointer ${
                    confirmMode === "demo" ? "bg-accent" : "bg-danger"
                  }`}
                >
                  {confirmMode === "demo" ? "Load Demo" : "Clear Blank"}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
