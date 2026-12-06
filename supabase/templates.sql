-- 2UHub universe templates community (weekly shows, PPVs and titles, with their pictures; for MMA / Boxing also its weight classes).
-- Run this AFTER supabase/schema.sql: Supabase > SQL Editor > New query > paste this file > Run. It is safe to run again.
-- It follows the roster community: signed-in people share under their display name, can delete their own, and can report others.

create table if not exists public.templates (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  description text not null default '' check (char_length(description) <= 300),
  data jsonb not null check (
    jsonb_typeof(data) = 'object'
    and jsonb_typeof(data -> 'shows') = 'array' and jsonb_array_length(data -> 'shows') between 1 and 4
    and jsonb_typeof(data -> 'ppvs') = 'array' and jsonb_array_length(data -> 'ppvs') <= 60
    and jsonb_typeof(data -> 'titles') = 'array' and jsonb_array_length(data -> 'titles') <= 40
  ),
  preview jsonb not null default '[]'::jsonb check (jsonb_typeof(preview) = 'array' and jsonb_array_length(preview) <= 5 and pg_column_size(preview) < 200000),
  show_count int generated always as (jsonb_array_length(data -> 'shows')) stored,
  ppv_count int generated always as (jsonb_array_length(data -> 'ppvs')) stored,
  title_count int generated always as (jsonb_array_length(data -> 'titles')) stored,
  reports int not null default 0,
  created_at timestamptz not null default now(),
  shared_at timestamptz not null default now(),
  constraint templates_payload_size check (pg_column_size(data) < 1500000)
);
create index if not exists templates_shared_idx on public.templates (shared_at desc);

alter table public.templates enable row level security;
drop policy if exists "read public templates" on public.templates;
create policy "read public templates" on public.templates for select using (reports < 5 or owner = auth.uid());
drop policy if exists "share own template" on public.templates;
create policy "share own template" on public.templates for insert with check (owner = auth.uid());
drop policy if exists "delete own template" on public.templates;
create policy "delete own template" on public.templates for delete using (owner = auth.uid());
-- a shared template cannot be edited: share a new one and delete the old one

-- sharing: at most one a minute and five a day, and 50 in an account
create or replace function public.limit_template_uploads() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.templates where owner = new.owner) >= 50 then
    raise exception 'You can keep up to 50 templates.';
  end if;
  if (select count(*) from public.templates where owner = new.owner and shared_at > now() - interval '1 minute') >= 1 then
    raise exception 'Please wait a minute before sharing again.';
  end if;
  if (select count(*) from public.templates where owner = new.owner and shared_at > now() - interval '1 day') >= 5 then
    raise exception 'You can share up to 5 templates per day.';
  end if;
  new.shared_at := now();
  return new;
end $$;
drop trigger if exists limit_template_uploads on public.templates;
create trigger limit_template_uploads before insert on public.templates for each row execute function public.limit_template_uploads();

-- reports: one per person per template; at 5 reports a template is hidden
create table if not exists public.template_reports (
  template_id uuid not null references public.templates (id) on delete cascade,
  reporter uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (template_id, reporter)
);
alter table public.template_reports enable row level security;
drop policy if exists "report a template as yourself" on public.template_reports;
create policy "report a template as yourself" on public.template_reports for insert with check (reporter = auth.uid());

create or replace function public.count_template_report() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.templates set reports = reports + 1 where id = new.template_id;
  return new;
end $$;
drop trigger if exists count_template_report on public.template_reports;
create trigger count_template_report after insert on public.template_reports for each row execute function public.count_template_report();

grant select on public.templates to anon, authenticated;
grant insert, delete on public.templates to authenticated;
grant insert on public.template_reports to authenticated;

-- ---------------------------------------------------------------- modes: Pro Wrestling and MMA / Boxing templates live in the same table
-- A template has a mode. Templates shared before this update are Pro Wrestling. An MMA / Boxing template also keeps its weight classes in data -> 'divisions'.
alter table public.templates add column if not exists mode text not null default 'pro_wrestling';
alter table public.templates drop constraint if exists templates_mode_check;
alter table public.templates add constraint templates_mode_check check (mode in ('pro_wrestling', 'mma_boxing'));
alter table public.templates add column if not exists division_count int generated always as (
  case when jsonb_typeof(data -> 'divisions') = 'array' then jsonb_array_length(data -> 'divisions') else 0 end
) stored;
alter table public.templates drop constraint if exists templates_divisions_check;
alter table public.templates add constraint templates_divisions_check check (
  data -> 'divisions' is null or (jsonb_typeof(data -> 'divisions') = 'array' and jsonb_array_length(data -> 'divisions') <= 16)
);
alter table public.templates drop constraint if exists templates_mma_check;
alter table public.templates add constraint templates_mma_check check (
  mode <> 'mma_boxing' or (jsonb_typeof(data -> 'divisions') = 'array' and jsonb_array_length(data -> 'divisions') between 1 and 16)
);
create index if not exists templates_mode_idx on public.templates (mode, shared_at desc);
