-- SKP Activity Tracker - manual indicators alongside PDF-generated indicators.
-- Existing rows default to false (PDF-derived). When a new annual SKP PDF is
-- uploaded, only PDF-derived rows are replaced; manual rows stay intact.

alter table public.skp_indicators
  add column if not exists is_manual boolean not null default false;

comment on column public.skp_indicators.is_manual is
  'True for indicators added manually by the user; PDF uploads replace only non-manual rows.';
