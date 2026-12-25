-- SKP Activity Tracker - per-user profile (nama, NIP, nama OPD, bidang/unit kerja).
-- One row per authenticated user; displayed on the dashboard and editable in the app.

create table if not exists public.skp_user_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  nama text not null,
  nip text not null,
  nama_opd text not null,
  bidang_unit_kerja text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint skp_user_profiles_nama_not_blank check (length(trim(nama)) > 0),
  constraint skp_user_profiles_nip_not_blank check (length(trim(nip)) > 0),
  constraint skp_user_profiles_nama_opd_not_blank check (length(trim(nama_opd)) > 0),
  constraint skp_user_profiles_bidang_unit_kerja_not_blank check (length(trim(bidang_unit_kerja)) > 0)
);

alter table public.skp_user_profiles enable row level security;

drop policy if exists "Users can read their own SKP profile" on public.skp_user_profiles;
create policy "Users can read their own SKP profile"
  on public.skp_user_profiles for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own SKP profile" on public.skp_user_profiles;
create policy "Users can insert their own SKP profile"
  on public.skp_user_profiles for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own SKP profile" on public.skp_user_profiles;
create policy "Users can update their own SKP profile"
  on public.skp_user_profiles for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Explicit Data API grants: authenticated users only.
revoke all on table public.skp_user_profiles from anon, public;
grant select, insert, update on table public.skp_user_profiles to authenticated;
