-- Ignore list: locos the admin has chosen to skip. Run after 04_unique_locos.sql. Safe to run more than once.
-- Ignored locos are never processed in Daily Loco Trails or RadTx NMS and never added to the unique list.
-- This applies to everyone, admins included. Only admins can edit the list (through the Admin page).

create table if not exists public.ignored_locos (
  loco_id  text primary key,                       -- one consistent format, e.g. 12345
  reason   text,
  added_at timestamptz not null default now(),
  added_by uuid references public.profiles(id)
);
alter table public.ignored_locos enable row level security;
-- No policies on purpose: only the app's server (service role) reads or changes this table.

-- Safety net: whatever tries to insert into the unique list (import, a run, a Google Sheet sync), an ignored loco is silently skipped.
create or replace function public.skip_ignored_locos() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.ignored_locos where loco_id = new.loco_id) then
    return null;
  end if;
  return new;
end $$;

drop trigger if exists unique_locos_skip_ignored on public.unique_locos;
create trigger unique_locos_skip_ignored before insert on public.unique_locos
  for each row execute function public.skip_ignored_locos();

grant select, insert, update, delete on public.ignored_locos to service_role;
