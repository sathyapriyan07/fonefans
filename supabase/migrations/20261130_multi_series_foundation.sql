create table if not exists public.series (
  id bigserial primary key,
  name text not null,
  code text not null unique,
  description text,
  logo_url text,
  banner_url text,
  category_type text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

insert into public.series (name, code, description, category_type)
values
  ('Formula 1', 'F1', 'Top-tier open-wheel racing', 'formula'),
  ('Formula 2', 'F2', 'Formula One development category', 'formula'),
  ('Formula 3', 'F3', 'Formula racing development category', 'formula'),
  ('FIA World Endurance Championship', 'WEC', 'Global endurance racing championship', 'endurance')
on conflict (code) do update set
  name = excluded.name,
  description = excluded.description,
  category_type = excluded.category_type,
  active = true;

create table if not exists public.championships (
  id bigserial primary key,
  series_id bigint not null references public.series on delete cascade,
  name text not null,
  season_year integer not null,
  championship_type text not null default 'season',
  regulations jsonb not null default '{}'::jsonb,
  status text not null default 'draft',
  start_date date,
  end_date date,
  created_at timestamptz not null default now(),
  unique (series_id, season_year, name)
);

create table if not exists public.motorsport_classes (
  id bigserial primary key,
  series_id bigint not null references public.series on delete cascade,
  name text not null,
  code text not null,
  description text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (series_id, code)
);

insert into public.motorsport_classes (series_id, name, code)
select series.id,
       case series.code when 'F1' then 'Formula 1'
                        when 'F2' then 'Formula 2'
                        when 'F3' then 'Formula 3'
                        when 'WEC' then 'Hypercar'
       end,
       case series.code when 'F1' then 'F1'
                        when 'F2' then 'F2'
                        when 'F3' then 'F3'
                        when 'WEC' then 'HYPERCAR'
       end
from public.series
where series.code in ('F1', 'F2', 'F3', 'WEC')
on conflict (series_id, code) do update set
  name = excluded.name,
  active = true;

insert into public.motorsport_classes (series_id, name, code)
select series.id, 'LMGT3', 'LMGT3'
from public.series series
where series.code = 'WEC'
on conflict (series_id, code) do update set
  name = excluded.name,
  active = true;

alter table public.drivers
  add column if not exists series_id bigint references public.series on delete set null,
  add column if not exists nationality_flag text,
  add column if not exists date_of_birth date,
  add column if not exists card_image_url text,
  add column if not exists active boolean not null default true;

alter table public.teams
  add column if not exists series_id bigint references public.series on delete set null,
  add column if not exists championship_id bigint references public.championships on delete set null,
  add column if not exists short_name text,
  add column if not exists nationality text,
  add column if not exists primary_color text,
  add column if not exists secondary_color text,
  add column if not exists manufacturer text,
  add column if not exists active boolean not null default true;

alter table public.cars
  add column if not exists series_id bigint references public.series on delete set null,
  add column if not exists championship_id bigint references public.championships on delete set null,
  add column if not exists class_id bigint references public.motorsport_classes on delete set null,
  add column if not exists model_name text,
  add column if not exists manufacturer text,
  add column if not exists engine_manufacturer text,
  add column if not exists car_side_image_url text,
  add column if not exists car_front_image_url text,
  add column if not exists car_rear_image_url text,
  add column if not exists specifications jsonb not null default '{}'::jsonb,
  add column if not exists ratings jsonb not null default '{}'::jsonb,
  add column if not exists active boolean not null default true;

create table if not exists public.circuits (
  id bigserial primary key,
  name text not null,
  country text,
  location text,
  circuit_image_url text,
  circuit_path text,
  track_map jsonb not null default '{}'::jsonb,
  length_km numeric,
  specifications jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (name)
);

alter table public.races
  add column if not exists series_id bigint references public.series on delete set null,
  add column if not exists championship_id bigint references public.championships on delete set null,
  add column if not exists circuit_id bigint references public.circuits on delete set null,
  add column if not exists race_type text,
  add column if not exists session_configuration jsonb not null default '{}'::jsonb,
  add column if not exists weather_configuration jsonb not null default '{}'::jsonb,
  add column if not exists race_duration_minutes numeric,
  add column if not exists active boolean not null default true;

create table if not exists public.race_entries (
  id bigserial primary key,
  race_id bigint not null references public.races on delete cascade,
  team_id bigint not null references public.teams on delete cascade,
  car_id bigint not null references public.cars on delete cascade,
  entry_number text,
  class_id bigint references public.motorsport_classes on delete set null,
  grid_position integer,
  driver_configuration jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  unique (race_id, entry_number)
);

create table if not exists public.motorsport_driver_lineups (
  id bigserial primary key,
  championship_id bigint not null references public.championships on delete cascade,
  team_id bigint not null references public.teams on delete cascade,
  driver_id bigint not null references public.drivers on delete cascade,
  car_id bigint references public.cars on delete set null,
  season_year integer not null,
  car_number text,
  role text not null default 'race',
  valid_from date,
  valid_until date,
  unique (championship_id, team_id, driver_id, role, season_year)
);

alter table public.race_results
  add column if not exists series_id bigint references public.series on delete set null,
  add column if not exists championship_id bigint references public.championships on delete set null,
  add column if not exists class_id bigint references public.motorsport_classes on delete set null,
  add column if not exists result_snapshot jsonb;

-- Preserve existing records as F1 without duplicating or rewriting them.
do $$
declare f1_id bigint;
begin
  select id into f1_id from public.series where code = 'F1';
  if f1_id is not null then
    update public.drivers set series_id = f1_id where series_id is null;
    update public.teams set series_id = f1_id where series_id is null;
    update public.cars set series_id = f1_id where series_id is null;
    update public.races set series_id = f1_id where series_id is null;
    update public.race_results set series_id = f1_id where series_id is null;
  end if;
end $$;

create table if not exists public.endurance_entries (
  id bigserial primary key,
  race_id bigint not null references public.races on delete cascade,
  team_id bigint not null references public.teams on delete cascade,
  car_id bigint not null references public.cars on delete cascade,
  car_number text not null,
  class_id bigint not null references public.motorsport_classes on delete restrict,
  manufacturer text,
  entry_name text,
  active boolean not null default true,
  unique (race_id, car_number)
);

create table if not exists public.endurance_entry_drivers (
  id bigserial primary key,
  endurance_entry_id bigint not null references public.endurance_entries on delete cascade,
  driver_id bigint not null references public.drivers on delete cascade,
  driver_category text not null default 'bronze'
    check (driver_category in ('bronze','silver','gold','platinum')),
  driver_order integer not null default 1,
  maximum_stint_duration_minutes numeric,
  unique (endurance_entry_id, driver_id)
);

create table if not exists public.driver_stints (
  id bigserial primary key,
  race_id bigint not null references public.races on delete cascade,
  endurance_entry_id bigint not null references public.endurance_entries on delete cascade,
  driver_id bigint not null references public.drivers on delete cascade,
  stint_number integer not null,
  start_lap integer,
  end_lap integer,
  start_time numeric,
  end_time numeric,
  duration_minutes numeric,
  completed_laps integer not null default 0,
  tyre_compound text,
  fuel_used numeric,
  unique (race_id, endurance_entry_id, stint_number)
);

create table if not exists public.pit_stop_records (
  id bigserial primary key,
  race_id bigint not null references public.races on delete cascade,
  entry_id bigint not null references public.endurance_entries on delete cascade,
  lap integer,
  stop_number integer not null,
  duration_seconds numeric,
  tyre_change boolean not null default false,
  driver_change boolean not null default false,
  fuel_added numeric,
  repairs jsonb not null default '{}'::jsonb,
  penalties jsonb not null default '{}'::jsonb,
  unique (race_id, entry_id, stop_number)
);

create table if not exists public.race_events (
  id bigserial primary key,
  race_id bigint not null references public.races on delete cascade,
  lap integer,
  event_type text not null,
  severity text not null default 'info',
  entry_id bigint references public.endurance_entries on delete set null,
  description text,
  timestamp numeric,
  event_data jsonb not null default '{}'::jsonb
);

create table if not exists public.championship_standings (
  id bigserial primary key,
  championship_id bigint not null references public.championships on delete cascade,
  driver_id bigint references public.drivers on delete cascade,
  team_id bigint references public.teams on delete cascade,
  class_id bigint references public.motorsport_classes on delete set null,
  points numeric not null default 0,
  wins integer not null default 0,
  podiums integer not null default 0,
  poles integer not null default 0,
  position integer,
  updated_at timestamptz not null default now(),
  unique (championship_id, driver_id, team_id, class_id)
);

create table if not exists public.motorsport_race_results (
  id bigserial primary key,
  series_id bigint not null references public.series on delete cascade,
  championship_id bigint references public.championships on delete cascade,
  race_id bigint references public.races on delete set null,
  session_type text not null,
  class_id bigint references public.motorsport_classes on delete set null,
  driver_id bigint references public.drivers on delete cascade,
  team_id bigint references public.teams on delete cascade,
  car_id bigint references public.cars on delete set null,
  position integer not null check (position > 0),
  class_position integer,
  points numeric not null default 0,
  laps_completed integer not null default 0,
  total_time numeric,
  fastest_lap numeric,
  status text not null default 'Finished',
  retirement boolean not null default false,
  result_snapshot jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (series_id, championship_id, race_id, session_type, class_id, driver_id)
);

create table if not exists public.motorsport_simulation_snapshots (
  id bigserial primary key,
  series_id bigint not null references public.series on delete cascade,
  championship_id bigint references public.championships on delete cascade,
  race_id bigint references public.races on delete set null,
  name text not null,
  seed text,
  state jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_motorsport_results_series
  on public.motorsport_race_results(series_id, championship_id, race_id);
create index if not exists idx_motorsport_results_driver
  on public.motorsport_race_results(driver_id, race_id);
create index if not exists idx_motorsport_snapshots_series
  on public.motorsport_simulation_snapshots(series_id, championship_id, race_id);

create index if not exists idx_drivers_series on public.drivers(series_id);
create index if not exists idx_teams_series on public.teams(series_id);
create index if not exists idx_cars_series on public.cars(series_id);
create index if not exists idx_races_series on public.races(series_id);
create index if not exists idx_race_entries_race on public.race_entries(race_id);
create index if not exists idx_motorsport_lineups_championship on public.motorsport_driver_lineups(championship_id);
create index if not exists idx_endurance_entries_race on public.endurance_entries(race_id);
create index if not exists idx_driver_stints_entry on public.driver_stints(endurance_entry_id);
create index if not exists idx_race_events_race on public.race_events(race_id);

alter table public.series enable row level security;
alter table public.championships enable row level security;
alter table public.motorsport_classes enable row level security;
alter table public.circuits enable row level security;
alter table public.race_entries enable row level security;
alter table public.motorsport_driver_lineups enable row level security;
alter table public.endurance_entries enable row level security;
alter table public.endurance_entry_drivers enable row level security;
alter table public.driver_stints enable row level security;
alter table public.pit_stop_records enable row level security;
alter table public.race_events enable row level security;
alter table public.championship_standings enable row level security;
alter table public.motorsport_race_results enable row level security;
alter table public.motorsport_simulation_snapshots enable row level security;

do $$
declare t text;
begin
  foreach t in array array[
    'series','championships','motorsport_classes','circuits','race_entries',
    'motorsport_driver_lineups','endurance_entries','endurance_entry_drivers',
    'driver_stints','pit_stop_records',    'race_events','championship_standings','motorsport_race_results','motorsport_simulation_snapshots'
  ] loop
    execute format('drop policy if exists "read" on public.%I', t);
    execute format('create policy "read" on public.%I for select using (true)', t);
    execute format('drop policy if exists "admin" on public.%I', t);
    execute format('create policy "admin" on public.%I for all to authenticated using (true) with check (true)', t);
  end loop;
end $$;

grant select on
  public.series, public.championships, public.motorsport_classes, public.circuits,
  public.race_entries, public.motorsport_driver_lineups, public.endurance_entries,
  public.endurance_entry_drivers, public.driver_stints, public.pit_stop_records,
  public.race_events, public.championship_standings,
  public.motorsport_race_results, public.motorsport_simulation_snapshots
to anon, authenticated;

grant insert, update, delete on
  public.series, public.championships, public.motorsport_classes, public.circuits,
  public.race_entries, public.motorsport_driver_lineups, public.endurance_entries,
  public.endurance_entry_drivers, public.driver_stints, public.pit_stop_records,
  public.race_events, public.championship_standings,
  public.motorsport_race_results, public.motorsport_simulation_snapshots
to authenticated;

grant usage, select on sequence
  public.series_id_seq, public.championships_id_seq, public.motorsport_classes_id_seq,
  public.circuits_id_seq, public.race_entries_id_seq, public.motorsport_driver_lineups_id_seq,
  public.endurance_entries_id_seq, public.endurance_entry_drivers_id_seq,
  public.driver_stints_id_seq, public.pit_stop_records_id_seq,
  public.race_events_id_seq, public.championship_standings_id_seq,
  public.motorsport_race_results_id_seq, public.motorsport_simulation_snapshots_id_seq
to authenticated;
