# MONO // Habit & Life OS

**Live App:** https://mono-habit-os.vercel.app/  
**Project Report (PDF):** [MONO_Habit_Life_OS_Project_Report.pdf](docs/MONO_Habit_Life_OS_Project_Report.pdf)

A clean, distraction-free **5mm grid-paper Habit & Life OS** built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Recharts**, and **Supabase**.

Designed to feel like an open physical bullet journal on desktop (`100vw × 100vh` locked split-pane) with a fast, tap-friendly **"Today Only"** card on mobile (`< 768px`).

---

## Screenshots

### Tracking Matrix & 5mm Grid-Paper Aesthetic
![Tracking Matrix](docs/screenshots/tracking-matrix.png)

### Live Analytics Drawer
![Live Analytics Drawer](docs/screenshots/analytics-drawer.png)

### Persistence & Cloud Sync
![Persistence & Cloud Sync](docs/screenshots/sync-dialog.png)

---

## Core Features

### 1. Visual Design & Themes
- **Light Mode (*Crisp Linen*)**: `#F8F7F4` canvas with `#E5E2DC` 5mm grid lines, `#D97706` Burnt Ochre primary accent, and `#059669` Forest Sage numeric accent.
- **Dark Mode (*Graphite*)**: `#141518` canvas with `#1F2227` 5mm grid lines, `#F59E0B` Terracotta Amber primary accent, and `#10B981` Sage Green numeric accent.
- **Typography**: `Inter` (`font-sans`) for UI & notes, paired with `JetBrains Mono` (`font-mono tabular-nums`) for dates, weights, percentages, and matrix alignment.

### 2. Locked Desktop Split-Pane (`32% / 68%`)
- **Left Pane (32%) — Journal & Reflection**:
  - **Memorable Moments Log (Days 1–31)**: Inline-editable daily log with automatic save on blur or `Enter` and Today row highlight.
  - **Monthly Reflection Box**: *Biggest Win*, *What Slowed Me Down*, and *One Adjustment*.
  - **Next Month Staging Note**: Carry-over notes for the upcoming month.
- **Right Pane (68%) — Tracking Matrix & Dot Plot**:
  - **Weight (kg)** inline numeric column.
  - **Dynamic Habit & Topic Columns**:
    - **Binary (`Y/N`)**: Cycles through Done (`X`, Amber) → Grace Day (`–`, Muted, preserves streak) → Empty.
    - **Numeric Target**: Inline numeric entry compared against a daily target and unit (`L`, `hrs`, `pages`, etc.).
    - **Rating Scale (`0–5`)**: Quick daily rating.
  - **0–5 Daily Score SVG Dot Plot**: Interactive 0–5 columns per row that plot a continuous connected vertical SVG line down the month.
  - **Right-Click Context Menu**: Right-click any row or column to delete/archive cleanly.

### 3. Dynamic Topic Manager & CSV Import
- Add, rename, reorder, or archive topics without altering historical months (`archived_at` preserves past data).
- Bulk import topics via `.csv` with columns: `Topic, Category, Type, Target, Unit`.
- Export current month as CSV or download/restore a full JSON backup.

### 4. Live Analytics Drawer (Recharts)
- **Overall Monthly Score** (Donut Chart: Done vs. Left)
- **Weekly Progress Comparison** (Vertical Bar Chart: Week 1–Week 5)
- **Topic Leaderboard** (Goal | Done | Left | %)
- **Weight & Daily Score Trend Line** (Smooth line chart with dashed target line)
- **Yearly Consistency Heatmap**

### 5. Keyboard Shortcuts
| Key | Action |
| --- | --- |
| `T` | Jump to and highlight Today's row |
| `↑` `↓` `←` `→` | Navigate cells in the tracking matrix |
| `Space` / `Enter` | Toggle binary cell or edit numeric cell |

### 6. Multi-User Auth & Cloud Sync
- Sign in with **Google (Gmail)**, **User ID / Email + Password**, or **Magic Link**.
- Per-user isolated `localStorage` with debounced automatic sync to **Supabase PostgreSQL**.

---

## Tech Stack

- **Framework**: Next.js 16 (App Router, Turbopack)
- **Language**: TypeScript
- **Styling**: Tailwind CSS v4
- **Charts**: Recharts
- **Icons**: Lucide React
- **Backend / Auth / DB**: Supabase (`@supabase/supabase-js`, `@supabase/ssr`)
- **Hosting**: Vercel

---

## Project Structure

```text
app/
  auth/callback/route.ts   # PKCE OAuth callback handler
  globals.css              # 5mm grid-paper theme & matrix styles
  layout.tsx               # Inter + JetBrains Mono fonts
  page.tsx                 # Main app entry
components/
  AnalyticsDrawer.tsx      # Recharts analytics slide-over
  AuthDialog.tsx           # Google OAuth, User ID/Password & Magic Link modal
  BottomStatusStrip.tsx    # Monthly %, streaks, sync status & insight
  ExportBackupMenu.tsx     # CSV export & JSON backup/restore
  HabitOSApp.tsx           # Core state, shortcuts & Supabase sync
  LeftJournalPane.tsx      # Memorable Moments & Monthly Reflection
  MobileTodayCard.tsx      # Mobile (<768px) Today-only quick log
  SectionGuideBar.tsx      # Contextual section guide
  SyncStatusDialog.tsx     # Cloud sync status modal
  TopBar.tsx               # Navigation, month switcher & actions
  TopicManagerDialog.tsx   # Add/edit/archive topics & CSV import
  TrackingMatrix.tsx       # Habit matrix & 0–5 SVG dot plot
lib/
  supabase.ts              # Supabase client, auth helpers & cloud sync
  storage.ts               # Per-user localStorage persistence
  date.ts                  # Date & month helpers
supabase/
  schema.sql               # 4-table PostgreSQL schema + RLS policies
```

---

## Database Schema (`supabase/schema.sql`)

All tables are protected with **Row-Level Security (RLS)** so each user only accesses their own data:
1. `topics` — Habit/topic definitions, type (`binary` | `numeric` | `score`), target, unit, and `archived_at`.
2. `daily_logs` — Daily `moment_text`, `daily_score` (`0–5`), and `weight_kg`.
3. `topic_entries` — Per-day, per-topic status (`done` | `skipped` | `empty`) and `numeric_value`.
4. `month_notes` — Monthly reflection prompts and `next_month_note`.

---

## Local Development

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` and add your Supabase credentials:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
   ```
3. Run `supabase/schema.sql` in your **Supabase SQL Editor**.
4. Start the development server:
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

---

## Google (Gmail) OAuth Setup

1. In **Google Cloud Console**, create an **OAuth 2.0 Client ID** (Web application) and add this Authorized Redirect URI:
   ```text
   https://<your-supabase-project-ref>.supabase.co/auth/v1/callback
   ```
2. In **Supabase Dashboard → Authentication → Sign In / Providers → Google**, enable Google and paste your **Client ID** and **Client Secret**.
3. In **Supabase Dashboard → Authentication → URL Configuration → Redirect URLs**, add:
   - `http://localhost:3000/auth/callback`
   - `https://<your-vercel-domain>/auth/callback`

---

## Deploy on Vercel

1. Push your repository to GitHub.
2. Import the repository on [Vercel](https://vercel.com/new).
3. Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` under **Project Settings → Environment Variables**.
4. Deploy, then add `https://<your-vercel-domain>/auth/callback` to **Supabase → Authentication → URL Configuration → Redirect URLs**.
