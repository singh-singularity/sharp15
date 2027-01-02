-- Phase 1 Google sign-in backup: one whole-state row per signed-in user.
-- Run this in the Supabase SQL Editor (or `supabase db push`).
-- Row-level security lets a user read, write and delete only their own row.

create table if not exists public.user_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  state jsonb not null,
  updated_at bigint not null,
  saved_at timestamptz not null default now()
);

alter table public.user_state enable row level security;

drop policy if exists "Users read own state" on public.user_state;
create policy "Users read own state"
  on public.user_state for select
  using (auth.uid() = user_id);

drop policy if exists "Users insert own state" on public.user_state;
create policy "Users insert own state"
  on public.user_state for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users update own state" on public.user_state;
create policy "Users update own state"
  on public.user_state for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users delete own state" on public.user_state;
create policy "Users delete own state"
  on public.user_state for delete
  using (auth.uid() = user_id);

-- Only signed-in users (anon and authenticated roles) need table access;
-- RLS does the per-user check.
grant select, insert, update, delete on public.user_state to authenticated;
