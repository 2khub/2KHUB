-- 2UHub fighter rosters community (MMA / Boxing): a list of fighters with their weight class, skill, record and a small photo.
-- Run this AFTER supabase/schema.sql: Supabase > SQL Editor > New query > paste this file > Run. It is safe to run again.
-- It follows the other communities: signed-in people share under their display name, can delete their own, and can report others.

create table if not exists public.fighter_rosters (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  description text not null default '' check (char_length(description) <= 300),
  data jsonb not null check (
    jsonb_typeof(data) = 'object'
    and jsonb_typeof(data -> 'classes') = 'array' and jsonb_array_length(data -> 'classes') between 1 and 16
    and jsonb_typeof(data -> 'fighters') = 'array' and jsonb_array_length(data -> 'fighters') between 2 and 300
  ),
  preview jsonb not null default '[]'::jsonb check (jsonb_typeof(preview) = 'array' and jsonb_array_length(preview) <= 5 and pg_column_size(preview) < 100000),
  fighter_count int generated always as (jsonb_array_length(data -> 'fighters')) stored,
  class_count int generated always as (jsonb_array_length(data -> 'classes')) stored,
  reports int not null default 0,
  created_at timestamptz not null default now(),
  shared_at timestamptz not null default now(),
  constraint fighter_rosters_payload_size check (pg_column_size(data) < 1500000)
);
create index if not exists fighter_rosters_shared_idx on public.fighter_rosters (shared_at desc);

alter table public.fighter_rosters enable row level security;
drop policy if exists "read public fighter rosters" on public.fighter_rosters;
create policy "read public fighter rosters" on public.fighter_rosters for select using (reports < 5 or owner = auth.uid());
drop policy if exists "share own fighter roster" on public.fighter_rosters;
create policy "share own fighter roster" on public.fighter_rosters for insert with check (owner = auth.uid());
drop policy if exists "delete own fighter roster" on public.fighter_rosters;
create policy "delete own fighter roster" on public.fighter_rosters for delete using (owner = auth.uid());
-- a shared roster cannot be edited: share a new one and delete the old one

-- sharing: at most one a minute and five a day, and 50 in an account
create or replace function public.limit_fighter_roster_uploads() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.fighter_rosters where owner = new.owner) >= 50 then
    raise exception 'You can keep up to 50 fighter rosters.';
  end if;
  if (select count(*) from public.fighter_rosters where owner = new.owner and shared_at > now() - interval '1 minute') >= 1 then
    raise exception 'Please wait a minute before sharing again.';
  end if;
  if (select count(*) from public.fighter_rosters where owner = new.owner and shared_at > now() - interval '1 day') >= 5 then
    raise exception 'You can share up to 5 fighter rosters per day.';
  end if;
  new.shared_at := now();
  return new;
end $$;
drop trigger if exists limit_fighter_roster_uploads on public.fighter_rosters;
create trigger limit_fighter_roster_uploads before insert on public.fighter_rosters for each row execute function public.limit_fighter_roster_uploads();

-- reports: one per person per roster; at 5 reports a roster is hidden
create table if not exists public.fighter_roster_reports (
  roster_id uuid not null references public.fighter_rosters (id) on delete cascade,
  reporter uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (roster_id, reporter)
);
alter table public.fighter_roster_reports enable row level security;
drop policy if exists "report a fighter roster as yourself" on public.fighter_roster_reports;
create policy "report a fighter roster as yourself" on public.fighter_roster_reports for insert with check (reporter = auth.uid());

create or replace function public.count_fighter_roster_report() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.fighter_rosters set reports = reports + 1 where id = new.roster_id;
  return new;
end $$;
drop trigger if exists count_fighter_roster_report on public.fighter_roster_reports;
create trigger count_fighter_roster_report after insert on public.fighter_roster_reports for each row execute function public.count_fighter_roster_report();

grant select on public.fighter_rosters to anon, authenticated;
grant insert, delete on public.fighter_rosters to authenticated;
grant insert on public.fighter_roster_reports to authenticated;
