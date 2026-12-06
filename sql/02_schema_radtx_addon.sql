-- RadTx add-on for the NEW Supabase project. Run AFTER schema_daily_loco_trails.sql,
-- then run seed_stations.sql.

create table if not exists public.sections (
  short_name text primary key,       -- name used in the Station list, e.g. GVD-VR
  long_name  text not null           -- name shown in RadTx Sheet3, e.g. WR2-Section (GVD-VR)
);

create table if not exists public.stations (
  station_code text primary key,     -- hyphenated code, e.g. AKV-BH
  station_id   text,                 -- numeric/text id used by some data files
  section_short text not null references public.sections(short_name) on update cascade
);
create index if not exists stations_id_idx on public.stations (station_id);

alter table public.sections enable row level security;
alter table public.stations enable row level security;
create policy "read sections" on public.sections for select to authenticated using (true);
create policy "read stations" on public.stations for select to authenticated using (true);

-- Safety net for stations missing from the Station list: data folder name -> section
insert into public.settings (key, value) values
  ('radtx_folder_aliases', '{"NR DELHI": "NR", "NR LKO": "NR1"}')
on conflict (key) do nothing;
