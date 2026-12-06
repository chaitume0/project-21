-- Unique locos list (Daily Loco Trails). Run after 01_schema_daily_loco_trails.sql.
-- Safe to run more than once.
-- The firm of each loco is NOT stored: it is read from the loco portal every time, so it is always current.

create table if not exists public.unique_locos (
  loco_id  text primary key,                       -- one consistent format, e.g. 30208
  added_at timestamptz not null default now(),
  added_by uuid references public.profiles(id),
  source   text                                    -- 'import' or the id of the run that added it
);

alter table public.unique_locos enable row level security;
drop policy if exists "read unique locos" on public.unique_locos;
create policy "read unique locos" on public.unique_locos for select to authenticated using (true);
