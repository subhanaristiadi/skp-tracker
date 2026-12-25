-- SKP Activity Tracker - per-user SKP indicators generated from the annual SKP PDF.
-- Each user uploads their annual SKP PDF; the app extracts ASPEK + INDIKATOR
-- KINERJA INDIVIDU from the HASIL KERJA (A. UTAMA / B. TAMBAHAN) table and saves
-- the resulting list here. Existing activity rows keep their stored indicator text.

create table if not exists public.skp_indicators (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  aspek text not null,
  indikator text not null,
  urutan integer not null default 0,
  sumber_file text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint skp_indicators_aspek_not_blank check (length(trim(aspek)) > 0),
  constraint skp_indicators_indikator_not_blank check (length(trim(indikator)) > 0),
  constraint skp_indicators_user_aspek_indikator_key unique (user_id, aspek, indikator)
);

create index if not exists skp_indicators_user_order_idx
  on public.skp_indicators (user_id, urutan);

alter table public.skp_indicators enable row level security;

drop policy if exists "Users can read their own SKP indicators" on public.skp_indicators;
create policy "Users can read their own SKP indicators"
  on public.skp_indicators for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own SKP indicators" on public.skp_indicators;
create policy "Users can insert their own SKP indicators"
  on public.skp_indicators for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own SKP indicators" on public.skp_indicators;
create policy "Users can update their own SKP indicators"
  on public.skp_indicators for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own SKP indicators" on public.skp_indicators;
create policy "Users can delete their own SKP indicators"
  on public.skp_indicators for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- Explicit Data API grants: authenticated users only.
revoke all on table public.skp_indicators from anon, public;
grant select, insert, update, delete on table public.skp_indicators to authenticated;

-- Replace the closed six-indicator list on activities with a non-blank text
-- check. The selected indicator is validated by the app against the user's
-- generated list, while existing rows with the former six values stay valid.
alter table public.skp_activities
  drop constraint if exists skp_activities_indikator_check;

alter table public.skp_activities
  drop constraint if exists skp_activities_indikator_not_blank;

alter table public.skp_activities
  add constraint skp_activities_indikator_not_blank check (length(trim(indikator)) > 0);
