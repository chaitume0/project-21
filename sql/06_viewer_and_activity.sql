-- View-only role, the activity log, and database hardening. Run after 05_ignored_locos.sql. Safe to run more than once.

-- A view-only role: can see the dashboard, unique list, history and search, but cannot run, upload, add or change anything.
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('admin', 'user', 'viewer'));

-- Activity log: who changed what, and when. Written and read only by the app's server (admins see it on the Admin page).
create table if not exists public.activity_log (
  id         bigint generated always as identity primary key,
  at         timestamptz not null default now(),
  actor      uuid references public.profiles(id) on delete set null,
  actor_name text,
  action     text not null,
  target     text,
  detail     jsonb
);
create index if not exists activity_log_at_idx on public.activity_log (at desc);
create index if not exists activity_log_actor_idx on public.activity_log (actor);
alter table public.activity_log enable row level security;
grant select, insert on public.activity_log to service_role;

-- Hardening: internal functions are not callable from the public API, policies evaluate auth.uid() once per query, and foreign keys are indexed.
revoke execute on function public.skip_ignored_locos() from public, anon, authenticated;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated, service_role;
drop policy if exists "own profile or admin" on public.profiles;
create policy "own profile or admin" on public.profiles for select to authenticated using (id = (select auth.uid()) or is_admin());
drop policy if exists "own runs or admin" on public.runs;
create policy "own runs or admin" on public.runs for select to authenticated using (created_by = (select auth.uid()) or is_admin());
create index if not exists ignored_locos_added_by_idx on public.ignored_locos (added_by);
create index if not exists runs_created_by_idx on public.runs (created_by);
create index if not exists stations_section_short_idx on public.stations (section_short);
create index if not exists unique_locos_added_by_idx on public.unique_locos (added_by);
