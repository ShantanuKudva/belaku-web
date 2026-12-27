-- The waitlist's database: one Supabase project in Mumbai, ap-south-1 (docs/adr/landing-and-waitlist.md sections 2 and 3).
-- Paste all of it into the project's SQL editor and run it once. Running it again is safe and keeps the rows.
--
-- The page holds a public key, so anyone can call what that key may call. It may call two functions and nothing else:
-- it cannot read, list or count the rows, and it is never told whether an email was already on the list.

create extension if not exists pg_cron;

-- Not one of the schemas Supabase serves, so there is no address for the table at all.
create schema if not exists waitlist;
revoke all on schema waitlist from public;

create table if not exists waitlist.signups (
  id uuid primary key default gen_random_uuid(),
  -- One row a person: joining again with the same email adds nothing.
  email text not null unique check (email = lower(btrim(email)) and length(email) between 5 and 254 and email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  name text not null check (length(name) between 1 and 80),
  age text not null check (age in ('18-24', '25-34', '35-44', '45-54', '55+')),
  gender text not null check (gender in ('woman', 'man', 'non-binary', 'another', 'unsaid')),
  want text[] not null check (cardinality(want) between 1 and 2 and want <@ array['test', 'wait']),
  who text[] not null check (cardinality(who) between 1 and 3 and who <@ array['traveller', 'guardian', 'employer']),
  -- An employer who neither travels nor guards has no phone to give.
  phone text check (phone in ('iphone', 'android')),
  company text check (length(company) between 1 and 120),
  travel_by text[] not null default '{}' check (cardinality(travel_by) <= 5 and travel_by <@ array['walk', 'bus', 'metro', 'auto', 'own']),
  out_when text[] not null default '{}' check (cardinality(out_when) <= 4 and out_when <@ array['morning', 'day', 'evening', 'late']),
  area text check (area in ('central', 'north', 'south', 'east', 'west', 'outside')),
  team_size text check (team_size in ('under-50', '50-249', '250-999', '1000+')),
  easier text check (length(easier) <= 500),
  -- What she agreed to, and that she said she is 18 or older.
  consent text not null check (length(consent) between 1 and 40),
  adult boolean not null check (adult),
  joined_at timestamptz not null default now(),
  -- Set by hand when her invitation goes out. Her row is deleted 30 days later.
  invited_at timestamptz,
  check (phone is not null or who = array['employer']),
  check (company is not null or not 'employer' = any (who))
);
-- A table made before 2026-12-27 had the email as its key. This gives its rows an id and keeps every one of them.
do $$
begin
  if not exists (select from information_schema.columns where table_schema = 'waitlist' and table_name = 'signups' and column_name = 'id') then
    alter table waitlist.signups add column id uuid not null default gen_random_uuid();
    alter table waitlist.signups drop constraint signups_pkey;
    alter table waitlist.signups add primary key (id);
    alter table waitlist.signups add constraint signups_email_key unique (email);
  end if;
end;
$$;
alter table waitlist.signups enable row level security;
revoke all on waitlist.signups from public, anon, authenticated;

-- Adds her. An email already on the list keeps its first row, so nobody can change another person's details, and the
-- answer is the same either way. To correct something she leaves and joins again.
create or replace function public.join_waitlist(entry jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  texts constant text[] := array['want', 'who', 'travel_by', 'out_when'];
  key text;
begin
  if entry is null or jsonb_typeof(entry) <> 'object' or length(entry::text) > 4000 then
    raise exception 'bad entry' using errcode = '22023';
  end if;
  foreach key in array texts loop
    if jsonb_typeof(coalesce(entry -> key, '[]')) <> 'array' then
      raise exception 'bad entry' using errcode = '22023';
    end if;
  end loop;
  insert into waitlist.signups (email, name, age, gender, want, who, phone, company, travel_by, out_when, area, team_size, easier, consent, adult)
  values (
    lower(btrim(entry ->> 'email')), btrim(entry ->> 'name'), entry ->> 'age', entry ->> 'gender',
    array(select distinct jsonb_array_elements_text(entry -> 'want')),
    array(select distinct jsonb_array_elements_text(entry -> 'who')),
    entry ->> 'phone', nullif(btrim(entry ->> 'company'), ''),
    array(select distinct jsonb_array_elements_text(coalesce(entry -> 'travel_by', '[]'))),
    array(select distinct jsonb_array_elements_text(coalesce(entry -> 'out_when', '[]'))),
    entry ->> 'area', entry ->> 'team_size', nullif(btrim(entry ->> 'easier'), ''),
    entry ->> 'consent', (entry ->> 'adult')::boolean
  )
  on conflict (email) do nothing;
end;
$$;

-- Takes her off. The answer is the same whether or not she was on it.
create or replace function public.leave_waitlist(email text) returns void
language sql security definer set search_path = '' as $$
  delete from waitlist.signups s where s.email = lower(btrim(leave_waitlist.email));
$$;

revoke all on function public.join_waitlist(jsonb), public.leave_waitlist(text) from public, authenticated;
grant execute on function public.join_waitlist(jsonb), public.leave_waitlist(text) to anon;

-- What the consent text promises: 30 days after the invitation, or by the end of 2028.
create or replace function waitlist.forget() returns void
language sql security definer set search_path = '' as $$
  delete from waitlist.signups
  where invited_at < now() - interval '30 days' or now() >= timestamptz '2028-12-31 00:00+05:30';
$$;
revoke all on function waitlist.forget() from public;
-- Every day at 03:30 IST. A job of the same name is replaced.
select cron.schedule('waitlist-forget', '0 22 * * *', 'select waitlist.forget()');
