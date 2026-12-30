-- Panel de Vida: pega esto entero en Supabase > SQL Editor > Run.
-- Todas las tablas usan id de texto generado por la app, y cada fila pertenece a su usuario (RLS).

create table if not exists habits       (id text primary key, user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null, sort int default 0, active boolean default true, auto_rule text);
create table if not exists habit_logs   (id text primary key, user_id uuid not null default auth.uid() references auth.users on delete cascade,
  habit_id text not null, day date not null);
create table if not exists tasks        (id text primary key, user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null, due_at timestamptz, end_at timestamptz, category_id text, remind_at timestamptz, reminded boolean default false,
  done boolean default false, created_at timestamptz default now(), series text); -- con due_at es un evento del calendario; series une las repeticiones semanales
create table if not exists cal_categories (id text primary key, user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null, color text not null, sort int default 0);
create table if not exists notes        (id text primary key, user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text, body text, updated_at timestamptz default now());
-- kind 'metric': direction 'down' = bajar hasta target (ej. 10K en 55 min), 'up' = llegar a target; unit 'tiempo' en segundos.
-- kind 'hitos': objetivo sin cantidad (ej. hacer un viaje), progreso por pasos de goal_steps o marcado como hecho.
create table if not exists goals        (id text primary key, user_id uuid not null default auth.uid() references auth.users on delete cascade,
  area text not null, title text not null, kind text not null default 'metric', direction text default 'down', target numeric, unit text default 'tiempo',
  done boolean default false, auto text); -- auto: 'run' suma los km de las carreras | 'tx:200' suma las transferencias de 200 €
create table if not exists goal_steps   (id text primary key, user_id uuid not null default auth.uid() references auth.users on delete cascade,
  goal_id text not null references goals on delete cascade, title text not null, done boolean default false, sort int default 0);
create table if not exists goal_entries (id text primary key, user_id uuid not null default auth.uid() references auth.users on delete cascade,
  goal_id text not null references goals on delete cascade, day date not null, value numeric not null);
create table if not exists health_daily (id text primary key, user_id uuid not null default auth.uid() references auth.users on delete cascade,
  day date not null, steps int, sleep_min int, deep_min int, rem_min int, resting_hr int,
  step_parts jsonb default '{}', sleep_parts jsonb default '{}');
create table if not exists workouts     (id text primary key, user_id uuid not null default auth.uid() references auth.users on delete cascade,
  day date not null, kind text not null, title text, duration_min numeric, distance_km numeric, notes text, source text default 'manual',
  start_at timestamptz, edited boolean default false); -- edited: lo cambiaste a mano, la sincronización ya no lo pisa
create table if not exists meals        (id text primary key, user_id uuid not null default auth.uid() references auth.users on delete cascade,
  day date not null, text text not null, kcal int, protein int, carbs int, fat int);
create table if not exists summaries    (id text primary key, user_id uuid not null default auth.uid() references auth.users on delete cascade,
  month date not null, body text not null, created_at timestamptz default now());
-- Finanzas. amount con signo: negativo = gasto. source 'bank' (Enable Banking) o 'manual'.
create table if not exists fin_tx       (id text primary key, user_id uuid not null default auth.uid() references auth.users on delete cascade,
  day date not null, amount numeric not null, description text, category text, source text default 'manual');
create table if not exists shopping     (id text primary key, user_id uuid not null default auth.uid() references auth.users on delete cascade,
  text text not null, done boolean default false, done_at timestamptz, created_at timestamptz default now());
create table if not exists wishes       (id text primary key, user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null, price numeric, url text, done boolean default false, created_at timestamptz default now());
create table if not exists debts        (id text primary key, user_id uuid not null default auth.uid() references auth.users on delete cascade,
  person text not null, concept text, amount numeric not null, direction text not null, day date, settled boolean default false); -- direction: 'me' me deben, 'yo' debo
create table if not exists settings     (id text primary key, user_id uuid not null default auth.uid() references auth.users on delete cascade,
  value jsonb not null); -- ej. id 'budget' → {"limit": 1000}
create table if not exists books        (id text primary key, user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null, author text, cover_url text, pages int, page int default 0, status text default 'reading', started_on date, finished_on date);
create table if not exists shows        (id text primary key, user_id uuid not null default auth.uid() references auth.users on delete cascade,
  kind text not null, title text not null, poster_url text, status text default 'watching', finished_on date, updated_at timestamptz default now()); -- kind: 'serie' | 'peli'
create table if not exists integrations (id text primary key, user_id uuid not null default auth.uid() references auth.users on delete cascade,
  data jsonb not null); -- tokens de Strava, sesión y saldo del banco
create table if not exists push_subs    (id text primary key, user_id uuid not null default auth.uid() references auth.users on delete cascade,
  sub jsonb not null);

do $$
declare t text;
begin
  foreach t in array array['habits','habit_logs','tasks','notes','goals','goal_entries','goal_steps','cal_categories','fin_tx','shopping','wishes','debts','settings','books','shows','health_daily','workouts','meals','summaries','push_subs','integrations'] loop
    execute format('alter table %I enable row level security', t);
    -- acceso por la API solo con sesión iniciada (y para las funciones); funciona aunque el proyecto no lo conceda por defecto
    execute format('grant select, insert, update, delete on %I to authenticated, service_role', t);
    execute format('revoke all on %I from anon', t);
    execute format('drop policy if exists own on %I', t);
    execute format('create policy own on %I for all using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
    if t not in ('push_subs', 'integrations') and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = t) then
      execute format('alter publication supabase_realtime add table %I', t);
    end if;
  end loop;
end $$;
