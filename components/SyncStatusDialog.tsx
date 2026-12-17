"use client";

import { useEffect, useRef, useState } from "react";
import { Cloud, CloudOff, Download, RefreshCw, Upload, X } from "lucide-react";
import {
  getSupabaseClient,
  isSupabaseConfigured,
} from "@/lib/supabase";
import { formatTimeShort } from "@/lib/date";

interface SyncStatusDialogProps {
  open: boolean;
  lastSyncedAt: string | null;
  syncSource: "local" | "supabase";
  onClose: () => void;
  onPushSupabase: () => Promise<void>;
  onPullSupabase: () => Promise<void>;
}

export function SyncStatusDialog({
  open,
  lastSyncedAt,
  syncSource,
  onClose,
  onPushSupabase,
  onPullSupabase,
}: SyncStatusDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [email, setEmail] = useState("");
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
      const client = getSupabaseClient();
      if (client) {
        client.auth.getUser().then(({ data }) => {
          setUserEmail(data.user?.email ?? null);
        });
      }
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

  const handleMagicLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const client = getSupabaseClient();
    if (!client || !email.trim()) return;
    setBusy(true);
    setStatusMsg(null);
    const { error } = await client.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: window.location.origin },
    });
    setBusy(false);
    setStatusMsg(
      error
        ? `Sign-in failed: ${error.message}`
        : `Magic link sent to ${email.trim()}. Open it to enable cloud sync.`,
    );
  };

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby="sync-dialog-title"
      className="mono-dialog !max-w-[520px]"
    >
      <div className="flex items-center justify-between border-b border-hairline bg-surface-subtle/60 px-5 py-3.5">
        <div className="flex items-center gap-2">
          {isSupabaseConfigured ? (
            <Cloud className="h-4 w-4 text-sage-text" aria-hidden="true" />
          ) : (
            <CloudOff className="h-4 w-4 text-accent-text" aria-hidden="true" />
          )}
          <h2 id="sync-dialog-title" className="font-mono text-sm font-semibold text-ink">
            Persistence &amp; Cloud Sync
          </h2>
        </div>
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          aria-label="Close sync dialog"
          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-hairline bg-surface text-muted-text hover:bg-surface-hover hover:text-ink cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="space-y-4 p-5 text-xs">
        <div className="flex items-center justify-between rounded-md border border-hairline bg-canvas p-3 font-mono">
          <div>
            <div className="text-[10px] uppercase tracking-wider text-muted-subtle">
              Active Store
            </div>
            <div className="mt-0.5 font-semibold text-ink">
              {syncSource === "supabase" ? "Supabase PostgreSQL + Local Cache" : "localStorage (Local-First)"}
            </div>
          </div>
          <div className="text-right tabular-nums">
            <div className="text-[10px] uppercase tracking-wider text-muted-subtle">
              Last Saved
            </div>
            <div className="mt-0.5 font-semibold text-sage-text">
              {formatTimeShort(lastSyncedAt)}
            </div>
          </div>
        </div>

        {!isSupabaseConfigured ? (
          <div className="space-y-2.5 rounded-md border border-hairline bg-surface-subtle/50 p-3.5 text-muted-text leading-relaxed">
            <p className="font-medium text-ink">
              Running in instant local-first mode.
            </p>
            <p>
              To enable multi-device Vercel + Supabase cloud sync across{" "}
              <code className="font-mono text-ink">topics</code>,{" "}
              <code className="font-mono text-ink">daily_logs</code>,{" "}
              <code className="font-mono text-ink">topic_entries</code>, and{" "}
              <code className="font-mono text-ink">month_notes</code>:
            </p>
            <ol className="list-decimal space-y-1 pl-4 text-[11.5px]">
              <li>
                Run <code className="font-mono text-ink">supabase/schema.sql</code> in the Supabase SQL Editor (creates all 4 tables + RLS policies).
              </li>
              <li>
                Copy <code className="font-mono text-ink">.env.example</code> to{" "}
                <code className="font-mono text-ink">.env.local</code> and add your project URL &amp; anon key.
              </li>
              <li>Restart or deploy to Vercel with those environment variables.</li>
            </ol>
          </div>
        ) : (
          <div className="space-y-3">
            {userEmail ? (
              <>
                <div className="flex items-center justify-between rounded-md border border-sage/30 bg-sage-soft/45 px-3 py-2">
                  <span className="font-mono text-[11px] text-ink">
                    Signed in as <strong>{userEmail}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      const client = getSupabaseClient();
                      await client?.auth.signOut();
                      setUserEmail(null);
                      setStatusMsg("Signed out of Supabase.");
                    }}
                    className="font-mono text-[11px] text-muted-text hover:text-ink hover:underline cursor-pointer"
                  >
                    Sign out
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      setStatusMsg(null);
                      await onPushSupabase();
                      setBusy(false);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 rounded-md bg-accent px-3 py-2 font-medium text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
                  >
                    {busy ? (
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    Push to Cloud
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      setStatusMsg(null);
                      await onPullSupabase();
                      setBusy(false);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 rounded-md border border-hairline bg-surface px-3 py-2 font-medium text-ink hover:bg-surface-hover disabled:opacity-50 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Pull from Cloud
                  </button>
                </div>
              </>
            ) : (
              <form onSubmit={handleMagicLink} className="space-y-2">
                <label
                  htmlFor="supabase-email"
                  className="block font-mono text-[10.5px] uppercase tracking-wider text-muted-text"
                >
                  Sign in via Magic Link
                </label>
                <div className="flex gap-2">
                  <input
                    id="supabase-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@domain.com"
                    className="min-w-0 flex-1 rounded-md border border-hairline-strong bg-canvas px-3 py-2 text-xs text-ink"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-md bg-sage px-3 py-2 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
                  >
                    Send Link
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {statusMsg && (
          <p className="rounded-md border border-hairline bg-surface-subtle px-3 py-2 font-mono text-[11px] text-ink">
            {statusMsg}
          </p>
        )}
      </div>
    </dialog>
  );
}
