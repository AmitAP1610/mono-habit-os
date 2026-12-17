"use client";

import { useEffect, useRef, useState } from "react";
import {
  Cloud,
  Download,
  Eye,
  EyeOff,
  LogIn,
  LogOut,
  RefreshCw,
  Upload,
  UserPlus,
  X,
} from "lucide-react";
import {
  getSupabaseClient,
  isSupabaseConfigured,
  signInWithGoogle,
  signInWithIdentifier,
  signUpWithIdentifier,
} from "@/lib/supabase";

export interface AuthenticatedUser {
  id: string;
  label: string;
  email: string;
}

interface AuthDialogProps {
  open: boolean;
  user: AuthenticatedUser | null;
  syncBusy: boolean;
  onClose: () => void;
  onAuthenticated: (user: AuthenticatedUser) => void;
  onSignOut: () => Promise<void>;
  onPushSupabase: () => Promise<void>;
  onPullSupabase: () => Promise<void>;
}

function GoogleMark() {
  return (
    <svg
      width={18}
      height={18}
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        fill="#4285F4"
        d="M23.5 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.57-5.15 3.57-8.83Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.28a12 12 0 0 0 0 10.8l4-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.18 15.24 0 12 0A12 12 0 0 0 1.28 6.6l4 3.1c.95-2.84 3.6-4.95 6.72-4.95Z"
      />
    </svg>
  );
}

export function AuthDialog({
  open,
  user,
  syncBusy,
  onClose,
  onAuthenticated,
  onSignOut,
  onPushSupabase,
  onPullSupabase,
}: AuthDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [identifier, setIdentifier] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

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

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setGoogleBusy(true);
    const res = await signInWithGoogle();
    if (!res.ok) {
      setGoogleBusy(false);
      setErrorMsg(res.error);
    }
    // On success, Supabase redirects the browser to Google's consent screen.
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setBusy(true);

    if (mode === "signin") {
      const res = await signInWithIdentifier(identifier, password);
      setBusy(false);
      if (!res.ok) {
        setErrorMsg(res.error);
        return;
      }
      setPassword("");
      onAuthenticated({ id: res.userId, label: res.label, email: res.email });
      dialogRef.current?.close();
    } else {
      const res = await signUpWithIdentifier(identifier, password, displayName);
      setBusy(false);
      if (!res.ok) {
        setErrorMsg(res.error);
        return;
      }
      if (res.signedIn) {
        setPassword("");
        onAuthenticated({ id: res.userId, label: res.label, email: res.email });
        dialogRef.current?.close();
      } else {
        setInfoMsg(res.message);
      }
    }
  };

  const handleMagicLink = async () => {
    const client = getSupabaseClient();
    const cleaned = identifier.trim().toLowerCase();
    if (!client || !cleaned.includes("@")) {
      setErrorMsg("Enter a real Gmail / email address above to receive a magic sign-in link.");
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setInfoMsg(null);
    const { error } = await client.auth.signInWithOtp({
      email: cleaned,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    setBusy(false);
    if (error) setErrorMsg(error.message);
    else setInfoMsg(`Magic sign-in link sent to ${cleaned}.`);
  };

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby="auth-dialog-title"
      className="mono-dialog !max-w-[500px]"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-hairline bg-surface-subtle px-5 py-4">
        <div className="flex items-center gap-2.5">
          <Cloud className="h-5 w-5 text-accent-text" aria-hidden="true" />
          <h2 id="auth-dialog-title" className="text-lg font-semibold tracking-tight text-ink">
            {user ? "Account & Cloud Sync" : "Sign In to MONO"}
          </h2>
        </div>
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          aria-label="Close account dialog"
          className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-hairline bg-surface text-muted-text hover:bg-surface-hover hover:text-ink cursor-pointer"
        >
          <X className="h-4.5 w-4.5" aria-hidden="true" />
        </button>
      </div>

      <div className="space-y-4 p-5 text-[14px]">
        {!isSupabaseConfigured ? (
          <div className="rounded-lg border border-hairline bg-surface-subtle p-4 leading-relaxed text-muted-text">
            <p className="font-semibold text-ink">Supabase is not configured yet.</p>
            <p className="mt-1.5">
              Add <code className="rounded border border-hairline bg-surface px-1.5 py-0.5 font-mono text-xs text-ink">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
              <code className="rounded border border-hairline bg-surface px-1.5 py-0.5 font-mono text-xs text-ink">NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code>{" "}
              in <code className="rounded border border-hairline bg-surface px-1.5 py-0.5 font-mono text-xs text-ink">.env.local</code> to enable Google / User ID accounts and cloud sync.
            </p>
          </div>
        ) : user ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3 rounded-lg border border-sage/35 bg-sage-soft p-4">
              <div className="min-w-0">
                <div className="text-xs font-semibold uppercase tracking-wider text-sage-text">
                  Signed In
                </div>
                <div className="truncate text-base font-semibold text-ink">
                  {user.label}
                </div>
                <div className="truncate text-sm text-muted-text">{user.email}</div>
              </div>
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sage text-base font-bold text-white uppercase">
                {user.label.slice(0, 1) || "U"}
              </span>
            </div>

            <p className="text-[13px] leading-relaxed text-muted-text">
              Your habits, logs, and notes are private to your account via Supabase Row-Level Security and auto-sync when you edit. Anyone else can sign out and log in with their own Google / Gmail or User ID &amp; password.
            </p>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={syncBusy}
                onClick={onPushSupabase}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-accent px-3 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                {syncBusy ? (
                  <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Upload className="h-4 w-4" aria-hidden="true" />
                )}
                Push to Cloud
              </button>
              <button
                type="button"
                disabled={syncBusy}
                onClick={onPullSupabase}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-md border border-hairline bg-surface px-3 text-sm font-semibold text-ink hover:bg-surface-hover disabled:opacity-50 cursor-pointer"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Pull from Cloud
              </button>
            </div>

            <div className="border-t border-hairline pt-3">
              <button
                type="button"
                onClick={async () => {
                  await onSignOut();
                  dialogRef.current?.close();
                }}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-md border border-danger/35 bg-danger-soft text-sm font-semibold text-danger hover:opacity-90 cursor-pointer"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Sign Out (Switch User)
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Direct Google / Gmail Sign-In Button */}
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={googleBusy || busy}
              className="flex h-11 w-full items-center justify-center gap-2.5 rounded-md border border-hairline-strong bg-surface px-4 text-[15px] font-semibold text-ink shadow-xs transition-colors hover:bg-surface-hover disabled:opacity-60 cursor-pointer"
            >
              {googleBusy ? (
                <RefreshCw className="h-4 w-4 animate-spin text-muted-text" aria-hidden="true" />
              ) : (
                <GoogleMark />
              )}
              <span>Continue with Google (Gmail)</span>
            </button>

            <div className="flex items-center gap-3">
              <span className="h-px flex-1 bg-hairline" aria-hidden="true" />
              <span className="text-xs font-medium uppercase tracking-wider text-muted-subtle">
                or use User ID / Password
              </span>
              <span className="h-px flex-1 bg-hairline" aria-hidden="true" />
            </div>

            {/* Mode Switcher */}
            <div
              role="tablist"
              aria-label="Authentication mode"
              className="grid grid-cols-2 rounded-md border border-hairline bg-canvas p-0.5 text-sm font-medium"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === "signin"}
                onClick={() => {
                  setMode("signin");
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className={`rounded py-1.5 cursor-pointer ${
                  mode === "signin"
                    ? "bg-surface font-semibold text-ink shadow-xs"
                    : "text-muted-text hover:text-ink"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "signup"}
                onClick={() => {
                  setMode("signup");
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className={`rounded py-1.5 cursor-pointer ${
                  mode === "signup"
                    ? "bg-surface font-semibold text-ink shadow-xs"
                    : "text-muted-text hover:text-ink"
                }`}
              >
                Create Account
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label
                  htmlFor="auth-identifier"
                  className="mb-1 block text-[13px] font-semibold text-muted-text"
                >
                  User ID or Email
                </label>
                <input
                  id="auth-identifier"
                  type="text"
                  autoComplete="username"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="amit or you@gmail.com"
                  className="h-11 w-full rounded-md border border-hairline-strong bg-canvas px-3 text-[15px] text-ink"
                />
              </div>

              {mode === "signup" && (
                <div>
                  <label
                    htmlFor="auth-display-name"
                    className="mb-1 block text-[13px] font-semibold text-muted-text"
                  >
                    Display Name (optional)
                  </label>
                  <input
                    id="auth-display-name"
                    type="text"
                    autoComplete="name"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Your name"
                    className="h-11 w-full rounded-md border border-hairline-strong bg-canvas px-3 text-[15px] text-ink"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-password"
                  className="mb-1 block text-[13px] font-semibold text-muted-text"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete={mode === "signin" ? "current-password" : "new-password"}
                    required
                    minLength={mode === "signup" ? 6 : undefined}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === "signup" ? "Min 6 characters" : "Enter password"}
                    className="h-11 w-full rounded-md border border-hairline-strong bg-canvas pl-3 pr-11 text-[15px] text-ink"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-subtle hover:text-ink cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4.5 w-4.5" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4.5 w-4.5" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              {errorMsg && (
                <p role="alert" className="rounded-md border border-danger/35 bg-danger-soft px-3 py-2 text-[13px] leading-relaxed text-danger">
                  {errorMsg}
                </p>
              )}

              {infoMsg && (
                <p role="status" className="rounded-md border border-sage/35 bg-sage-soft px-3 py-2 text-[13px] leading-relaxed text-ink">
                  {infoMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={busy || googleBusy}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-md bg-accent px-4 text-[15px] font-semibold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                {busy ? (
                  <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : mode === "signin" ? (
                  <LogIn className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                )}
                {mode === "signin" ? "Sign In" : "Create Account"}
              </button>

              <div className="flex items-center justify-between pt-1 text-[13px] text-muted-subtle">
                <button
                  type="button"
                  onClick={handleMagicLink}
                  disabled={busy || googleBusy}
                  className="hover:text-accent-text hover:underline cursor-pointer"
                >
                  Or email me a magic link
                </button>
                <button
                  type="button"
                  onClick={() => dialogRef.current?.close()}
                  className="hover:text-ink cursor-pointer"
                >
                  Continue locally
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </dialog>
  );
}
