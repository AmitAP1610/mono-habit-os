-- =============================================================================
-- MONO // Habit & Life OS — Supabase (PostgreSQL) Relational Schema & RLS
-- =============================================================================
-- Run this script in your Supabase project's SQL Editor.
-- All 4 tables enforce strict Row-Level Security (RLS) scoped to auth.uid().

create extension if not exists "pgcrypto";

-- Shared updated_at trigger helper
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 1. topics
-- -----------------------------------------------------------------------------
create table if not exists public.topics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  name text not null check (char_length(trim(name)) > 0),
  category text not null default 'General',
  type text not null check (type in ('binary', 'numeric', 'score')),
  target_value numeric not null default 1 check (target_value > 0),
  unit text not null default '',
  color text not null default '#D97706',
  sort_order integer not null default 0,
  active_from date not null default current_date,
  archived_at date,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint topics_archive_after_start check (archived_at is null or archived_at >= (active_from - 1))
);

create index if not exists idx_topics_user_order
  on public.topics (user_id, sort_order asc, created_at asc);

create index if not exists idx_topics_user_active_window
  on public.topics (user_id, active_from, archived_at);

drop trigger if exists set_topics_updated_at on public.topics;
create trigger set_topics_updated_at
  before update on public.topics
  for each row execute function public.handle_updated_at();

-- -----------------------------------------------------------------------------
-- 2. daily_logs
-- -----------------------------------------------------------------------------
create table if not exists public.daily_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  log_date date not null,
  moment_text text not null default '',
  daily_score integer check (daily_score is null or (daily_score >= 0 and daily_score <= 5)),
  weight_kg numeric(5, 2) check (weight_kg is null or (weight_kg >= 0 and weight_kg <= 500)),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, log_date)
);

create index if not exists idx_daily_logs_user_date
  on public.daily_logs (user_id, log_date);

drop trigger if exists set_daily_logs_updated_at on public.daily_logs;
create trigger set_daily_logs_updated_at
  before update on public.daily_logs
  for each row execute function public.handle_updated_at();

-- -----------------------------------------------------------------------------
-- 3. topic_entries
-- -----------------------------------------------------------------------------
create table if not exists public.topic_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  topic_id uuid not null references public.topics (id) on delete cascade,
  log_date date not null,
  status text not null default 'empty' check (status in ('done', 'skipped', 'empty')),
  numeric_value numeric(10, 2) check (numeric_value is null or numeric_value >= 0),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, topic_id, log_date)
);

create index if not exists idx_topic_entries_user_date
  on public.topic_entries (user_id, log_date);

create index if not exists idx_topic_entries_topic_date
  on public.topic_entries (topic_id, log_date);

drop trigger if exists set_topic_entries_updated_at on public.topic_entries;
create trigger set_topic_entries_updated_at
  before update on public.topic_entries
  for each row execute function public.handle_updated_at();

-- -----------------------------------------------------------------------------
-- 4. month_notes
-- -----------------------------------------------------------------------------
create table if not exists public.month_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  month_key text not null check (month_key ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  next_month_note text not null default '',
  biggest_win text not null default '',
  slowed_down text not null default '',
  one_adjustment text not null default '',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, month_key)
);

create index if not exists idx_month_notes_user_month
  on public.month_notes (user_id, month_key);

drop trigger if exists set_month_notes_updated_at on public.month_notes;
create trigger set_month_notes_updated_at
  before update on public.month_notes
  for each row execute function public.handle_updated_at();

-- -----------------------------------------------------------------------------
-- Row-Level Security (RLS) & Explicit Grants
-- -----------------------------------------------------------------------------
alter table public.topics enable row level security;
alter table public.daily_logs enable row level security;
alter table public.topic_entries enable row level security;
alter table public.month_notes enable row level security;

revoke all on public.topics from anon;
revoke all on public.daily_logs from anon;
revoke all on public.topic_entries from anon;
revoke all on public.month_notes from anon;

grant select, insert, update, delete on public.topics to authenticated;
grant select, insert, update, delete on public.daily_logs to authenticated;
grant select, insert, update, delete on public.topic_entries to authenticated;
grant select, insert, update, delete on public.month_notes to authenticated;

-- topics policies
drop policy if exists "Users can view own topics" on public.topics;
create policy "Users can view own topics"
  on public.topics for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert own topics" on public.topics;
create policy "Users can insert own topics"
  on public.topics for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update own topics" on public.topics;
create policy "Users can update own topics"
  on public.topics for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete own topics" on public.topics;
create policy "Users can delete own topics"
  on public.topics for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- daily_logs policies
drop policy if exists "Users can view own daily logs" on public.daily_logs;
create policy "Users can view own daily logs"
  on public.daily_logs for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert own daily logs" on public.daily_logs;
create policy "Users can insert own daily logs"
  on public.daily_logs for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update own daily logs" on public.daily_logs;
create policy "Users can update own daily logs"
  on public.daily_logs for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete own daily logs" on public.daily_logs;
create policy "Users can delete own daily logs"
  on public.daily_logs for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- topic_entries policies (also verify referenced topic belongs to user)
drop policy if exists "Users can view own topic entries" on public.topic_entries;
create policy "Users can view own topic entries"
  on public.topic_entries for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert own topic entries" on public.topic_entries;
create policy "Users can insert own topic entries"
  on public.topic_entries for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.topics t
      where t.id = topic_id and t.user_id = (select auth.uid())
    )
  );

drop policy if exists "Users can update own topic entries" on public.topic_entries;
create policy "Users can update own topic entries"
  on public.topic_entries for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.topics t
      where t.id = topic_id and t.user_id = (select auth.uid())
    )
  );

drop policy if exists "Users can delete own topic entries" on public.topic_entries;
create policy "Users can delete own topic entries"
  on public.topic_entries for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- month_notes policies
drop policy if exists "Users can view own month notes" on public.month_notes;
create policy "Users can view own month notes"
  on public.month_notes for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert own month notes" on public.month_notes;
create policy "Users can insert own month notes"
  on public.month_notes for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update own month notes" on public.month_notes;
create policy "Users can update own month notes"
  on public.month_notes for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete own month notes" on public.month_notes;
create policy "Users can delete own month notes"
  on public.month_notes for delete
  to authenticated
  using ((select auth.uid()) = user_id);
