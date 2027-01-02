-- =====================================================================
-- Scrim Maníacos · esquema de base de datos (Supabase / PostgreSQL)
--
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar todo → Run.
-- Se puede volver a ejecutar sin problema: no borra datos existentes.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Tipos
-- ---------------------------------------------------------------------
do $$ begin
  create type public.juego as enum ('unite', 'champions');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------
-- Perfiles (uno por cada usuario de auth.users)
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  username     text unique check (username ~ '^[A-Za-z0-9_]{3,20}$'),
  display_name text not null default 'Entrenador',
  avatar_url   text,
  country      text,
  main_game    public.juego,
  unite_role   text check (unite_role in ('atacante', 'defensor', 'todoterreno', 'veloz', 'apoyo')),
  trainer_id   text check (char_length(trainer_id) <= 40),
  bio          text check (char_length(bio) <= 300),
  is_admin     boolean not null default false,
  created_at   timestamptz not null default now()
);

-- Crea el perfil automáticamente al registrarse con Google.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', 'Entrenador'),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Perfiles para los usuarios que ya existían antes de crear el trigger.
insert into public.profiles (id, display_name, avatar_url)
select id,
       coalesce(raw_user_meta_data ->> 'full_name', raw_user_meta_data ->> 'name', 'Entrenador'),
       raw_user_meta_data ->> 'avatar_url'
from auth.users
on conflict (id) do nothing;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false);
$$;

-- ---------------------------------------------------------------------
-- Equipos
-- ---------------------------------------------------------------------
create table if not exists public.teams (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique check (char_length(name) between 3 and 40),
  tag         text not null check (tag ~ '^[A-Za-z0-9]{2,5}$'),
  game        public.juego not null default 'unite',
  logo_url    text,
  description text check (char_length(description) <= 300),
  captain_id  uuid not null references public.profiles (id),
  invite_code text not null unique default substr(md5(gen_random_uuid()::text), 1, 8),
  created_at  timestamptz not null default now()
);

create table if not exists public.team_members (
  team_id   uuid not null references public.teams (id) on delete cascade,
  user_id   uuid not null references public.profiles (id) on delete cascade,
  role      text not null default 'titular' check (role in ('capitan', 'titular', 'suplente')),
  joined_at timestamptz not null default now(),
  primary key (team_id, user_id)
);

create index if not exists team_members_user_idx on public.team_members (user_id);

-- El creador del equipo entra como capitán.
create or replace function public.handle_new_team()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (
    select 1 from public.team_members tm join public.teams t on t.id = tm.team_id
    where tm.user_id = new.captain_id and t.game = new.game and t.id <> new.id
  ) then
    raise exception 'Ya perteneces a un equipo de este juego';
  end if;
  insert into public.team_members (team_id, user_id, role) values (new.id, new.captain_id, 'capitan');
  return new;
end $$;

drop trigger if exists on_team_created on public.teams;
create trigger on_team_created
  after insert on public.teams
  for each row execute function public.handle_new_team();

create or replace function public.is_captain(p_team uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.teams where id = p_team and captain_id = auth.uid());
$$;

-- Unirse a un equipo con el código que comparte el capitán.
create or replace function public.join_team(p_code text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_team public.teams;
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesión'; end if;

  select * into v_team from public.teams where invite_code = lower(trim(p_code));
  if not found then raise exception 'Código de invitación no válido'; end if;

  if exists (
    select 1 from public.team_members tm join public.teams t on t.id = tm.team_id
    where tm.user_id = auth.uid() and t.game = v_team.game
  ) then
    raise exception 'Ya perteneces a un equipo de este juego';
  end if;

  if (select count(*) from public.team_members where team_id = v_team.id) >= 8 then
    raise exception 'El equipo ya tiene 8 integrantes';
  end if;

  insert into public.team_members (team_id, user_id) values (v_team.id, auth.uid());
  return v_team.id;
end $$;

-- ---------------------------------------------------------------------
-- Torneos, inscripciones y partidas
-- ---------------------------------------------------------------------
create table if not exists public.tournaments (
  id               uuid primary key default gen_random_uuid(),
  name             text not null check (char_length(name) between 3 and 80),
  game             public.juego not null,
  mode             text not null check (mode in ('equipos', 'individual')),
  description      text,
  rules            text,
  starts_at        timestamptz,
  max_participants int not null default 16 check (max_participants between 2 and 128),
  best_of          int not null default 3 check (best_of in (1, 3, 5, 7)),
  status           text not null default 'inscripciones'
                   check (status in ('borrador', 'inscripciones', 'en_curso', 'finalizado')),
  champion_id      uuid,
  created_by       uuid references public.profiles (id) default auth.uid(),
  created_at       timestamptz not null default now()
);

create table if not exists public.registrations (
  id            uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  team_id       uuid references public.teams (id) on delete cascade,
  player_id     uuid references public.profiles (id) on delete cascade,
  registered_by uuid not null references public.profiles (id),
  created_at    timestamptz not null default now(),
  check ((team_id is null) <> (player_id is null)),
  unique (tournament_id, team_id),
  unique (tournament_id, player_id)
);

do $$ begin
  alter table public.tournaments
    add constraint tournaments_champion_fk foreign key (champion_id)
    references public.registrations (id) on delete set null;
exception when duplicate_object then null; end $$;

create table if not exists public.matches (
  id            uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  round         int not null,
  position      int not null,
  a_id          uuid references public.registrations (id) on delete set null,
  b_id          uuid references public.registrations (id) on delete set null,
  score_a       int check (score_a >= 0),
  score_b       int check (score_b >= 0),
  winner_id     uuid references public.registrations (id) on delete set null,
  status        text not null default 'pendiente'
                check (status in ('pendiente', 'reportado', 'disputa', 'confirmado')),
  reported_by   uuid references public.profiles (id),
  evidence_url  text,
  next_match_id uuid references public.matches (id) on delete set null,
  next_slot     text check (next_slot in ('a', 'b')),
  scheduled_at  timestamptz,
  updated_at    timestamptz not null default now(),
  unique (tournament_id, round, position)
);

-- ¿El usuario actual representa a esta inscripción? (el jugador o el capitán)
create or replace function public.acts_for(p_reg uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.registrations r
    left join public.teams t on t.id = r.team_id
    where r.id = p_reg and (r.player_id = auth.uid() or t.captain_id = auth.uid())
  );
$$;

create or replace function public.register_tournament(p_tournament uuid, p_team uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_t   public.tournaments;
  v_id  uuid;
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesión'; end if;

  select * into v_t from public.tournaments where id = p_tournament for update;
  if not found then raise exception 'Torneo no encontrado'; end if;
  if v_t.status <> 'inscripciones' then raise exception 'Las inscripciones están cerradas'; end if;
  if (select count(*) from public.registrations where tournament_id = p_tournament) >= v_t.max_participants then
    raise exception 'El torneo ya está lleno';
  end if;

  if v_t.mode = 'equipos' then
    if p_team is null then raise exception 'Este torneo es por equipos: elige tu equipo'; end if;
    if not public.is_captain(p_team) then raise exception 'Solo el capitán puede inscribir al equipo'; end if;
    if (select game from public.teams where id = p_team) <> v_t.game then
      raise exception 'El equipo no es de este juego';
    end if;
    if v_t.game::text <> 'champions' and (select count(*) from public.team_members where team_id = p_team) < 5 then
      raise exception 'Un equipo de este juego necesita al menos 5 integrantes';
    end if;
    -- Un mismo jugador no puede competir con dos equipos en el mismo torneo.
    if exists (
      select 1 from public.team_members mine
      join public.team_members other on other.user_id = mine.user_id and other.team_id <> mine.team_id
      join public.registrations r on r.team_id = other.team_id and r.tournament_id = p_tournament
      where mine.team_id = p_team
    ) then
      raise exception 'Algún integrante ya está inscrito con otro equipo';
    end if;
    insert into public.registrations (tournament_id, team_id, registered_by)
    values (p_tournament, p_team, auth.uid()) returning id into v_id;
  else
    insert into public.registrations (tournament_id, player_id, registered_by)
    values (p_tournament, auth.uid(), auth.uid()) returning id into v_id;
  end if;

  return v_id;
exception when unique_violation then
  raise exception 'Ya estás inscrito en este torneo';
end $$;

-- Coloca al ganador de una partida confirmada en la siguiente ronda.
create or replace function public._advance(p_match uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_m public.matches;
begin
  select * into v_m from public.matches where id = p_match;
  if v_m.next_match_id is null then
    update public.tournaments set status = 'finalizado', champion_id = v_m.winner_id
    where id = v_m.tournament_id;
  elsif v_m.next_slot = 'a' then
    update public.matches set a_id = v_m.winner_id, updated_at = now() where id = v_m.next_match_id;
  else
    update public.matches set b_id = v_m.winner_id, updated_at = now() where id = v_m.next_match_id;
  end if;
end $$;

-- Sorteo aleatorio y creación del bracket de eliminación simple.
create or replace function public.generate_bracket(p_tournament uuid)
returns int language plpgsql security definer set search_path = public as $$
declare
  v_t       public.tournaments;
  v_regs    uuid[];
  v_n       int;
  v_size    int := 2;
  v_rounds  int := 1;
  v_byes    int;
  v_half    int;
  v_order   int[];
  v_r       int;
  v_p       int;
  v_idx     int := 1;
  v_mid     uuid;
  v_id      uuid;
begin
  if not public.is_admin() then raise exception 'Solo un administrador puede generar el bracket'; end if;

  select * into v_t from public.tournaments where id = p_tournament for update;
  if not found then raise exception 'Torneo no encontrado'; end if;
  if v_t.status not in ('borrador', 'inscripciones')
     or exists (select 1 from public.matches where tournament_id = p_tournament) then
    raise exception 'El bracket ya fue generado';
  end if;

  select array_agg(id order by random()) into v_regs
  from public.registrations where tournament_id = p_tournament;
  v_n := coalesce(array_length(v_regs, 1), 0);
  if v_n < 2 then raise exception 'Se necesitan al menos 2 inscritos'; end if;

  while v_size < v_n loop v_size := v_size * 2; v_rounds := v_rounds + 1; end loop;
  v_byes := v_size - v_n;
  v_half := v_size / 2;

  -- Crear partidas desde la final hacia atrás para poder enlazar next_match_id.
  for v_r in reverse v_rounds..1 loop
    for v_p in 1..(v_size / (2 ^ v_r))::int loop
      if v_r = v_rounds then
        v_mid := null;
      else
        select id into v_mid from public.matches
        where tournament_id = p_tournament and round = v_r + 1 and position = (v_p + 1) / 2;
      end if;
      insert into public.matches (tournament_id, round, position, next_match_id, next_slot)
      values (p_tournament, v_r, v_p, v_mid, case when v_mid is null then null when v_p % 2 = 1 then 'a' else 'b' end);
    end loop;
  end loop;

  -- Los "byes" (pases directos) se reparten en posiciones impares y luego pares,
  -- para que no se acumulen en un mismo lado del cuadro.
  select array_agg(p order by (p + 1) % 2, p) into v_order from generate_series(1, v_half) p;

  for v_p in 1..v_half loop
    if v_p <= v_byes then
      update public.matches
      set a_id = v_regs[v_idx], winner_id = v_regs[v_idx], status = 'confirmado'
      where tournament_id = p_tournament and round = 1 and position = v_order[v_p]
      returning id into v_id;
      v_idx := v_idx + 1;
      perform public._advance(v_id);
    else
      update public.matches set a_id = v_regs[v_idx], b_id = v_regs[v_idx + 1]
      where tournament_id = p_tournament and round = 1 and position = v_order[v_p];
      v_idx := v_idx + 2;
    end if;
  end loop;

  update public.tournaments set status = 'en_curso' where id = p_tournament;
  return v_size / 2;
end $$;

create or replace function public.report_result(p_match uuid, p_score_a int, p_score_b int, p_evidence text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_m    public.matches;
  v_need int;
begin
  select m.* into v_m from public.matches m where m.id = p_match for update;
  if not found then raise exception 'Partida no encontrada'; end if;
  if v_m.a_id is null or v_m.b_id is null then raise exception 'La partida aún no tiene ambos rivales'; end if;
  if v_m.status = 'confirmado' then raise exception 'El resultado ya está confirmado'; end if;

  select (best_of / 2) + 1 into v_need from public.tournaments where id = v_m.tournament_id;
  if p_score_a < 0 or p_score_b < 0 or p_score_a = p_score_b or greatest(p_score_a, p_score_b) <> v_need then
    raise exception 'Marcador no válido: el ganador debe llegar a % victorias', v_need;
  end if;

  if public.is_admin() then
    update public.matches set score_a = p_score_a, score_b = p_score_b, evidence_url = coalesce(p_evidence, evidence_url),
      winner_id = case when p_score_a > p_score_b then a_id else b_id end,
      status = 'confirmado', reported_by = auth.uid(), updated_at = now()
    where id = p_match;
    perform public._advance(p_match);
  elsif public.acts_for(v_m.a_id) or public.acts_for(v_m.b_id) then
    update public.matches set score_a = p_score_a, score_b = p_score_b, evidence_url = p_evidence,
      winner_id = null, status = 'reportado', reported_by = auth.uid(), updated_at = now()
    where id = p_match;
  else
    raise exception 'No participas en esta partida';
  end if;
end $$;

-- El rival confirma (p_accept = true) o abre una disputa (false).
create or replace function public.respond_result(p_match uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_m       public.matches;
  v_rep_reg uuid;
begin
  select * into v_m from public.matches where id = p_match for update;
  if not found then raise exception 'Partida no encontrada'; end if;
  if v_m.status <> 'reportado' then raise exception 'No hay un resultado pendiente de confirmar'; end if;

  -- Inscripción que reportó: la que representa quien reportó.
  v_rep_reg := case
    when exists (select 1 from public.registrations r left join public.teams t on t.id = r.team_id
                 where r.id = v_m.a_id and (r.player_id = v_m.reported_by or t.captain_id = v_m.reported_by))
    then v_m.a_id else v_m.b_id end;

  if not (public.acts_for(case when v_rep_reg = v_m.a_id then v_m.b_id else v_m.a_id end)) then
    raise exception 'Solo el rival puede confirmar o disputar el resultado';
  end if;

  if p_accept then
    update public.matches
    set status = 'confirmado', winner_id = case when score_a > score_b then a_id else b_id end, updated_at = now()
    where id = p_match;
    perform public._advance(p_match);
  else
    update public.matches set status = 'disputa', updated_at = now() where id = p_match;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Scrims (partidas de práctica)
-- ---------------------------------------------------------------------
create table if not exists public.scrims (
  id            uuid primary key default gen_random_uuid(),
  game          public.juego not null,
  host_user_id  uuid not null references public.profiles (id) on delete cascade default auth.uid(),
  host_team_id  uuid references public.teams (id) on delete cascade,
  rival_user_id uuid references public.profiles (id) on delete set null,
  rival_team_id uuid references public.teams (id) on delete set null,
  scheduled_at  timestamptz not null,
  best_of       int not null default 3 check (best_of between 1 and 9),
  notes         text check (char_length(notes) <= 300),
  status        text not null default 'abierta' check (status in ('abierta', 'aceptada', 'finalizada', 'cancelada')),
  score_host    int check (score_host >= 0),
  score_rival   int check (score_rival >= 0),
  created_at    timestamptz not null default now(),
  check (game <> 'unite' or host_team_id is not null)
);

create index if not exists scrims_date_idx on public.scrims (scheduled_at);

create or replace function public.accept_scrim(p_scrim uuid, p_team uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_s public.scrims;
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesión'; end if;
  select * into v_s from public.scrims where id = p_scrim for update;
  if not found then raise exception 'Scrim no encontrada'; end if;
  if v_s.status <> 'abierta' then raise exception 'Esta scrim ya no está disponible'; end if;
  if v_s.host_user_id = auth.uid() then raise exception 'No puedes aceptar tu propia scrim'; end if;

  if v_s.host_team_id is not null then
    if p_team is null or not public.is_captain(p_team) then
      raise exception 'Debes ser capitán de un equipo para aceptar';
    end if;
    if p_team = v_s.host_team_id then raise exception 'No puedes jugar contra tu propio equipo'; end if;
    if (select game from public.teams where id = p_team) <> v_s.game then
      raise exception 'Tu equipo no es de este juego';
    end if;
  end if;

  update public.scrims
  set status = 'aceptada', rival_user_id = auth.uid(), rival_team_id = p_team
  where id = p_scrim;
end $$;

create or replace function public.report_scrim(p_scrim uuid, p_host int, p_rival int)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.scrims
  set score_host = p_host, score_rival = p_rival, status = 'finalizada'
  where id = p_scrim and status = 'aceptada'
    and auth.uid() in (host_user_id, rival_user_id);
  if not found then raise exception 'No puedes reportar esta scrim'; end if;
end $$;

create or replace function public.cancel_scrim(p_scrim uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.scrims set status = 'cancelada'
  where id = p_scrim and status in ('abierta', 'aceptada')
    and (auth.uid() in (host_user_id, rival_user_id) or public.is_admin());
  if not found then raise exception 'No puedes cancelar esta scrim'; end if;
end $$;

-- ---------------------------------------------------------------------
-- Ranking: 3 puntos por victoria en partidas oficiales, +10 por título.
-- Los pases directos (byes) no cuentan.
-- ---------------------------------------------------------------------
create or replace view public.ranking with (security_invoker = true) as
with results as (
  select m.winner_id as reg_id, 1 as wins, 0 as losses
  from public.matches m
  where m.status = 'confirmado' and m.a_id is not null and m.b_id is not null
  union all
  select case when m.winner_id = m.a_id then m.b_id else m.a_id end, 0, 1
  from public.matches m
  where m.status = 'confirmado' and m.a_id is not null and m.b_id is not null
),
titles as (
  select champion_id as reg_id, 1 as titles from public.tournaments where champion_id is not null
),
per_reg as (
  select r.id, r.team_id, r.player_id, t.game,
         coalesce(sum(res.wins), 0) as wins, coalesce(sum(res.losses), 0) as losses,
         coalesce(max(ti.titles), 0) as titles
  from public.registrations r
  join public.tournaments t on t.id = r.tournament_id
  left join results res on res.reg_id = r.id
  left join titles ti on ti.reg_id = r.id
  group by r.id, r.team_id, r.player_id, t.game
)
select game,
       team_id,
       player_id,
       sum(wins)::int   as wins,
       sum(losses)::int as losses,
       sum(titles)::int as titles,
       (sum(wins) * 3 + sum(titles) * 10)::int as points
from per_reg
group by game, team_id, player_id
having sum(wins) + sum(losses) > 0;

-- ---------------------------------------------------------------------
-- Seguridad (Row Level Security)
-- Todo es de lectura pública; las escrituras sensibles pasan por funciones.
-- ---------------------------------------------------------------------
alter table public.profiles      enable row level security;
alter table public.teams         enable row level security;
alter table public.team_members  enable row level security;
alter table public.tournaments   enable row level security;
alter table public.registrations enable row level security;
alter table public.matches       enable row level security;
alter table public.scrims        enable row level security;

drop policy if exists "lectura publica" on public.profiles;
create policy "lectura publica" on public.profiles for select using (true);
drop policy if exists "editar mi perfil" on public.profiles;
create policy "editar mi perfil" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "lectura publica" on public.teams;
create policy "lectura publica" on public.teams for select using (true);
drop policy if exists "crear equipo" on public.teams;
create policy "crear equipo" on public.teams for insert with check (captain_id = auth.uid());
drop policy if exists "capitan edita" on public.teams;
create policy "capitan edita" on public.teams for update using (captain_id = auth.uid());
drop policy if exists "capitan borra" on public.teams;
create policy "capitan borra" on public.teams for delete using (captain_id = auth.uid() or public.is_admin());

drop policy if exists "lectura publica" on public.team_members;
create policy "lectura publica" on public.team_members for select using (true);
drop policy if exists "capitan cambia rol" on public.team_members;
create policy "capitan cambia rol" on public.team_members for update
  using (public.is_captain(team_id)) with check (role <> 'capitan');
drop policy if exists "salir o expulsar" on public.team_members;
create policy "salir o expulsar" on public.team_members for delete
  using (role <> 'capitan' and (user_id = auth.uid() or public.is_captain(team_id)));

drop policy if exists "lectura publica" on public.tournaments;
create policy "lectura publica" on public.tournaments for select using (status <> 'borrador' or public.is_admin());
drop policy if exists "admin gestiona" on public.tournaments;
create policy "admin gestiona" on public.tournaments for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "lectura publica" on public.registrations;
create policy "lectura publica" on public.registrations for select using (true);
drop policy if exists "retirar inscripcion" on public.registrations;
create policy "retirar inscripcion" on public.registrations for delete using (
  public.is_admin() or (
    public.acts_for(id)
    and (select status from public.tournaments where id = tournament_id) = 'inscripciones'
  )
);

drop policy if exists "lectura publica" on public.matches;
create policy "lectura publica" on public.matches for select using (true);
drop policy if exists "admin programa" on public.matches;
create policy "admin programa" on public.matches for update using (public.is_admin());

drop policy if exists "lectura publica" on public.scrims;
create policy "lectura publica" on public.scrims for select using (true);
drop policy if exists "publicar scrim" on public.scrims;
create policy "publicar scrim" on public.scrims for insert with check (
  host_user_id = auth.uid() and status = 'abierta'
  and rival_user_id is null and rival_team_id is null
  and (host_team_id is null or public.is_captain(host_team_id))
);

-- Permisos por columna: nadie puede darse admin ni cambiar al capitán desde la web.
revoke insert, update on public.profiles from anon, authenticated;
grant update (username, display_name, avatar_url, country, main_game, unite_role, trainer_id, bio)
  on public.profiles to authenticated;

revoke update on public.teams from anon, authenticated;
grant update (name, tag, logo_url, description) on public.teams to authenticated;

revoke insert, update on public.team_members from anon, authenticated;
grant update (role) on public.team_members to authenticated;

revoke insert on public.registrations from anon, authenticated;

revoke insert on public.matches from anon, authenticated;
revoke update on public.matches from anon, authenticated;
grant update (scheduled_at) on public.matches to authenticated;

revoke update on public.scrims from anon, authenticated;

-- Funciones: solo usuarios con sesión pueden ejecutarlas.
revoke execute on function public._advance(uuid) from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.handle_new_team() from public, anon, authenticated;
-- Ayudantes de las políticas: solo los necesitan usuarios con sesión
-- (is_admin también lo usa la lectura pública de torneos).
revoke execute on function public.acts_for(uuid) from public, anon;
revoke execute on function public.is_captain(uuid) from public, anon;
grant execute on function public.acts_for(uuid) to authenticated;
grant execute on function public.is_captain(uuid) to authenticated;
do $$
declare f text;
begin
  foreach f in array array[
    'public.join_team(text)',
    'public.register_tournament(uuid, uuid)',
    'public.generate_bracket(uuid)',
    'public.report_result(uuid, int, int, text)',
    'public.respond_result(uuid, boolean)',
    'public.accept_scrim(uuid, uuid)',
    'public.report_scrim(uuid, int, int)',
    'public.cancel_scrim(uuid)'
  ] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

grant select on public.ranking to anon, authenticated;

-- ---------------------------------------------------------------------
-- Tres juegos (también en supabase/migrations/20261229_tres_juegos.sql)
-- ---------------------------------------------------------------------
-- Tres juegos: Pokémon Champions, Honor of Kings y Mobile Legends.
-- Solo agrega: no borra datos. 'unite' queda en el tipo porque Postgres no permite quitar valores.

alter type public.juego add value if not exists 'hok';
alter type public.juego add value if not exists 'mlbb';

alter table public.teams alter column game drop default;

-- Qué juega cada jugador, con su línea y su ID dentro de cada juego.
-- Se compara como texto porque los valores nuevos del tipo no se pueden usar en la misma transacción.
create table if not exists public.player_games (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  game       public.juego not null,
  role       text,
  game_id    text check (char_length(game_id) <= 40),
  created_at timestamptz not null default now(),
  primary key (user_id, game),
  constraint player_games_role_check check (
    role is null
    or (game::text = 'hok'  and role in ('clash', 'jungla', 'mid', 'farm', 'roam'))
    or (game::text = 'mlbb' and role in ('exp', 'jungla', 'mid', 'gold', 'roam'))
  )
);
create index if not exists player_games_game_idx on public.player_games (game, role);

insert into public.player_games (user_id, game, game_id)
select id, main_game, trainer_id from public.profiles where main_game::text = 'champions'
on conflict do nothing;

alter table public.player_games enable row level security;
drop policy if exists "lectura publica" on public.player_games;
create policy "lectura publica" on public.player_games for select using (true);
drop policy if exists "agregar mi juego" on public.player_games;
create policy "agregar mi juego" on public.player_games for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "editar mi juego" on public.player_games;
create policy "editar mi juego" on public.player_games for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "quitar mi juego" on public.player_games;
create policy "quitar mi juego" on public.player_games for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.player_games from anon, authenticated;
grant select on public.player_games to anon, authenticated;
grant insert, update, delete on public.player_games to authenticated;

-- Los juegos 5 vs 5 exigen equipo para publicar una scrim; Champions no.
alter table public.scrims drop constraint if exists scrims_check;
alter table public.scrims drop constraint if exists scrims_equipo_check;
alter table public.scrims add constraint scrims_equipo_check check (game::text = 'champions' or host_team_id is not null);

-- ---------------------------------------------------------------------
-- Ficha del jugador en cada juego: estadísticas, héroes y contacto.
-- Las estadísticas las declara el propio jugador.
-- ---------------------------------------------------------------------
alter table public.player_games add column if not exists matches int check (matches between 0 and 200000);
alter table public.player_games add column if not exists win_rate numeric(4, 1) check (win_rate between 0 and 100);
alter table public.player_games add column if not exists clan text check (char_length(clan) <= 40);
alter table public.player_games add column if not exists looking_for_team boolean not null default false;

create table if not exists public.player_heroes (
  user_id  uuid not null,
  game     public.juego not null,
  hero     text not null check (char_length(hero) between 1 and 40),
  matches  int check (matches between 0 and 200000),
  win_rate numeric(4, 1) check (win_rate between 0 and 100),
  position int not null default 1,
  primary key (user_id, game, hero),
  foreign key (user_id, game) references public.player_games (user_id, game) on delete cascade
);

-- El contacto va en su propia tabla porque solo lo ven usuarios con sesión.
create table if not exists public.player_contacts (
  user_id  uuid primary key references public.profiles (id) on delete cascade,
  discord  text check (char_length(discord) <= 60),
  whatsapp text check (whatsapp ~ '^\+[0-9]{8,15}$')
);

alter table public.player_heroes enable row level security;
alter table public.player_contacts enable row level security;
drop policy if exists "lectura publica" on public.player_heroes;
create policy "lectura publica" on public.player_heroes for select using (true);
drop policy if exists "agregar mis heroes" on public.player_heroes;
create policy "agregar mis heroes" on public.player_heroes for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "quitar mis heroes" on public.player_heroes;
create policy "quitar mis heroes" on public.player_heroes for delete to authenticated using (user_id = (select auth.uid()));
drop policy if exists "contacto con sesion" on public.player_contacts;
create policy "contacto con sesion" on public.player_contacts for select to authenticated using (true);
drop policy if exists "mi contacto" on public.player_contacts;
create policy "mi contacto" on public.player_contacts for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.player_heroes, public.player_contacts from anon, authenticated;
grant select on public.player_heroes to anon, authenticated;
grant insert, delete on public.player_heroes to authenticated;
grant select, insert, update, delete on public.player_contacts to authenticated;

-- Guarda la ficha y sus héroes de una sola vez, con los permisos de quien la llama.
create or replace function public.save_player_game(
  p_game public.juego, p_role text, p_game_id text, p_matches int, p_win_rate numeric,
  p_clan text, p_looking boolean, p_heroes jsonb
) returns void language plpgsql security invoker set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesión'; end if;
  if jsonb_array_length(p_heroes) > 5 then raise exception 'Puedes mostrar hasta 5'; end if;

  insert into public.player_games (user_id, game, role, game_id, matches, win_rate, clan, looking_for_team)
  values (auth.uid(), p_game, p_role, p_game_id, p_matches, p_win_rate, p_clan, coalesce(p_looking, false))
  on conflict (user_id, game) do update set
    role = excluded.role, game_id = excluded.game_id, matches = excluded.matches, win_rate = excluded.win_rate,
    clan = excluded.clan, looking_for_team = excluded.looking_for_team;

  delete from public.player_heroes where user_id = auth.uid() and game = p_game;
  insert into public.player_heroes (user_id, game, hero, matches, win_rate, position)
  select auth.uid(), p_game, h.hero, h.matches, h.win_rate, h.position
  from jsonb_to_recordset(p_heroes) as h(hero text, matches int, win_rate numeric, position int);
end $$;
revoke execute on function public.save_player_game(public.juego, text, text, int, numeric, text, boolean, jsonb) from public, anon;
grant execute on function public.save_player_game(public.juego, text, text, int, numeric, text, boolean, jsonb) to authenticated;


-- Panel de staff: un dueño que da y quita permisos, y registro de lo que hace la administración.

alter table public.profiles add column if not exists is_owner boolean not null default false;

-- Si todavía no hay dueño y existe un único administrador, ese es el dueño.
update public.profiles set is_owner = true
where is_admin
  and not exists (select 1 from public.profiles where is_owner)
  and (select count(*) from public.profiles where is_admin) = 1;

create table if not exists public.staff_log (
  id         bigint generated always as identity primary key,
  actor_id   uuid references public.profiles (id) on delete set null,
  action     text not null,
  detail     text not null,
  created_at timestamptz not null default now()
);
create index if not exists staff_log_fecha_idx on public.staff_log (created_at desc);

alter table public.staff_log enable row level security;
drop policy if exists "solo administracion" on public.staff_log;
create policy "solo administracion" on public.staff_log for select to authenticated using ((select public.is_admin()));
revoke all on public.staff_log from anon, authenticated;
grant select on public.staff_log to authenticated;

create or replace function public._log(p_action text, p_detail text)
returns void language sql security definer set search_path = public as $$
  insert into public.staff_log (actor_id, action, detail) values (auth.uid(), p_action, p_detail);
$$;

-- Solo el dueño nombra o retira staff. Nadie puede quitarle el acceso al dueño.
create or replace function public.set_staff(p_user uuid, p_staff boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_p public.profiles;
begin
  if not coalesce((select is_owner from public.profiles where id = auth.uid()), false) then
    raise exception 'Solo el dueño puede dar o quitar permisos';
  end if;
  if p_staff is null then raise exception 'Indica si das o quitas el permiso'; end if;
  select * into v_p from public.profiles where id = p_user for update;
  if not found then raise exception 'Jugador no encontrado'; end if;
  if v_p.is_owner then raise exception 'No se puede cambiar el permiso del dueño'; end if;
  if v_p.is_admin = p_staff then return; end if;
  update public.profiles set is_admin = p_staff where id = p_user;
  perform public._log(case when p_staff then 'Dio permiso de staff' else 'Quitó permiso de staff' end, v_p.display_name);
end $$;

create or replace function public._nombre_inscripcion(p_reg uuid)
returns text language sql stable security definer set search_path = public as $$
  select coalesce(t.name, p.display_name, 'Retirado')
  from (select 1) x
  left join public.registrations r on r.id = p_reg
  left join public.teams t on t.id = r.team_id
  left join public.profiles p on p.id = r.player_id;
$$;

create or replace function public._registrar_cambios()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_torneo text;
begin
  if auth.uid() is null or not public.is_admin() then return null; end if;

  if tg_table_name = 'tournaments' then
    if tg_op = 'INSERT' then
      perform public._log('Creó un torneo', new.name);
    elsif tg_op = 'DELETE' then
      perform public._log('Borró un torneo', old.name);
    elsif new.status is distinct from old.status then
      perform public._log('Cambió el estado de un torneo', new.name || ': ' || old.status || ' a ' || new.status);
    elsif (new.name, new.description, new.rules, new.starts_at, new.best_of, new.max_participants)
      is distinct from (old.name, old.description, old.rules, old.starts_at, old.best_of, old.max_participants) then
      perform public._log('Editó un torneo', new.name);
    end if;

  elsif tg_table_name = 'matches' then
    select name into v_torneo from public.tournaments where id = new.tournament_id;
    if new.status = 'confirmado' and old.status <> 'confirmado' and new.reported_by = auth.uid()
       and new.score_a is not null then
      perform public._log('Fijó un resultado', v_torneo || ': ' || public._nombre_inscripcion(new.a_id) || ' '
        || new.score_a || '-' || new.score_b || ' ' || public._nombre_inscripcion(new.b_id));
    elsif new.scheduled_at is distinct from old.scheduled_at then
      perform public._log('Programó una partida', v_torneo || ': ' || public._nombre_inscripcion(new.a_id)
        || ' vs ' || public._nombre_inscripcion(new.b_id));
    end if;

  elsif tg_table_name = 'registrations' then
    -- Al borrar un torneo o un equipo sus inscripciones caen en cascada: ahí no se registra cada una.
    select name into v_torneo from public.tournaments where id = old.tournament_id;
    if v_torneo is not null and old.registered_by <> auth.uid()
       and (old.team_id is null or exists (select 1 from public.teams where id = old.team_id)) then
      perform public._log('Retiró una inscripción', v_torneo || ': ' || coalesce(
        (select name from public.teams where id = old.team_id),
        (select display_name from public.profiles where id = old.player_id), 'Jugador'));
    end if;

  elsif tg_table_name = 'teams' then
    if old.captain_id <> auth.uid() then perform public._log('Borró un equipo', old.name); end if;

  elsif tg_table_name = 'scrims' then
    if new.status = 'cancelada' and old.status <> 'cancelada' and auth.uid() <> old.host_user_id
       and auth.uid() is distinct from old.rival_user_id then
      perform public._log('Canceló una scrim', coalesce(
        (select name from public.teams where id = old.host_team_id),
        (select display_name from public.profiles where id = old.host_user_id), 'Jugador'));
    end if;
  end if;
  return null;
end $$;

drop trigger if exists registro_torneos on public.tournaments;
create trigger registro_torneos after insert or update or delete on public.tournaments
  for each row execute function public._registrar_cambios();
drop trigger if exists registro_partidas on public.matches;
create trigger registro_partidas after update on public.matches
  for each row execute function public._registrar_cambios();
drop trigger if exists registro_inscripciones on public.registrations;
create trigger registro_inscripciones after delete on public.registrations
  for each row execute function public._registrar_cambios();
drop trigger if exists registro_equipos on public.teams;
create trigger registro_equipos after delete on public.teams
  for each row execute function public._registrar_cambios();
drop trigger if exists registro_scrims on public.scrims;
create trigger registro_scrims after update on public.scrims
  for each row execute function public._registrar_cambios();

revoke execute on function public._log(text, text) from public, anon, authenticated;
revoke execute on function public._nombre_inscripcion(uuid) from public, anon, authenticated;
revoke execute on function public._registrar_cambios() from public, anon, authenticated;
revoke execute on function public.set_staff(uuid, boolean) from public, anon;
grant execute on function public.set_staff(uuid, boolean) to authenticated;


-- La ficha guarda dos juegos de números: los de la temporada y los generales.
-- matches y win_rate son los generales; lo ya guardado queda como general.

alter table public.player_games add column if not exists season_matches int check (season_matches between 0 and 200000);
alter table public.player_games add column if not exists season_win_rate numeric(4, 1) check (season_win_rate between 0 and 100);
alter table public.player_games add column if not exists updated_at timestamptz not null default now();

alter table public.player_heroes add column if not exists scope text not null default 'general' check (scope in ('general', 'temporada'));
alter table public.player_heroes drop constraint if exists player_heroes_pkey;
alter table public.player_heroes add constraint player_heroes_pkey primary key (user_id, game, scope, hero);

drop function if exists public.save_player_game(public.juego, text, text, int, numeric, text, boolean, jsonb);

-- p_general y p_temporada: {"matches": 1, "win_rate": 50, "heroes": [{"hero": "", "matches": 1, "win_rate": 50, "position": 1}]}
create or replace function public.save_player_sheet(
  p_game public.juego, p_role text, p_game_id text, p_clan text, p_looking boolean, p_general jsonb, p_temporada jsonb
) returns void language plpgsql security invoker set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesión'; end if;
  if jsonb_array_length(p_general -> 'heroes') > 5 or jsonb_array_length(p_temporada -> 'heroes') > 5 then
    raise exception 'Puedes mostrar hasta 5';
  end if;

  insert into public.player_games (user_id, game, role, game_id, clan, looking_for_team,
    matches, win_rate, season_matches, season_win_rate, updated_at)
  values (auth.uid(), p_game, p_role, p_game_id, p_clan, coalesce(p_looking, false),
    (p_general ->> 'matches')::int, (p_general ->> 'win_rate')::numeric,
    (p_temporada ->> 'matches')::int, (p_temporada ->> 'win_rate')::numeric, now())
  on conflict (user_id, game) do update set
    role = excluded.role, game_id = excluded.game_id, clan = excluded.clan, looking_for_team = excluded.looking_for_team,
    matches = excluded.matches, win_rate = excluded.win_rate,
    season_matches = excluded.season_matches, season_win_rate = excluded.season_win_rate, updated_at = excluded.updated_at;

  delete from public.player_heroes where user_id = auth.uid() and game = p_game;
  insert into public.player_heroes (user_id, game, scope, hero, matches, win_rate, position)
  select auth.uid(), p_game, b.scope, h.hero, h.matches, h.win_rate, h.position
  from (values ('general', p_general -> 'heroes'), ('temporada', p_temporada -> 'heroes')) as b(scope, lista)
  cross join lateral jsonb_to_recordset(b.lista) as h(hero text, matches int, win_rate numeric, position int);
end $$;
revoke execute on function public.save_player_sheet(public.juego, text, text, text, boolean, jsonb, jsonb) from public, anon;
grant execute on function public.save_player_sheet(public.juego, text, text, text, boolean, jsonb, jsonb) to authenticated;

-- Apariencia: imágenes, GIF y videos cortos que el dueño y quien él designe cambian desde la web.

alter table public.profiles add column if not exists is_designer boolean not null default false;

create or replace function public.can_edit_media()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select is_owner or is_designer from public.profiles where id = auth.uid()), false);
$$;

create table if not exists public.site_media (
  slot       text primary key check (slot ~ '^[a-z0-9-]{3,40}$'),
  path       text not null check (path ~ '^[a-z0-9-]+/[a-z0-9-]+\.(webp|png|jpg|gif|mp4|webm)$'),
  poster     text check (poster ~ '^[a-z0-9-]+/[a-z0-9-]+\.(webp|png|jpg)$'),
  contain    boolean not null default false,
  pos_x      smallint not null default 50 check (pos_x between 0 and 100),
  pos_y      smallint not null default 50 check (pos_y between 0 and 100),
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  check (split_part(path, '/', 1) = slot and (poster is null or split_part(poster, '/', 1) = slot))
);
alter table public.site_media enable row level security;
drop policy if exists "lectura publica" on public.site_media;
create policy "lectura publica" on public.site_media for select using (true);
revoke all on public.site_media from anon, authenticated;
grant select on public.site_media to anon, authenticated;

create or replace function public.set_site_media(
  p_slot text, p_path text, p_poster text, p_contain boolean, p_x int, p_y int
) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.can_edit_media() then raise exception 'No tienes permiso para cambiar las imágenes'; end if;
  insert into public.site_media (slot, path, poster, contain, pos_x, pos_y, updated_by)
  values (p_slot, p_path, p_poster, p_contain, p_x, p_y, auth.uid())
  on conflict (slot) do update set
    path = excluded.path, poster = excluded.poster, contain = excluded.contain,
    pos_x = excluded.pos_x, pos_y = excluded.pos_y, updated_by = excluded.updated_by, updated_at = now();
  perform public._log('Cambió una imagen', p_slot);
end $$;

create or replace function public.clear_site_media(p_slot text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.can_edit_media() then raise exception 'No tienes permiso para cambiar las imágenes'; end if;
  delete from public.site_media where slot = p_slot;
  if found then perform public._log('Quitó una imagen', p_slot); end if;
end $$;

-- Solo el dueño designa quién cambia las imágenes.
create or replace function public.set_designer(p_user uuid, p_designer boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_p public.profiles;
begin
  if not coalesce((select is_owner from public.profiles where id = auth.uid()), false) then
    raise exception 'Solo el dueño puede dar o quitar permisos';
  end if;
  if p_designer is null then raise exception 'Indica si das o quitas el permiso'; end if;
  select * into v_p from public.profiles where id = p_user for update;
  if not found then raise exception 'Jugador no encontrado'; end if;
  if v_p.is_designer = p_designer then return; end if;
  update public.profiles set is_designer = p_designer where id = p_user;
  perform public._log(case when p_designer then 'Dio permiso de apariencia' else 'Quitó permiso de apariencia' end, v_p.display_name);
end $$;

revoke execute on function public.can_edit_media() from public, anon;
revoke execute on function public.set_site_media(text, text, text, boolean, int, int) from public, anon;
revoke execute on function public.clear_site_media(text) from public, anon;
revoke execute on function public.set_designer(uuid, boolean) from public, anon;
grant execute on function public.can_edit_media() to authenticated;
grant execute on function public.set_site_media(text, text, text, boolean, int, int) to authenticated;
grant execute on function public.clear_site_media(text) to authenticated;
grant execute on function public.set_designer(uuid, boolean) to authenticated;

-- Archivos: cualquiera los ve, solo quien tiene permiso sube o borra. Máximo 4 MB.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sitio', 'sitio', true, 4194304,
  array['image/webp', 'image/png', 'image/jpeg', 'image/gif', 'video/mp4', 'video/webm'])
on conflict (id) do update set
  public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "apariencia lista" on storage.objects;
create policy "apariencia lista" on storage.objects for select to authenticated
  using (bucket_id = 'sitio' and (select public.can_edit_media()));
drop policy if exists "apariencia sube" on storage.objects;
create policy "apariencia sube" on storage.objects for insert to authenticated
  with check (bucket_id = 'sitio' and (select public.can_edit_media()));
drop policy if exists "apariencia borra" on storage.objects;
create policy "apariencia borra" on storage.objects for delete to authenticated
  using (bucket_id = 'sitio' and (select public.can_edit_media()));

-- Foto de perfil: cada jugador sube la suya; el staff puede quitar una inapropiada.

-- Antes se podía escribir cualquier dirección en avatar_url; ahora solo cambia con set_avatar.
revoke update (avatar_url) on public.profiles from anon, authenticated;

create or replace function public.set_avatar(p_path text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesión'; end if;
  if p_path is not null and p_path !~ ('^' || auth.uid()::text || '/[0-9]{10,16}\.jpg$') then
    raise exception 'La foto no es válida';
  end if;
  update public.profiles set avatar_url = p_path where id = auth.uid();
end $$;

create or replace function public.clear_avatar(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_nombre text;
begin
  if not public.is_admin() then raise exception 'Solo la administración puede quitar fotos'; end if;
  update public.profiles set avatar_url = null where id = p_user and avatar_url is not null returning display_name into v_nombre;
  if found then perform public._log('Quitó una foto de perfil', v_nombre); end if;
end $$;

-- Cada quien sube solo a su carpeta y sin acumular archivos.
create or replace function public.can_upload_avatar(p_name text)
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null
    and p_name ~ ('^' || auth.uid()::text || '/[0-9]{10,16}\.jpg$')
    and (select count(*) from storage.objects where bucket_id = 'avatares' and name like auth.uid()::text || '/%') < 10;
$$;

revoke execute on function public.set_avatar(text) from public, anon;
revoke execute on function public.clear_avatar(uuid) from public, anon;
revoke execute on function public.can_upload_avatar(text) from public, anon;
grant execute on function public.set_avatar(text) to authenticated;
grant execute on function public.clear_avatar(uuid) to authenticated;
grant execute on function public.can_upload_avatar(text) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatares', 'avatares', true, 524288, array['image/jpeg'])
on conflict (id) do update set
  public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "avatar lista" on storage.objects;
create policy "avatar lista" on storage.objects for select to authenticated
  using (bucket_id = 'avatares' and (split_part(name, '/', 1) = (select auth.uid())::text or (select public.is_admin())));
drop policy if exists "avatar sube" on storage.objects;
create policy "avatar sube" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatares' and public.can_upload_avatar(name));
drop policy if exists "avatar borra" on storage.objects;
create policy "avatar borra" on storage.objects for delete to authenticated
  using (bucket_id = 'avatares' and (split_part(name, '/', 1) = (select auth.uid())::text or (select public.is_admin())));

-- Personajes: héroes y Pokémon que la administración agrega o corrige, con su imagen de referencia.
-- La lista de fábrica vive en el código; aquí solo se guarda lo que cambia sobre ella.

create table if not exists public.characters (
  game       public.juego not null,
  name       text not null check (char_length(name) between 2 and 40 and name = btrim(name)),
  image      text check (image ~ '^(champions|hok|mlbb)/[a-z0-9-]+\.(webp|png)$'),
  data       jsonb check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 8000),
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (game, name),
  check (image is null or split_part(image, '/', 1) = game::text)
);
create unique index if not exists characters_sin_repetir on public.characters (game, lower(name));

alter table public.characters enable row level security;
drop policy if exists "lectura publica" on public.characters;
create policy "lectura publica" on public.characters for select using (true);
revoke all on public.characters from anon, authenticated;
grant select on public.characters to anon, authenticated;

create or replace function public.can_edit_characters()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin or is_owner or is_designer from public.profiles where id = auth.uid()), false);
$$;

create or replace function public.set_character_data(p_game public.juego, p_name text, p_data jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.can_edit_characters() then raise exception 'No tienes permiso para editar personajes'; end if;
  insert into public.characters (game, name, data, updated_by) values (p_game, p_name, p_data, auth.uid())
  on conflict (game, name) do update set data = excluded.data, updated_by = excluded.updated_by, updated_at = now();
  delete from public.characters where game = p_game and name = p_name and data is null and image is null;
  perform public._log('Editó un personaje', p_game || ': ' || p_name);
end $$;

create or replace function public.set_character_image(p_game public.juego, p_name text, p_image text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.can_edit_characters() then raise exception 'No tienes permiso para editar personajes'; end if;
  insert into public.characters (game, name, image, updated_by) values (p_game, p_name, p_image, auth.uid())
  on conflict (game, name) do update set image = excluded.image, updated_by = excluded.updated_by, updated_at = now();
  delete from public.characters where game = p_game and name = p_name and data is null and image is null;
  -- Una tanda de imágenes deja una sola línea en el registro.
  if not exists (select 1 from public.staff_log where actor_id = auth.uid() and action = 'Cambió imágenes de personajes'
      and detail = p_game::text and created_at > now() - interval '10 minutes') then
    perform public._log('Cambió imágenes de personajes', p_game::text);
  end if;
end $$;

create or replace function public.delete_character(p_game public.juego, p_name text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.can_edit_characters() then raise exception 'No tienes permiso para editar personajes'; end if;
  delete from public.characters where game = p_game and name = p_name;
  if found then perform public._log('Quitó un personaje', p_game || ': ' || p_name); end if;
end $$;

revoke execute on function public.can_edit_characters() from public, anon;
revoke execute on function public.set_character_data(public.juego, text, jsonb) from public, anon;
revoke execute on function public.set_character_image(public.juego, text, text) from public, anon;
revoke execute on function public.delete_character(public.juego, text) from public, anon;
grant execute on function public.can_edit_characters() to authenticated;
grant execute on function public.set_character_data(public.juego, text, jsonb) to authenticated;
grant execute on function public.set_character_image(public.juego, text, text) to authenticated;
grant execute on function public.delete_character(public.juego, text) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('personajes', 'personajes', true, 262144, array['image/webp', 'image/png'])
on conflict (id) do update set
  public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "personajes lista" on storage.objects;
create policy "personajes lista" on storage.objects for select to authenticated
  using (bucket_id = 'personajes' and (select public.can_edit_characters()));
drop policy if exists "personajes sube" on storage.objects;
create policy "personajes sube" on storage.objects for insert to authenticated
  with check (bucket_id = 'personajes' and (select public.can_edit_characters()));
drop policy if exists "personajes borra" on storage.objects;
create policy "personajes borra" on storage.objects for delete to authenticated
  using (bucket_id = 'personajes' and (select public.can_edit_characters()));

-- Cruces entre héroes según las estadísticas de partidas, traídos desde la administración.
create table if not exists public.matchups (
  game       public.juego primary key,
  -- { "Miya": { "por": ["Belerick"], "contra": ["Saber"], "t": "2026-12-29T20:00:00Z" } }
  data       jsonb not null default '{}' check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 300000),
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.matchups enable row level security;
drop policy if exists "lectura publica" on public.matchups;
create policy "lectura publica" on public.matchups for select using (true);
revoke all on public.matchups from anon, authenticated;
grant select on public.matchups to anon, authenticated;

create or replace function public.merge_matchups(p_game public.juego, p_data jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.can_edit_characters() then raise exception 'No tienes permiso para editar personajes'; end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object' then raise exception 'Los datos no son válidos'; end if;
  insert into public.matchups (game, data, updated_by) values (p_game, p_data, auth.uid())
  on conflict (game) do update set data = matchups.data || excluded.data, updated_by = excluded.updated_by, updated_at = now();
  -- Los datos llegan por partes: una sola línea en el registro por actualización.
  if not exists (select 1 from public.staff_log where actor_id = auth.uid() and action = 'Actualizó los cruces'
      and detail = p_game::text and created_at > now() - interval '30 minutes') then
    perform public._log('Actualizó los cruces', p_game::text);
  end if;
end $$;
revoke execute on function public.merge_matchups(public.juego, jsonb) from public, anon;
grant execute on function public.merge_matchups(public.juego, jsonb) to authenticated;

-- Champions: correcciones de la administración sobre la base de datos del juego.
create table if not exists public.champions_edits (
  kind       text not null check (kind in ('pokemon', 'movimiento', 'habilidad', 'objeto')),
  id         text not null check (id ~ '^[a-z0-9]{2,40}$'),
  data       jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 8000),
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (kind, id)
);
alter table public.champions_edits enable row level security;
drop policy if exists "lectura publica" on public.champions_edits;
create policy "lectura publica" on public.champions_edits for select using (true);
revoke all on public.champions_edits from anon, authenticated;
grant select on public.champions_edits to anon, authenticated;

-- Con p_data nulo se vuelve a los datos originales.
create or replace function public.set_champions_edit(p_kind text, p_id text, p_name text, p_data jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.can_edit_characters() then raise exception 'No tienes permiso para editar personajes'; end if;
  if p_data is null then
    delete from public.champions_edits where kind = p_kind and id = p_id;
  else
    insert into public.champions_edits (kind, id, data, updated_by) values (p_kind, p_id, p_data, auth.uid())
    on conflict (kind, id) do update set data = excluded.data, updated_by = excluded.updated_by, updated_at = now();
  end if;
  perform public._log('Editó datos de Champions', left(p_name, 60));
end $$;
revoke execute on function public.set_champions_edit(text, text, text, jsonb) from public, anon;
grant execute on function public.set_champions_edit(text, text, text, jsonb) to authenticated;

-- Champions: equipos guardados del constructor.
create table if not exists public.champions_teams (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name       text not null check (char_length(btrim(name)) between 1 and 40),
  format     text not null default 'dobles' check (format in ('dobles', 'individual')),
  shared     boolean not null default false,
  data       jsonb not null check (jsonb_typeof(data) = 'array' and jsonb_array_length(data) between 1 and 6 and pg_column_size(data) < 8000),
  updated_at timestamptz not null default now()
);
create index if not exists champions_teams_owner on public.champions_teams (owner_id, updated_at desc);
alter table public.champions_teams enable row level security;
drop policy if exists "ve los suyos" on public.champions_teams;
create policy "ve los suyos" on public.champions_teams for select using (owner_id = (select auth.uid()));
drop policy if exists "crea los suyos" on public.champions_teams;
create policy "crea los suyos" on public.champions_teams for insert with check (owner_id = (select auth.uid()));
drop policy if exists "edita los suyos" on public.champions_teams;
create policy "edita los suyos" on public.champions_teams for update using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
drop policy if exists "borra los suyos" on public.champions_teams;
create policy "borra los suyos" on public.champions_teams for delete using (owner_id = (select auth.uid()));
revoke all on public.champions_teams from anon, authenticated;
grant select, delete on public.champions_teams to authenticated;
grant insert (name, format, shared, data) on public.champions_teams to authenticated;
grant update (name, format, shared, data) on public.champions_teams to authenticated;

create or replace function public._equipo_champions()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    -- Un candado por jugador: dos envíos a la vez no pueden pasarse del límite.
    perform pg_advisory_xact_lock(hashtext('champions_teams' || new.owner_id::text));
    if (select count(*) from champions_teams where owner_id = new.owner_id) >= 50 then
      raise exception 'Puedes guardar hasta 50 equipos. Borra alguno para crear otro';
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
revoke execute on function public._equipo_champions() from public, anon, authenticated;
drop trigger if exists equipo_champions on public.champions_teams;
create trigger equipo_champions before insert or update on public.champions_teams for each row execute function public._equipo_champions();

-- Un equipo compartido solo se abre con su enlace: no hay forma de listarlos.
create or replace function public.shared_champions_team(p_id uuid)
returns table (name text, format text, data jsonb, owner text)
language sql stable security definer set search_path = public as $$
  select t.name, t.format, t.data, p.display_name from champions_teams t join profiles p on p.id = t.owner_id where t.id = p_id and t.shared
$$;
revoke execute on function public.shared_champions_team(uuid) from public;
grant execute on function public.shared_champions_team(uuid) to anon, authenticated;

-- Lista de personas registradas para la administración. El correo solo lo recibe el dueño.
create or replace function public.admin_users()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_dueno boolean := coalesce((select is_owner from public.profiles where id = auth.uid()), false);
begin
  if not public.is_admin() and not v_dueno then raise exception 'Esta lista es solo para la administración'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', p.id, 'nombre', p.display_name, 'usuario', p.username, 'avatar', p.avatar_url, 'pais', p.country,
      'registro', u.created_at, 'ultima', u.last_sign_in_at,
      'correo', case when v_dueno then u.email end,
      'entra_con', (select coalesce(jsonb_agg(distinct i.provider), '[]') from auth.identities i where i.user_id = p.id),
      'dueno', p.is_owner, 'staff', p.is_admin, 'apariencia', p.is_designer,
      'discord', c.discord, 'whatsapp', c.whatsapp,
      'equipos', (select coalesce(jsonb_agg(jsonb_build_object('nombre', t.name, 'juego', t.game) order by t.name), '[]') from public.team_members m join public.teams t on t.id = m.team_id where m.user_id = p.id),
      'fichas', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'juego', g.game, 'linea', g.role, 'id_juego', g.game_id, 'clan', g.clan, 'busca', g.looking_for_team,
          'partidas', g.matches, 'victorias', g.win_rate, 'partidas_temporada', g.season_matches, 'victorias_temporada', g.season_win_rate,
          'personajes', (select coalesce(jsonb_agg(distinct h.hero), '[]') from public.player_heroes h where h.user_id = g.user_id and h.game = g.game)
        ) order by g.game), '[]')
        from public.player_games g where g.user_id = p.id
      )
    ) order by u.created_at desc)
    from public.profiles p
    join auth.users u on u.id = p.id
    left join public.player_contacts c on c.user_id = p.id
  ), '[]');
end $$;
revoke execute on function public.admin_users() from public, anon;
grant execute on function public.admin_users() to authenticated;

-- Enlaces de la comunidad (Discord, Twitch) y datos del asistente. Se leen en toda la web.
create table if not exists public.site_config (
  key        text primary key check (key in ('discord', 'twitch', 'bot', 'redes')),
  value      jsonb not null check (jsonb_typeof(value) = 'object' and pg_column_size(value) < 40000),
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.site_config drop constraint if exists site_config_key_check;
alter table public.site_config add constraint site_config_key_check check (key in ('discord', 'twitch', 'bot', 'redes'));
alter table public.site_config enable row level security;
drop policy if exists "lectura publica" on public.site_config;
create policy "lectura publica" on public.site_config for select using (true);
revoke all on public.site_config from anon, authenticated;
grant select (key, value) on public.site_config to anon, authenticated;

-- El staff cambia los canales de Twitch; el Discord oficial y el asistente, solo el dueño.
create or replace function public.set_site_config(p_key text, p_value jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_dueno boolean := coalesce((select is_owner from public.profiles where id = auth.uid()), false);
begin
  if not v_dueno and not (p_key = 'twitch' and public.is_admin()) then
    raise exception 'No tienes permiso para cambiar esto';
  end if;
  insert into public.site_config (key, value, updated_by) values (p_key, p_value, auth.uid())
  on conflict (key) do update set value = excluded.value, updated_by = excluded.updated_by, updated_at = now();
  perform public._log('Cambió la comunidad', case p_key when 'discord' then 'Discord' when 'twitch' then 'Canales de Twitch' when 'redes' then 'Redes sociales' else 'Asistente' end);
end $$;
revoke execute on function public.set_site_config(text, jsonb) from public, anon;
grant execute on function public.set_site_config(text, jsonb) to authenticated;

-- Contacto privado del registro: solo lo ven la propia persona y el dueño del sitio.
create table if not exists public.member_private (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  whatsapp text check (whatsapp ~ '^\+[0-9]{8,15}$'),
  discord text check (char_length(discord) between 2 and 60),
  correo text check (char_length(correo) <= 120 and correo ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  novedades boolean not null default false,
  novedades_desde timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint al_menos_un_contacto check (num_nonnulls(whatsapp, discord, correo) >= 1)
);
alter table public.member_private enable row level security;
drop policy if exists "mi registro" on public.member_private;
create policy "mi registro" on public.member_private for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.member_private from anon, authenticated;
grant select on public.member_private to authenticated;
grant insert (user_id, whatsapp, discord, correo, novedades), update (user_id, whatsapp, discord, correo, novedades) on public.member_private to authenticated;

-- Las fechas las pone la base: queda constancia de cuándo aceptó recibir novedades.
create or replace function public.member_private_fechas()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  if not new.novedades then new.novedades_desde := null;
  elsif tg_op = 'INSERT' then new.novedades_desde := now();
  elsif not old.novedades then new.novedades_desde := now();
  end if;
  return new;
end $$;
drop trigger if exists member_private_fechas on public.member_private;
create trigger member_private_fechas before insert or update on public.member_private
  for each row execute function public.member_private_fechas();

-- Lista de registrados: el correo y el contacto privado solo los recibe el dueño.
create or replace function public.admin_users()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_dueno boolean := coalesce((select is_owner from public.profiles where id = auth.uid()), false);
begin
  if not public.is_admin() and not v_dueno then raise exception 'Esta lista es solo para la administración'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', p.id, 'nombre', p.display_name, 'usuario', p.username, 'avatar', p.avatar_url, 'pais', p.country,
      'registro', u.created_at, 'ultima', u.last_sign_in_at,
      'correo', case when v_dueno then u.email end,
      'entra_con', (select coalesce(jsonb_agg(distinct i.provider), '[]') from auth.identities i where i.user_id = p.id),
      'dueno', p.is_owner, 'staff', p.is_admin, 'apariencia', p.is_designer,
      'discord', c.discord, 'whatsapp', c.whatsapp,
      'whatsapp_registro', case when v_dueno then r.whatsapp end,
      'discord_registro', case when v_dueno then r.discord end,
      'correo_registro', case when v_dueno then r.correo end,
      'novedades', case when v_dueno then coalesce(r.novedades, false) end,
      'novedades_desde', case when v_dueno then r.novedades_desde end,
      'equipos', (select coalesce(jsonb_agg(jsonb_build_object('nombre', t.name, 'juego', t.game) order by t.name), '[]') from public.team_members m join public.teams t on t.id = m.team_id where m.user_id = p.id),
      'fichas', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'juego', g.game, 'linea', g.role, 'id_juego', g.game_id, 'clan', g.clan, 'busca', g.looking_for_team,
          'partidas', g.matches, 'victorias', g.win_rate, 'partidas_temporada', g.season_matches, 'victorias_temporada', g.season_win_rate,
          'personajes', (select coalesce(jsonb_agg(distinct h.hero), '[]') from public.player_heroes h where h.user_id = g.user_id and h.game = g.game)
        ) order by g.game), '[]')
        from public.player_games g where g.user_id = p.id
      )
    ) order by u.created_at desc)
    from public.profiles p
    join auth.users u on u.id = p.id
    left join public.player_contacts c on c.user_id = p.id
    left join public.member_private r on r.user_id = p.id
  ), '[]');
end $$;
revoke execute on function public.admin_users() from public, anon;
grant execute on function public.admin_users() to authenticated;

-- Equipos: subcapitán, invitaciones que el jugador confirma, escudo subido a la web y un solo equipo por juego.

-- Un jugador, un equipo por juego: lo garantiza la propia tabla, aunque lleguen dos pedidos a la vez.
alter table public.team_members add column if not exists game public.juego;
update public.team_members m set game = t.game from public.teams t where t.id = m.team_id and m.game is null;
alter table public.team_members alter column game set not null;
create unique index if not exists team_members_un_equipo_por_juego on public.team_members (user_id, game);

alter table public.team_members drop constraint if exists team_members_role_check;
alter table public.team_members add constraint team_members_role_check check (role in ('capitan', 'subcapitan', 'titular', 'suplente'));
create unique index if not exists team_members_un_subcapitan on public.team_members (team_id) where role = 'subcapitan';

create or replace function public._juego_miembro()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  select game into new.game from public.teams where id = new.team_id;
  if exists (select 1 from public.team_members where user_id = new.user_id and game = new.game and team_id <> new.team_id) then
    raise exception 'Ya perteneces a un equipo de este juego';
  end if;
  return new;
end $$;
drop trigger if exists juego_miembro on public.team_members;
create trigger juego_miembro before insert on public.team_members for each row execute function public._juego_miembro();

-- Seleccionados por el capitán que todavía no confirman. No cuentan como integrantes.
create table if not exists public.team_invites (
  team_id uuid not null references public.teams(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'titular' check (role in ('subcapitan', 'titular')),
  created_at timestamptz not null default now(),
  primary key (team_id, user_id)
);
create index if not exists team_invites_user on public.team_invites (user_id);
create unique index if not exists team_invites_un_subcapitan on public.team_invites (team_id) where role = 'subcapitan';
alter table public.team_invites enable row level security;

create or replace function public.manages_team(p_team uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.team_members where team_id = p_team and user_id = auth.uid() and role in ('capitan', 'subcapitan'));
$$;
create or replace function public.in_team(p_team uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.team_members where team_id = p_team and user_id = auth.uid());
$$;
revoke execute on function public.manages_team(uuid) from public, anon;
revoke execute on function public.in_team(uuid) from public, anon;
grant execute on function public.manages_team(uuid) to authenticated;
grant execute on function public.in_team(uuid) to authenticated;

drop policy if exists "invitacion propia o de mi equipo" on public.team_invites;
create policy "invitacion propia o de mi equipo" on public.team_invites for select to authenticated
  using (user_id = (select auth.uid()) or public.in_team(team_id));
revoke all on public.team_invites from anon, authenticated;
grant select on public.team_invites to authenticated;

-- Los equipos se crean y los roles se cambian solo con las funciones de abajo.
revoke insert, update on public.teams from anon, authenticated;
grant update (name, tag, logo_url, description) on public.teams to authenticated;
revoke insert, update on public.team_members from anon, authenticated;
revoke update (role) on public.team_members from authenticated;
drop policy if exists "capitan cambia rol" on public.team_members;
drop policy if exists "salir o expulsar" on public.team_members;
create policy "salir o expulsar" on public.team_members for delete to authenticated
  using (role <> 'capitan' and (user_id = (select auth.uid()) or public.manages_team(team_id)));

-- El código de invitación ya no es público: solo lo ven el capitán y el subcapitán.
alter table public.teams add column if not exists redes jsonb not null default '{}';
alter table public.teams drop constraint if exists teams_redes_formato;
alter table public.teams add constraint teams_redes_formato check (jsonb_typeof(redes) = 'object' and char_length(redes::text) <= 2000);
grant update (redes) on public.teams to authenticated;
revoke select on public.teams from anon, authenticated;
grant select (id, name, tag, game, logo_url, description, captain_id, created_at, redes) on public.teams to anon, authenticated;
create or replace function public.team_code(p_team uuid)
returns text language sql stable security definer set search_path = public as $$
  select invite_code from public.teams where id = p_team and public.manages_team(p_team);
$$;
revoke execute on function public.team_code(uuid) from public, anon;
grant execute on function public.team_code(uuid) to authenticated;

-- El escudo es un archivo subido por el capitán, no un enlace a otra web.
update public.teams set logo_url = null where logo_url ~ '^https?:';
alter table public.teams drop constraint if exists teams_logo_subido;
alter table public.teams add constraint teams_logo_subido check (logo_url ~ ('^' || captain_id::text || '/[0-9]{10,16}\.jpg$'));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('escudos', 'escudos', true, 524288, array['image/jpeg'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.can_upload_logo(p_name text)
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null
    and p_name ~ ('^' || auth.uid()::text || '/[0-9]{10,16}\.jpg$')
    and (select count(*) from storage.objects where bucket_id = 'escudos' and name like auth.uid()::text || '/%') < 15;
$$;
revoke execute on function public.can_upload_logo(text) from public, anon;
grant execute on function public.can_upload_logo(text) to authenticated;
drop policy if exists "escudo lista" on storage.objects;
create policy "escudo lista" on storage.objects for select to authenticated
  using (bucket_id = 'escudos' and (split_part(name, '/', 1) = (select auth.uid())::text or (select public.is_admin())));
drop policy if exists "escudo sube" on storage.objects;
create policy "escudo sube" on storage.objects for insert to authenticated
  with check (bucket_id = 'escudos' and public.can_upload_logo(name));
drop policy if exists "escudo borra" on storage.objects;
create policy "escudo borra" on storage.objects for delete to authenticated
  using (bucket_id = 'escudos' and (split_part(name, '/', 1) = (select auth.uid())::text or (select public.is_admin())));

create or replace function public.clear_team_logo(p_team uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_nombre text;
begin
  if not public.is_admin() then raise exception 'Solo la administración puede quitar imágenes'; end if;
  update public.teams set logo_url = null where id = p_team and logo_url is not null returning name into v_nombre;
  if found then perform public._log('Quitó la imagen de un equipo', v_nombre); end if;
end $$;
revoke execute on function public.clear_team_logo(uuid) from public, anon;
grant execute on function public.clear_team_logo(uuid) to authenticated;

-- Añade un seleccionado. Uso interno: quien llama ya comprobó los permisos y bloqueó el equipo.
create or replace function public._invitar(p_team uuid, p_user uuid, p_role text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_nombre text;
  v_game public.juego;
begin
  if p_role is null or p_role not in ('subcapitan', 'titular') then raise exception 'Ese puesto no existe'; end if;
  select display_name into v_nombre from public.profiles where id = p_user;
  if not found then raise exception 'Ese jugador no está registrado en la web'; end if;
  select game into v_game from public.teams where id = p_team;
  if exists (select 1 from public.team_members where team_id = p_team and user_id = p_user)
     or exists (select 1 from public.team_invites where team_id = p_team and user_id = p_user) then
    raise exception '% ya está en la lista de este equipo', v_nombre;
  end if;
  if exists (select 1 from public.team_members where user_id = p_user and game = v_game) then
    raise exception '% ya pertenece a otro equipo de este juego', v_nombre;
  end if;
  if (select count(*) from public.team_members where team_id = p_team) + (select count(*) from public.team_invites where team_id = p_team) >= 8 then
    raise exception 'El equipo ya tiene sus 8 puestos ocupados';
  end if;
  if p_role = 'subcapitan' and (exists (select 1 from public.team_members where team_id = p_team and role = 'subcapitan')
     or exists (select 1 from public.team_invites where team_id = p_team and role = 'subcapitan')) then
    raise exception 'El equipo ya tiene subcapitán';
  end if;
  insert into public.team_invites (team_id, user_id, role) values (p_team, p_user, p_role);
end $$;
revoke execute on function public._invitar(uuid, uuid, text) from public, anon, authenticated;

create or replace function public.create_team(p_name text, p_tag text, p_game public.juego, p_description text, p_logo text, p_redes jsonb, p_sub uuid, p_players uuid[])
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_j uuid;
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesión'; end if;
  if p_logo is null then raise exception 'Sube la imagen del equipo'; end if;
  if coalesce(array_length(p_players, 1), 0) > 6 then raise exception 'Puedes elegir hasta 6 jugadores, además del subcapitán'; end if;
  if exists (select 1 from public.teams where lower(name) = lower(trim(p_name))) then raise exception 'Ya existe un equipo con ese nombre'; end if;
  insert into public.teams (name, tag, game, description, logo_url, redes, captain_id)
  values (trim(p_name), upper(trim(p_tag)), p_game, nullif(trim(p_description), ''), p_logo, coalesce(p_redes, '{}'), auth.uid()) returning id into v_id;
  if p_sub is not null then perform public._invitar(v_id, p_sub, 'subcapitan'); end if;
  foreach v_j in array coalesce(p_players, '{}') loop
    perform public._invitar(v_id, v_j, 'titular');
  end loop;
  return v_id;
end $$;

create or replace function public.invite_player(p_team uuid, p_user uuid, p_role text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform 1 from public.teams where id = p_team for update;
  if not public.manages_team(p_team) then raise exception 'Solo el capitán o el subcapitán pueden agregar jugadores'; end if;
  perform public._invitar(p_team, p_user, p_role);
end $$;

-- La quita quien dirige el equipo, o la rechaza el propio jugador.
create or replace function public.cancel_invite(p_team uuid, p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not (p_user = auth.uid() or public.manages_team(p_team)) then raise exception 'No tienes permiso para hacer eso'; end if;
  delete from public.team_invites where team_id = p_team and user_id = p_user;
end $$;

create or replace function public.accept_invite(p_team uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_rol text;
  v_game public.juego;
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesión'; end if;
  select game into v_game from public.teams where id = p_team for update;
  delete from public.team_invites where team_id = p_team and user_id = auth.uid() returning role into v_rol;
  if v_rol is null then raise exception 'Esta invitación ya no está disponible'; end if;
  if exists (select 1 from public.team_members where user_id = auth.uid() and game = v_game) then
    raise exception 'Ya perteneces a un equipo de este juego. Sal de él antes de confirmar';
  end if;
  if v_rol = 'subcapitan' and exists (select 1 from public.team_members where team_id = p_team and role = 'subcapitan') then v_rol := 'titular'; end if;
  insert into public.team_members (team_id, user_id, role) values (p_team, auth.uid(), v_rol);
end $$;

-- Al entrar a un equipo se retiran las demás invitaciones de ese mismo juego.
create or replace function public._limpiar_invitaciones()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from public.team_invites i using public.teams t where t.id = i.team_id and i.user_id = new.user_id and t.game = new.game;
  return null;
end $$;
drop trigger if exists limpiar_invitaciones on public.team_members;
create trigger limpiar_invitaciones after insert on public.team_members for each row execute function public._limpiar_invitaciones();

create or replace function public.set_team_role(p_team uuid, p_user uuid, p_role text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform 1 from public.teams where id = p_team for update;
  if not public.is_captain(p_team) then raise exception 'Solo el capitán puede cambiar los puestos'; end if;
  if p_role is null or p_role not in ('subcapitan', 'titular', 'suplente') then raise exception 'Ese puesto no existe'; end if;
  if p_role = 'subcapitan' then
    update public.team_members set role = 'titular' where team_id = p_team and role = 'subcapitan' and user_id <> p_user;
    update public.team_invites set role = 'titular' where team_id = p_team and role = 'subcapitan';
  end if;
  update public.team_members set role = p_role where team_id = p_team and user_id = p_user and role <> 'capitan';
  if not found then raise exception 'Ese jugador no está en el equipo'; end if;
end $$;

create or replace function public.join_team(p_code text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_team public.teams;
  v_rol text;
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesión'; end if;
  select * into v_team from public.teams where invite_code = lower(trim(p_code)) for update;
  if not found then raise exception 'Código de invitación no válido'; end if;
  if exists (select 1 from public.team_members where user_id = auth.uid() and game = v_team.game) then
    raise exception 'Ya perteneces a un equipo de este juego';
  end if;
  -- Si ya estaba seleccionado, el código vale como confirmación.
  if exists (select 1 from public.team_invites where team_id = v_team.id and user_id = auth.uid()) then
    perform public.accept_invite(v_team.id);
    return v_team.id;
  end if;
  if (select count(*) from public.team_members where team_id = v_team.id) + (select count(*) from public.team_invites where team_id = v_team.id) >= 8 then
    raise exception 'El equipo ya tiene sus 8 puestos ocupados';
  end if;
  insert into public.team_members (team_id, user_id) values (v_team.id, auth.uid());
  return v_team.id;
end $$;

create or replace function public._plano(t text)
returns text language sql immutable set search_path = public as $$
  select translate(lower(t), 'áàäâãéèëêíìïîóòöôõúùüûñç', 'aaaaaeeeeiiiiooooouuuunc');
$$;

-- Busca por nombre, usuario o nick del juego. El correo solo si se escribe completo, y nunca se devuelve.
create or replace function public.search_players(p_game public.juego, p_q text)
returns table (id uuid, nombre text, usuario text, avatar text, pais text, ocupado boolean)
language plpgsql stable security definer set search_path = public as $$
declare v_q text := public._plano(ltrim(trim(p_q), '@'));
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesión'; end if;
  if char_length(v_q) < 2 then return; end if;
  return query
  select p.id, p.display_name, p.username, p.avatar_url, p.country,
    exists (select 1 from public.team_members m where m.user_id = p.id and m.game = p_game)
  from public.profiles p
  left join public.player_games g on g.user_id = p.id and g.game = p_game
  where p.id <> auth.uid() and (
    position(v_q in public._plano(p.display_name)) > 0
    or position(v_q in public._plano(p.username)) > 0
    or position(v_q in public._plano(g.game_id)) > 0
    or (position('@' in v_q) > 1 and (
      exists (select 1 from auth.users u where u.id = p.id and lower(u.email) = lower(trim(p_q)))
      or exists (select 1 from public.member_private r where r.user_id = p.id and lower(r.correo) = lower(trim(p_q))))))
  order by (v_q in (public._plano(p.display_name), public._plano(p.username), public._plano(g.game_id))) desc nulls last,
    (position(v_q in public._plano(p.display_name)) = 1) desc, p.display_name
  limit 8;
end $$;

do $$
declare f text;
begin
  foreach f in array array['create_team(text,text,public.juego,text,text,jsonb,uuid,uuid[])', 'invite_player(uuid,uuid,text)', 'cancel_invite(uuid,uuid)',
    'accept_invite(uuid)', 'set_team_role(uuid,uuid,text)', 'join_team(text)', 'search_players(public.juego,text)'] loop
    execute 'revoke execute on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;
revoke execute on function public._juego_miembro() from public, anon, authenticated;
revoke execute on function public._limpiar_invitaciones() from public, anon, authenticated;

-- Torneos: cinco modalidades, preinscripción, banner y llaves que gestionan los capitanes.

alter table public.tournaments
  add column if not exists format text not null default 'simple' check (format in ('simple', 'doble', 'liga', 'suizo', 'grupos')),
  add column if not exists swiss_rounds int check (swiss_rounds between 1 and 12),
  add column if not exists groups int check (groups between 2 and 16),
  add column if not exists qualify int check (qualify between 1 and 4),
  add column if not exists captains_manage boolean not null default true,
  add column if not exists require_proof boolean not null default true,
  add column if not exists confirm_minutes int not null default 30 check (confirm_minutes between 0 and 1440),
  add column if not exists banner_path text check (banner_path ~ '^banner/[0-9]{10,16}\.(webp|png|jpg|gif|mp4|webm)$'),
  add column if not exists banner_poster text check (banner_poster ~ '^banner/[0-9]{10,16}-quieta\.(webp|png|jpg)$');

-- confirmed_at vacío = preinscrito: todavía le faltan jugadores o espera un cupo.
alter table public.registrations
  add column if not exists confirmed_at timestamptz,
  add column if not exists seed int,
  add column if not exists group_no int;
update public.registrations set confirmed_at = created_at where confirmed_at is null;

alter table public.matches
  add column if not exists bracket text not null default 'w' check (bracket in ('w', 'l', 'f', 'liga', 'grupo', 'suizo')),
  add column if not exists group_no int,
  add column if not exists a_bye boolean not null default false,
  add column if not exists b_bye boolean not null default false,
  add column if not exists loser_match_id uuid references public.matches (id) on delete set null,
  add column if not exists loser_slot text check (loser_slot in ('a', 'b')),
  add column if not exists reported_side text check (reported_side in ('a', 'b')),
  add column if not exists reported_at timestamptz,
  add column if not exists help_at timestamptz;
alter table public.matches drop constraint if exists matches_tournament_id_round_position_key;
create unique index if not exists matches_lugar on public.matches (tournament_id, bracket, coalesce(group_no, 0), round, position);
create index if not exists matches_ayuda on public.matches (help_at) where help_at is not null;

-- Cada ronda (partida) de una llave, con su captura.
create table if not exists public.match_games (
  match_id uuid not null references public.matches (id) on delete cascade,
  n int not null check (n between 1 and 7),
  winner text not null check (winner in ('a', 'b')),
  image text,
  side text check (side in ('a', 'b')),
  reported_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (match_id, n)
);
create table if not exists public.match_messages (
  id bigint generated always as identity primary key,
  match_id uuid not null references public.matches (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete set null,
  body text not null check (char_length(body) between 1 and 500),
  kind text not null default 'mensaje' check (kind in ('mensaje', 'ayuda')),
  created_at timestamptz not null default now()
);
create index if not exists match_messages_orden on public.match_messages (match_id, id);
alter table public.match_games enable row level security;
alter table public.match_messages enable row level security;
revoke all on public.match_games, public.match_messages from anon, authenticated;
grant select on public.match_games to anon, authenticated;
grant select, delete on public.match_messages to authenticated;

-- ---------------------------------------------------------------------
-- Quién es quién
-- ---------------------------------------------------------------------
-- El subcapitán cubre al capitán: inscribe, coordina, reporta y confirma.
create or replace function public.acts_for(p_reg uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.registrations r where r.id = p_reg and (r.player_id = auth.uid() or public.manages_team(r.team_id)));
$$;
create or replace function public.match_side(p_match uuid)
returns text language sql stable security definer set search_path = public as $$
  select case when public.acts_for(a_id) then 'a' when public.acts_for(b_id) then 'b' end from public.matches where id = p_match;
$$;
-- Leen el chat los dos equipos completos y la administración.
create or replace function public.in_match(p_match uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin() or exists (
    select 1 from public.matches m join public.registrations r on r.id in (m.a_id, m.b_id)
    where m.id = p_match and (r.player_id = auth.uid() or public.in_team(r.team_id)));
$$;
drop policy if exists "lectura publica" on public.match_games;
create policy "lectura publica" on public.match_games for select using (true);
drop policy if exists "chat de la llave" on public.match_messages;
create policy "chat de la llave" on public.match_messages for select to authenticated using (public.in_match(match_id));
drop policy if exists "admin borra mensajes" on public.match_messages;
create policy "admin borra mensajes" on public.match_messages for delete to authenticated using ((select public.is_admin()));

-- ---------------------------------------------------------------------
-- Inscripción
-- ---------------------------------------------------------------------
create or replace function public._listo(p_reg uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select r.player_id is not null or t.game::text = 'champions'
    or (select count(*) from public.team_members m where m.team_id = r.team_id) >= 5
  from public.registrations r join public.tournaments t on t.id = r.tournament_id where r.id = p_reg;
$$;

-- Formaliza a quien ya cumple, por orden de llegada y mientras haya cupo. Quien deja de cumplir vuelve a preinscrito.
create or replace function public._formalizar(p_tournament uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_t public.tournaments;
begin
  select * into v_t from public.tournaments where id = p_tournament for update;
  if not found or v_t.status not in ('borrador', 'inscripciones') then return; end if;
  update public.registrations set confirmed_at = null where tournament_id = p_tournament and confirmed_at is not null and not public._listo(id);
  update public.registrations set confirmed_at = now() where id in (
    select id from public.registrations where tournament_id = p_tournament and confirmed_at is null and public._listo(id) order by created_at, id
    limit greatest(0, v_t.max_participants - (select count(*) from public.registrations where tournament_id = p_tournament and confirmed_at is not null)));
end $$;

create or replace function public._revisar_inscripciones()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if tg_table_name = 'team_members' then
    for v_id in select tournament_id from public.registrations r join public.tournaments t on t.id = r.tournament_id
      where r.team_id = (case when tg_op = 'DELETE' then old.team_id else new.team_id end) and t.status in ('borrador', 'inscripciones') loop
      perform public._formalizar(v_id);
    end loop;
  elsif tg_table_name = 'registrations' then
    perform public._formalizar(old.tournament_id);
  else
    perform public._formalizar(new.id);
  end if;
  return null;
end $$;
drop trigger if exists formaliza_por_plantilla on public.team_members;
create trigger formaliza_por_plantilla after insert or delete on public.team_members for each row execute function public._revisar_inscripciones();
drop trigger if exists formaliza_por_retiro on public.registrations;
create trigger formaliza_por_retiro after delete on public.registrations for each row execute function public._revisar_inscripciones();
drop trigger if exists formaliza_por_cupos on public.tournaments;
create trigger formaliza_por_cupos after update of max_participants on public.tournaments for each row execute function public._revisar_inscripciones();

-- Con el torneo en marcha nadie se borra: dejaría llaves sin rival.
create or replace function public._proteger_inscripcion()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.confirmed_at is not null and exists (select 1 from public.tournaments where id = old.tournament_id and status = 'en_curso') then
    raise exception 'Está compitiendo en un torneo en curso. Espera a que termine o habla con la administración';
  end if;
  return old;
end $$;
drop trigger if exists protege_inscripcion on public.registrations;
create trigger protege_inscripcion before delete on public.registrations for each row execute function public._proteger_inscripcion();

create or replace function public.register_tournament(p_tournament uuid, p_team uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_t public.tournaments;
  v_id uuid;
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesión'; end if;
  select * into v_t from public.tournaments where id = p_tournament for update;
  if not found then raise exception 'Torneo no encontrado'; end if;
  if v_t.status <> 'inscripciones' then raise exception 'Las inscripciones están cerradas'; end if;
  if v_t.mode = 'equipos' then
    if p_team is null then raise exception 'Este torneo es por equipos: elige tu equipo'; end if;
    if not public.manages_team(p_team) then raise exception 'Solo el capitán o el subcapitán pueden inscribir al equipo'; end if;
    if (select game from public.teams where id = p_team) <> v_t.game then raise exception 'El equipo no es de este juego'; end if;
    insert into public.registrations (tournament_id, team_id, registered_by) values (p_tournament, p_team, auth.uid()) returning id into v_id;
  else
    insert into public.registrations (tournament_id, player_id, registered_by) values (p_tournament, auth.uid(), auth.uid()) returning id into v_id;
  end if;
  perform public._formalizar(p_tournament);
  return v_id;
exception when unique_violation then
  raise exception 'Ya estás inscrito en este torneo';
end $$;

-- ---------------------------------------------------------------------
-- Tabla de posiciones (liga, grupos y suizo)
-- ---------------------------------------------------------------------
create or replace function public.standings(p_tournament uuid)
returns table (reg_id uuid, group_no int, jugadas int, ganadas int, perdidas int, favor int, contra int, desempate int, pos int)
language sql stable set search_path = public as $$
  with regs as (
    select id, registrations.group_no, seed from public.registrations where tournament_id = p_tournament and confirmed_at is not null
  ), m as (
    select * from public.matches where tournament_id = p_tournament and bracket in ('liga', 'grupo', 'suizo') and status = 'confirmado' and winner_id is not null
  ), lados as (
    select a_id as reg, b_id as rival, winner_id = a_id as gano, coalesce(score_a, 0) as f, coalesce(score_b, 0) as c, bracket from m
    union all
    select b_id, a_id, winner_id = b_id, coalesce(score_b, 0), coalesce(score_a, 0), bracket from m where b_id is not null
  ), base as (
    select r.id, r.group_no, r.seed, count(l.reg)::int as j, count(*) filter (where l.gano)::int as g, count(*) filter (where not l.gano)::int as p,
      coalesce(sum(l.f), 0)::int as f, coalesce(sum(l.c), 0)::int as c
    from regs r left join lados l on l.reg = r.id group by r.id, r.group_no, r.seed
  ), des as (
    -- Suizo: victorias de sus rivales. Liga y grupos: lo que ganó contra quienes empataron con él.
    select b.id, coalesce(sum(case when l.bracket = 'suizo' then o.g when l.gano and o.g = b.g then 1 else 0 end), 0)::int as d
    from base b left join lados l on l.reg = b.id left join base o on o.id = l.rival group by b.id
  )
  select b.id, b.group_no, b.j, b.g, b.p, b.f, b.c, d.d,
    (row_number() over (partition by b.group_no order by b.g desc, d.d desc, b.f - b.c desc, b.f desc, b.seed, b.id))::int
  from base b join des d on d.id = b.id;
$$;

-- ---------------------------------------------------------------------
-- Avance de las llaves
-- ---------------------------------------------------------------------
create or replace function public._terminar(p_tournament uuid, p_reg uuid)
returns void language sql security definer set search_path = public as $$
  update public.tournaments set status = 'finalizado', champion_id = p_reg where id = p_tournament;
$$;

create or replace function public._advance(p_match uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_m public.matches;
  v_t public.tournaments;
  v_pierde uuid;
begin
  select * into v_m from public.matches where id = p_match;
  select * into v_t from public.tournaments where id = v_m.tournament_id;
  v_pierde := case when v_m.winner_id = v_m.a_id then v_m.b_id else v_m.a_id end;
  if v_m.next_match_id is not null then perform public._poner(v_m.next_match_id, v_m.next_slot, v_m.winner_id); end if;
  if v_m.loser_match_id is not null then perform public._poner(v_m.loser_match_id, v_m.loser_slot, v_pierde); end if;
  if v_m.next_match_id is not null then return; end if;

  if v_m.bracket = 'w' then
    perform public._terminar(v_t.id, v_m.winner_id);
  elsif v_m.bracket = 'f' then
    -- El que llega invicto debe perder dos veces: si pierde la primera final, hay una segunda.
    if v_m.round = 1 and v_m.winner_id = v_m.b_id then
      insert into public.matches (tournament_id, bracket, round, position, a_id, b_id) values (v_t.id, 'f', 2, 1, v_m.a_id, v_m.b_id);
    else
      perform public._terminar(v_t.id, v_m.winner_id);
    end if;
  elsif v_t.format in ('liga', 'suizo') and not exists (select 1 from public.matches where tournament_id = v_t.id and status <> 'confirmado')
    and (v_t.format = 'liga' or v_m.round >= v_t.swiss_rounds) then
    perform public._terminar(v_t.id, (select reg_id from public.standings(v_t.id) where pos = 1));
  end if;
end $$;

-- Coloca a alguien en una llave; sin nadie (null) es un pase directo.
create or replace function public._poner(p_match uuid, p_slot text, p_reg uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_m public.matches;
begin
  if p_slot = 'a' then
    update public.matches set a_id = p_reg, a_bye = p_reg is null, updated_at = now() where id = p_match returning * into v_m;
  else
    update public.matches set b_id = p_reg, b_bye = p_reg is null, updated_at = now() where id = p_match returning * into v_m;
  end if;
  if v_m.status <> 'confirmado' and (v_m.a_bye or v_m.b_bye) and (v_m.a_bye or v_m.a_id is not null) and (v_m.b_bye or v_m.b_id is not null) then
    update public.matches set status = 'confirmado', winner_id = coalesce(a_id, b_id) where id = p_match;
    perform public._advance(p_match);
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Sorteo
-- ---------------------------------------------------------------------
-- Orden clásico de cabezas de serie: el 1 y el 2 solo se cruzan en la final.
create or replace function public._cabezas(p_size int)
returns int[] language plpgsql immutable set search_path = public as $$
declare v int[] := array[1]; n int[]; x int;
begin
  while array_length(v, 1) < p_size loop
    n := '{}';
    foreach x in array v loop n := n || x || (array_length(v, 1) * 2 + 1 - x); end loop;
    v := n;
  end loop;
  return v;
end $$;

-- Llaves de eliminación simple o doble, con los inscritos en orden de cabeza de serie.
create or replace function public._llave(p_t uuid, p_regs uuid[], p_doble boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_size int := 2; v_k int := 1; v_r int; v_p int; v_c int; v_lr int; v_lp int; v_ord int[]; v_id uuid;
begin
  while v_size < array_length(p_regs, 1) loop v_size := v_size * 2; v_k := v_k + 1; end loop;
  for v_r in 1..v_k loop
    insert into public.matches (tournament_id, bracket, round, position) select p_t, 'w', v_r, g from generate_series(1, v_size / (2 ^ v_r)::int) g;
  end loop;
  update public.matches m set next_match_id = n.id, next_slot = case when m.position % 2 = 1 then 'a' else 'b' end
  from public.matches n where m.tournament_id = p_t and n.tournament_id = p_t and m.bracket = 'w' and n.bracket = 'w' and n.round = m.round + 1 and n.position = (m.position + 1) / 2;

  if p_doble then
    insert into public.matches (tournament_id, bracket, round, position) values (p_t, 'f', 1, 1) returning id into v_id;
    update public.matches set next_match_id = v_id, next_slot = 'a' where tournament_id = p_t and bracket = 'w' and round = v_k;
    if v_k = 1 then
      update public.matches set loser_match_id = v_id, loser_slot = 'b' where tournament_id = p_t and bracket = 'w';
    else
      for v_r in 1..(2 * (v_k - 1)) loop
        insert into public.matches (tournament_id, bracket, round, position) select p_t, 'l', v_r, g from generate_series(1, v_size / (2 ^ ((v_r + 1) / 2 + 1))::int) g;
      end loop;
      -- En las rondas pares entra (lado a) quien acaba de perder arriba.
      update public.matches m set next_match_id = n.id, next_slot = case when m.round % 2 = 1 or m.position % 2 = 0 then 'b' else 'a' end
      from public.matches n where m.tournament_id = p_t and n.tournament_id = p_t and m.bracket = 'l' and n.bracket = 'l' and n.round = m.round + 1
        and n.position = case when m.round % 2 = 1 then m.position else (m.position + 1) / 2 end;
      update public.matches set next_match_id = v_id, next_slot = 'b' where tournament_id = p_t and bracket = 'l' and round = 2 * (v_k - 1);
      for v_r in 1..v_k loop
        v_c := v_size / (2 ^ v_r)::int;
        for v_p in 1..v_c loop
          if v_r = 1 then v_lr := 1; v_lp := (v_p + 1) / 2;
          else
            v_lr := 2 * (v_r - 1);
            -- Se cruzan los lados para retrasar las revanchas.
            v_lp := case when v_r % 2 = 0 then v_c + 1 - v_p else ((v_p - 1 + v_c / 2) % v_c) + 1 end;
          end if;
          update public.matches set loser_match_id = (select id from public.matches where tournament_id = p_t and bracket = 'l' and round = v_lr and position = v_lp),
            loser_slot = case when v_r = 1 and v_p % 2 = 0 then 'b' else 'a' end
          where tournament_id = p_t and bracket = 'w' and round = v_r and position = v_p;
        end loop;
      end loop;
    end if;
  end if;

  v_ord := public._cabezas(v_size);
  for v_p in 1..(v_size / 2) loop
    select id into v_id from public.matches where tournament_id = p_t and bracket = 'w' and round = 1 and position = v_p;
    perform public._poner(v_id, 'a', p_regs[v_ord[2 * v_p - 1]]);
    perform public._poner(v_id, 'b', p_regs[v_ord[2 * v_p]]);
  end loop;
end $$;

-- Todos contra todos, por jornadas.
create or replace function public._todos(p_t uuid, p_regs uuid[], p_bracket text, p_group int)
returns void language plpgsql security definer set search_path = public as $$
declare v uuid[] := p_regs; n int; r int; i int; k int;
begin
  if array_length(v, 1) % 2 = 1 then v := v || null::uuid; end if;
  n := array_length(v, 1);
  for r in 1..(n - 1) loop
    k := 0;
    for i in 1..(n / 2) loop
      if v[i] is not null and v[n + 1 - i] is not null then
        k := k + 1;
        insert into public.matches (tournament_id, bracket, group_no, round, position, a_id, b_id)
        values (p_t, p_bracket, p_group, r, k, case when r % 2 = 1 then v[i] else v[n + 1 - i] end, case when r % 2 = 1 then v[n + 1 - i] else v[i] end);
      end if;
    end loop;
    if n > 2 then v := array[v[1], v[n]] || v[2:n - 1]; end if;
  end loop;
end $$;

-- Parejas del suizo sin repetir rival; null si no se puede.
create or replace function public._parejas(p_t uuid, p_regs uuid[])
returns uuid[] language plpgsql stable security definer set search_path = public as $$
declare i int; v uuid[];
begin
  if coalesce(array_length(p_regs, 1), 0) = 0 then return '{}'; end if;
  for i in 2..array_length(p_regs, 1) loop
    if not exists (select 1 from public.matches where tournament_id = p_t and ((a_id = p_regs[1] and b_id = p_regs[i]) or (a_id = p_regs[i] and b_id = p_regs[1]))) then
      v := public._parejas(p_t, p_regs[2:i - 1] || p_regs[i + 1:array_length(p_regs, 1)]);
      if v is not null then return array[p_regs[1], p_regs[i]] || v; end if;
    end if;
  end loop;
  return null;
end $$;

create or replace function public._ronda_suiza(p_t uuid)
returns int language plpgsql security definer set search_path = public as $$
declare v_regs uuid[]; v_r int; v_libre uuid; v_p uuid[]; i int; v_id uuid;
begin
  select coalesce(max(round), 0) + 1 into v_r from public.matches where tournament_id = p_t;
  select array_agg(reg_id order by pos) into v_regs from public.standings(p_t);
  if array_length(v_regs, 1) % 2 = 1 then
    select s.reg_id into v_libre from public.standings(p_t) s
    where not exists (select 1 from public.matches where tournament_id = p_t and a_id = s.reg_id and b_bye) order by s.pos desc limit 1;
    v_regs := array_remove(v_regs, v_libre);
  end if;
  v_p := public._parejas(p_t, v_regs);
  if v_p is null then v_p := v_regs; end if;
  for i in 1..(array_length(v_p, 1) / 2) loop
    insert into public.matches (tournament_id, bracket, round, position, a_id, b_id) values (p_t, 'suizo', v_r, i, v_p[2 * i - 1], v_p[2 * i]);
  end loop;
  if v_libre is not null then
    insert into public.matches (tournament_id, bracket, round, position, a_id) values (p_t, 'suizo', v_r, array_length(v_p, 1) / 2 + 1, v_libre) returning id into v_id;
    perform public._poner(v_id, 'b', null);
  end if;
  return v_r;
end $$;

create or replace function public.generate_bracket(p_tournament uuid)
returns int language plpgsql security definer set search_path = public as $$
declare v_t public.tournaments; v_regs uuid[]; n int; g int; v_rondas int;
begin
  if not public.is_admin() then raise exception 'Solo un administrador puede hacer el sorteo'; end if;
  perform public._formalizar(p_tournament);
  select * into v_t from public.tournaments where id = p_tournament for update;
  if not found then raise exception 'Torneo no encontrado'; end if;
  if v_t.status not in ('borrador', 'inscripciones') or exists (select 1 from public.matches where tournament_id = p_tournament) then
    raise exception 'El sorteo ya se hizo';
  end if;
  update public.registrations r set seed = x.s, group_no = null
  from (select id, row_number() over (order by random()) as s from public.registrations where tournament_id = p_tournament and confirmed_at is not null) x where r.id = x.id;
  select array_agg(id order by seed) into v_regs from public.registrations where tournament_id = p_tournament and confirmed_at is not null;
  n := coalesce(array_length(v_regs, 1), 0);
  if n < 2 then raise exception 'Se necesitan al menos 2 inscripciones formalizadas'; end if;

  if v_t.format = 'simple' then
    perform public._llave(p_tournament, v_regs, false);
  elsif v_t.format = 'doble' then
    if n < 3 then raise exception 'La doble eliminación necesita al menos 3 inscripciones formalizadas'; end if;
    perform public._llave(p_tournament, v_regs, true);
  elsif v_t.format = 'liga' then
    if n > 24 then raise exception 'Todos contra todos admite hasta 24 participantes y hay %. Usa grupos o suizo', n; end if;
    perform public._todos(p_tournament, v_regs, 'liga', null);
  elsif v_t.format = 'suizo' then
    if n < 4 then raise exception 'El sistema suizo necesita al menos 4 inscripciones formalizadas'; end if;
    v_rondas := coalesce(v_t.swiss_rounds, ceil(log(2, n))::int);
    if v_rondas > (n + 1) / 2 then raise exception 'Con % participantes el suizo puede tener hasta % rondas. Cámbialo en Editar torneo', n, (n + 1) / 2; end if;
    update public.tournaments set swiss_rounds = v_rondas where id = p_tournament;
    perform public._ronda_suiza(p_tournament);
  else
    g := coalesce(v_t.groups, 2);
    if n < g * greatest(2, coalesce(v_t.qualify, 2)) then
      raise exception 'Con % grupos y % clasificados por grupo se necesitan al menos % inscripciones formalizadas', g, coalesce(v_t.qualify, 2), g * greatest(2, coalesce(v_t.qualify, 2));
    end if;
    if ceil(n::numeric / g) > 16 then raise exception 'Los grupos quedarían de más de 16. Agrega más grupos en Editar torneo'; end if;
    update public.tournaments set groups = g, qualify = coalesce(qualify, 2) where id = p_tournament;
    update public.registrations set group_no = (seed - 1) % g + 1 where tournament_id = p_tournament and confirmed_at is not null;
    for i in 1..g loop
      perform public._todos(p_tournament, (select array_agg(id order by seed) from public.registrations where tournament_id = p_tournament and group_no = i), 'grupo', i);
    end loop;
  end if;
  update public.tournaments set status = 'en_curso' where id = p_tournament;
  return n;
end $$;

-- Siguiente ronda del suizo, o las llaves finales después de los grupos.
create or replace function public.next_stage(p_tournament uuid)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_t public.tournaments; v_regs uuid[]; v_ord int[]; v_size int := 2; g int; q int; k int; j int; i int; v_mejor int := 999; v_choques int;
  v_g int[]; v_plan int[]; x int; y int;
begin
  if not public.is_admin() then raise exception 'Solo un administrador puede hacer esto'; end if;
  select * into v_t from public.tournaments where id = p_tournament for update;
  if not found or v_t.status <> 'en_curso' then raise exception 'El torneo no está en curso'; end if;
  if exists (select 1 from public.matches where tournament_id = p_tournament and status <> 'confirmado') then raise exception 'Todavía hay llaves sin resultado confirmado'; end if;
  if v_t.format = 'suizo' then
    i := public._ronda_suiza(p_tournament);
    perform public._log('Sorteó una ronda', v_t.name || ': ronda ' || i);
    return 'Ronda ' || i || ' sorteada.';
  elsif v_t.format = 'grupos' and not exists (select 1 from public.matches where tournament_id = p_tournament and bracket = 'w') then
    g := v_t.groups; q := v_t.qualify;
    while v_size < g * q loop v_size := v_size * 2; end loop;
    v_ord := public._cabezas(v_size);
    -- Primero van los primeros de cada grupo; se busca que nadie repita rival de grupo en la primera llave.
    for k in 0..(g - 1) loop
      v_g := '{}';
      for j in 1..q loop for i in 1..g loop v_g := v_g || ((i - 1 + (j - 1) * k) % g + 1); end loop; end loop;
      v_choques := 0;
      for i in 1..(v_size / 2) loop
        x := v_ord[2 * i - 1]; y := v_ord[2 * i];
        if x <= g * q and y <= g * q and v_g[x] = v_g[y] then v_choques := v_choques + 1; end if;
      end loop;
      if v_choques < v_mejor then v_mejor := v_choques; v_plan := v_g; end if;
      exit when v_mejor = 0;
    end loop;
    select array_agg(s.reg_id order by u.o) into v_regs
    from unnest(v_plan) with ordinality u(grupo, o) join public.standings(p_tournament) s on s.group_no = u.grupo and s.pos = (u.o - 1) / g + 1;
    perform public._llave(p_tournament, v_regs, false);
    perform public._log('Armó las llaves finales', v_t.name);
    return 'Llaves finales listas.';
  end if;
  raise exception 'Este torneo no tiene otra fase';
end $$;

create or replace function public.reset_draw(p_tournament uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_t public.tournaments;
begin
  if not public.is_admin() then raise exception 'Solo un administrador puede hacer esto'; end if;
  select * into v_t from public.tournaments where id = p_tournament for update;
  if not found or v_t.status <> 'en_curso' then raise exception 'El torneo no está en curso'; end if;
  if exists (select 1 from public.matches m where m.tournament_id = p_tournament and ((m.status <> 'pendiente' and m.a_id is not null and m.b_id is not null)
    or exists (select 1 from public.match_games where match_id = m.id))) then
    raise exception 'Ya hay resultados: no se puede repetir el sorteo';
  end if;
  delete from public.matches where tournament_id = p_tournament;
  update public.registrations set seed = null, group_no = null where tournament_id = p_tournament;
  update public.tournaments set status = 'inscripciones' where id = p_tournament;
  perform public._formalizar(p_tournament);
end $$;

-- ---------------------------------------------------------------------
-- Resultados por ronda
-- ---------------------------------------------------------------------
create or replace function public._confirmar(p_match uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.matches set status = 'confirmado', winner_id = case when score_a > score_b then a_id else b_id end, help_at = null, updated_at = now() where id = p_match;
  perform public._advance(p_match);
end $$;

create or replace function public._marcador(p_match uuid)
returns void language sql security definer set search_path = public as $$
  update public.matches set updated_at = now(),
    score_a = (select case when count(*) > 0 then count(*) filter (where winner = 'a') end from public.match_games where match_id = p_match),
    score_b = (select case when count(*) > 0 then count(*) filter (where winner = 'b') end from public.match_games where match_id = p_match)
  where id = p_match;
$$;

create or replace function public.report_game(p_match uuid, p_winner text, p_image text default null)
returns text language plpgsql security definer set search_path = public as $$
declare v_m public.matches; v_t public.tournaments; v_lado text; v_admin boolean := public.is_admin(); v_need int; n int;
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesión'; end if;
  select * into v_m from public.matches where id = p_match for update;
  if not found then raise exception 'Llave no encontrada'; end if;
  select * into v_t from public.tournaments where id = v_m.tournament_id;
  if v_m.a_id is null or v_m.b_id is null then raise exception 'Esta llave todavía no tiene a los dos rivales'; end if;
  if v_m.status <> 'pendiente' then raise exception 'El resultado ya está completo'; end if;
  if p_winner is null or p_winner not in ('a', 'b') then raise exception 'Elige quién ganó la ronda'; end if;
  v_lado := public.match_side(p_match);
  if not v_admin then
    if v_lado is null then raise exception 'Solo el capitán, el subcapitán o la administración pueden poner resultados'; end if;
    if not v_t.captains_manage then raise exception 'En este torneo los resultados los pone la administración'; end if;
    if v_t.require_proof and p_image is null then raise exception 'Sube la captura de la ronda'; end if;
  end if;
  if p_image is not null and p_image !~ ('^' || p_match::text || '/' || auth.uid()::text || '-[0-9]{10,16}\.jpg$') then raise exception 'La captura no es válida'; end if;
  select count(*) + 1 into n from public.match_games where match_id = p_match;
  insert into public.match_games (match_id, n, winner, image, side, reported_by) values (p_match, n, p_winner, p_image, v_lado, auth.uid());
  perform public._marcador(p_match);
  v_need := v_t.best_of / 2 + 1;
  if (select count(*) from public.match_games where match_id = p_match and winner = p_winner) < v_need then return 'ronda'; end if;
  if v_lado is null then
    update public.matches set reported_by = auth.uid(), reported_side = null, reported_at = now() where id = p_match;
    perform public._confirmar(p_match);
    return 'confirmado';
  end if;
  update public.matches set status = 'reportado', reported_by = auth.uid(), reported_side = v_lado, reported_at = now() where id = p_match;
  return 'reportado';
end $$;

-- Quita la última ronda. Devuelve la ruta de su captura para borrarla.
create or replace function public.undo_game(p_match uuid)
returns text language plpgsql security definer set search_path = public as $$
declare v_m public.matches; v_g public.match_games; v_lado text;
begin
  select * into v_m from public.matches where id = p_match for update;
  if not found or v_m.status = 'confirmado' then raise exception 'Esta llave ya no se puede cambiar'; end if;
  select * into v_g from public.match_games where match_id = p_match order by n desc limit 1;
  if not found then raise exception 'No hay rondas que quitar'; end if;
  v_lado := public.match_side(p_match);
  if not public.is_admin() and (v_lado is null or not (v_g.side = v_lado or v_m.status = 'disputa')) then
    raise exception 'Solo quien puso esa ronda puede quitarla. Si está mal, llama a la administración';
  end if;
  delete from public.match_games where match_id = p_match and match_games.n = v_g.n;
  update public.matches set status = 'pendiente', reported_by = null, reported_side = null, reported_at = null where id = p_match;
  perform public._marcador(p_match);
  return v_g.image;
end $$;

drop function if exists public.report_result(uuid, int, int, text);
-- Marcador directo, solo para la administración (ausencias, correcciones, disputas).
create or replace function public.report_result(p_match uuid, p_score_a int, p_score_b int)
returns void language plpgsql security definer set search_path = public as $$
declare v_m public.matches; v_need int;
begin
  if not public.is_admin() then raise exception 'Solo la administración puede fijar un marcador'; end if;
  select * into v_m from public.matches where id = p_match for update;
  if not found then raise exception 'Llave no encontrada'; end if;
  if v_m.a_id is null or v_m.b_id is null then raise exception 'Esta llave todavía no tiene a los dos rivales'; end if;
  if v_m.status = 'confirmado' then raise exception 'El resultado ya está confirmado. Reábrela para corregirla'; end if;
  select best_of / 2 + 1 into v_need from public.tournaments where id = v_m.tournament_id;
  if p_score_a is null or p_score_b is null or least(p_score_a, p_score_b) < 0 or p_score_a = p_score_b or greatest(p_score_a, p_score_b) <> v_need then
    raise exception 'Marcador no válido: el ganador debe llegar a %', v_need;
  end if;
  if (v_m.score_a, v_m.score_b) is distinct from (p_score_a, p_score_b) then delete from public.match_games where match_id = p_match; end if;
  update public.matches set score_a = p_score_a, score_b = p_score_b, reported_by = auth.uid(), reported_side = null, reported_at = now() where id = p_match;
  perform public._confirmar(p_match);
end $$;

create or replace function public.respond_result(p_match uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = public as $$
declare v_m public.matches; v_lado text;
begin
  select * into v_m from public.matches where id = p_match for update;
  if not found then raise exception 'Llave no encontrada'; end if;
  if v_m.status <> 'reportado' then raise exception 'No hay un resultado pendiente de confirmar'; end if;
  v_lado := public.match_side(p_match);
  if v_lado is null or v_lado = v_m.reported_side then raise exception 'Solo el rival puede confirmar o disputar el resultado'; end if;
  if p_accept then perform public._confirmar(p_match);
  else update public.matches set status = 'disputa', help_at = coalesce(help_at, now()), updated_at = now() where id = p_match; end if;
end $$;

-- Si el rival no responde a tiempo, el resultado queda confirmado. Lo llama la web al abrir el torneo.
create or replace function public.confirm_due()
returns int language plpgsql security definer set search_path = public as $$
declare v_id uuid; n int := 0;
begin
  for v_id in select m.id from public.matches m join public.tournaments t on t.id = m.tournament_id
    where m.status = 'reportado' and m.help_at is null and t.status = 'en_curso' and t.confirm_minutes > 0
      and m.reported_at < now() - make_interval(mins => t.confirm_minutes) order by m.reported_at for update of m skip locked loop
    perform public._confirmar(v_id);
    n := n + 1;
  end loop;
  return n;
end $$;

-- Saca a alguien de una llave que todavía no se juega.
create or replace function public._sacar(p_match uuid, p_slot text)
returns void language plpgsql security definer set search_path = public as $$
declare v_m public.matches;
begin
  if p_match is null then return; end if;
  select * into v_m from public.matches where id = p_match for update;
  if v_m.status = 'confirmado' and (v_m.a_bye or v_m.b_bye) then
    update public.matches set status = 'pendiente', winner_id = null where id = p_match;
    perform public._sacar(v_m.next_match_id, v_m.next_slot);
  elsif v_m.status <> 'pendiente' or exists (select 1 from public.match_games where match_id = p_match) then
    raise exception 'La llave siguiente ya empezó: no se puede reabrir esta';
  end if;
  if p_slot = 'a' then update public.matches set a_id = null, a_bye = false where id = p_match;
  else update public.matches set b_id = null, b_bye = false where id = p_match; end if;
end $$;

create or replace function public.reopen_match(p_match uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_m public.matches; v_t public.tournaments;
begin
  if not public.is_admin() then raise exception 'Solo la administración puede reabrir una llave'; end if;
  select * into v_m from public.matches where id = p_match for update;
  if not found or v_m.status <> 'confirmado' or v_m.a_id is null or v_m.b_id is null then raise exception 'Esta llave no se puede reabrir'; end if;
  select * into v_t from public.tournaments where id = v_m.tournament_id for update;
  if v_m.bracket = 'suizo' and exists (select 1 from public.matches where tournament_id = v_t.id and round > v_m.round) then raise exception 'Ya se sorteó la ronda siguiente'; end if;
  if v_m.bracket = 'grupo' and exists (select 1 from public.matches where tournament_id = v_t.id and bracket = 'w') then raise exception 'Ya se armaron las llaves finales'; end if;
  if v_m.bracket = 'f' and v_m.round = 1 then
    if exists (select 1 from public.matches m where m.tournament_id = v_t.id and m.bracket = 'f' and m.round = 2 and (m.status <> 'pendiente' or exists (select 1 from public.match_games where match_id = m.id))) then
      raise exception 'La segunda final ya empezó';
    end if;
    delete from public.matches where tournament_id = v_t.id and bracket = 'f' and round = 2;
  end if;
  perform public._sacar(v_m.next_match_id, v_m.next_slot);
  perform public._sacar(v_m.loser_match_id, v_m.loser_slot);
  update public.tournaments set status = 'en_curso', champion_id = null where id = v_t.id and status = 'finalizado';
  update public.matches set status = 'disputa', winner_id = null, updated_at = now() where id = p_match;
  perform public._log('Reabrió una llave', v_t.name || ': ' || public._nombre_inscripcion(v_m.a_id) || ' vs ' || public._nombre_inscripcion(v_m.b_id));
end $$;

-- ---------------------------------------------------------------------
-- Chat y llamado a la administración
-- ---------------------------------------------------------------------
create or replace function public.send_message(p_match uuid, p_body text, p_help boolean default false)
returns void language plpgsql security definer set search_path = public as $$
declare v_b text := trim(coalesce(p_body, '')); v_lado text := public.match_side(p_match);
begin
  if auth.uid() is null or (v_lado is null and not public.is_admin()) then raise exception 'En este chat escriben los capitanes, los subcapitanes y la administración'; end if;
  if p_help then v_b := coalesce(nullif(v_b, ''), 'Necesitamos ayuda en esta llave.'); end if;
  if v_b = '' then raise exception 'Escribe un mensaje'; end if;
  if char_length(v_b) > 500 then raise exception 'El mensaje es muy largo'; end if;
  if (select count(*) from public.match_messages where user_id = auth.uid() and created_at > now() - interval '1 minute') >= 15 then raise exception 'Vas muy rápido. Espera un momento'; end if;
  insert into public.match_messages (match_id, user_id, body, kind) values (p_match, auth.uid(), v_b, case when p_help then 'ayuda' else 'mensaje' end);
  if p_help then update public.matches set help_at = now() where id = p_match; end if;
end $$;
create or replace function public.resolve_help(p_match uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Solo la administración puede cerrar un llamado'; end if;
  update public.matches set help_at = null where id = p_match;
end $$;

-- Mis llaves por jugar. `turno`: el rival reportó y espera mi confirmación.
create or replace function public.my_matches()
returns table (match_id uuid, torneo text, game public.juego, rival text, estado text, turno boolean, scheduled_at timestamptz)
language sql stable security definer set search_path = public as $$
  select m.id, t.name, t.game, public._nombre_inscripcion(case when l.lado = 'a' then m.b_id else m.a_id end), m.status, m.status = 'reportado' and m.reported_side is distinct from l.lado, m.scheduled_at
  from (select r.id, r.tournament_id from public.registrations r where r.player_id = auth.uid()
        union select r.id, r.tournament_id from public.registrations r join public.team_members tm on tm.team_id = r.team_id where tm.user_id = auth.uid() and tm.role in ('capitan', 'subcapitan')) mias
  join public.tournaments t on t.id = mias.tournament_id and t.status = 'en_curso'
  join public.matches m on m.tournament_id = t.id and mias.id in (m.a_id, m.b_id) and m.status <> 'confirmado' and m.a_id is not null and m.b_id is not null
  cross join lateral (select case when m.a_id = mias.id then 'a' else 'b' end as lado) l
  order by 6 desc, m.scheduled_at nulls last, m.round;
$$;

-- ---------------------------------------------------------------------
-- Archivos: banner del torneo y capturas de las rondas
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('torneos', 'torneos', true, 4194304, array['image/webp', 'image/png', 'image/jpeg', 'image/gif', 'video/mp4', 'video/webm']),
  ('capturas', 'capturas', true, 1048576, array['image/jpeg'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "banner admin" on storage.objects;
create policy "banner admin" on storage.objects for all to authenticated
  using (bucket_id = 'torneos' and (select public.is_admin())) with check (bucket_id = 'torneos' and (select public.is_admin()));

create or replace function public.can_upload_proof(p_name text)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare v_m uuid;
begin
  if auth.uid() is null or p_name !~ ('^[0-9a-f-]{36}/' || auth.uid()::text || '-[0-9]{10,16}\.jpg$') then return false; end if;
  v_m := split_part(p_name, '/', 1)::uuid;
  return exists (select 1 from public.matches where id = v_m and status <> 'confirmado') and (public.is_admin() or public.match_side(v_m) is not null)
    and (select count(*) from storage.objects where bucket_id = 'capturas' and name like v_m::text || '/%') < 30;
end $$;
drop policy if exists "captura sube" on storage.objects;
create policy "captura sube" on storage.objects for insert to authenticated with check (bucket_id = 'capturas' and public.can_upload_proof(name));
drop policy if exists "captura lista" on storage.objects;
create policy "captura lista" on storage.objects for select to authenticated
  using (bucket_id = 'capturas' and ((select public.is_admin()) or split_part(name, '/', 2) like (select auth.uid())::text || '-%'));
-- Quien la subió puede borrarla solo si ya no es prueba de ninguna ronda.
drop policy if exists "captura borra" on storage.objects;
create policy "captura borra" on storage.objects for delete to authenticated
  using (bucket_id = 'capturas' and ((select public.is_admin()) or (split_part(name, '/', 2) like (select auth.uid())::text || '-%'
    and not exists (select 1 from public.match_games g where g.image = name))));

-- ---------------------------------------------------------------------
-- Scrims: el subcapitán también las gestiona
-- ---------------------------------------------------------------------
drop policy if exists "publicar scrim" on public.scrims;
create policy "publicar scrim" on public.scrims for insert with check (
  host_user_id = auth.uid() and status = 'abierta' and rival_user_id is null and rival_team_id is null
  and (host_team_id is null or public.manages_team(host_team_id)));
create or replace function public.accept_scrim(p_scrim uuid, p_team uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_s public.scrims;
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesión'; end if;
  select * into v_s from public.scrims where id = p_scrim for update;
  if not found then raise exception 'Scrim no encontrada'; end if;
  if v_s.status <> 'abierta' then raise exception 'Esta scrim ya no está disponible'; end if;
  if v_s.host_user_id = auth.uid() then raise exception 'No puedes aceptar tu propia scrim'; end if;
  if v_s.host_team_id is not null then
    if p_team is null or not public.manages_team(p_team) then raise exception 'Debes ser capitán o subcapitán de un equipo para aceptar'; end if;
    if p_team = v_s.host_team_id then raise exception 'No puedes jugar contra tu propio equipo'; end if;
    if (select game from public.teams where id = p_team) <> v_s.game then raise exception 'Tu equipo no es de este juego'; end if;
  end if;
  update public.scrims set status = 'aceptada', rival_user_id = auth.uid(), rival_team_id = p_team where id = p_scrim;
end $$;
create or replace function public.report_scrim(p_scrim uuid, p_host int, p_rival int)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.scrims set score_host = p_host, score_rival = p_rival, status = 'finalizada'
  where id = p_scrim and status = 'aceptada' and (auth.uid() in (host_user_id, rival_user_id) or public.manages_team(host_team_id) or public.manages_team(rival_team_id));
  if not found then raise exception 'No puedes reportar esta scrim'; end if;
end $$;
create or replace function public.cancel_scrim(p_scrim uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.scrims set status = 'cancelada'
  where id = p_scrim and status in ('abierta', 'aceptada')
    and (auth.uid() in (host_user_id, rival_user_id) or public.manages_team(host_team_id) or public.manages_team(rival_team_id) or public.is_admin());
  if not found then raise exception 'No puedes cancelar esta scrim'; end if;
end $$;

-- ---------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------
do $$
declare f text;
begin
  foreach f in array array['match_side(uuid)', 'in_match(uuid)', 'register_tournament(uuid,uuid)', 'generate_bracket(uuid)', 'next_stage(uuid)', 'reset_draw(uuid)',
    'report_game(uuid,text,text)', 'undo_game(uuid)', 'report_result(uuid,int,int)', 'respond_result(uuid,boolean)', 'reopen_match(uuid)',
    'send_message(uuid,text,boolean)', 'resolve_help(uuid)', 'my_matches()', 'can_upload_proof(text)'] loop
    execute 'revoke execute on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
  foreach f in array array['_listo(uuid)', '_formalizar(uuid)', '_revisar_inscripciones()', '_proteger_inscripcion()', '_terminar(uuid,uuid)', '_advance(uuid)', '_poner(uuid,text,uuid)',
    '_cabezas(int)', '_llave(uuid,uuid[],boolean)', '_todos(uuid,uuid[],text,int)', '_parejas(uuid,uuid[])', '_ronda_suiza(uuid)', '_confirmar(uuid)', '_marcador(uuid)', '_sacar(uuid,text)'] loop
    execute 'revoke execute on function public.' || f || ' from public, anon, authenticated';
  end loop;
end $$;
grant execute on function public.standings(uuid), public.confirm_due() to anon, authenticated;

-- Aviso en Discord cuando una llave necesita a la administración.
create extension if not exists pg_net;

-- El enlace del webhook es secreto: nadie lo lee desde la web, ni siquiera quien lo guardó.
create table if not exists public.discord_aviso (
  id boolean primary key default true check (id),
  url text not null check (url ~ '^https://(canary\.|ptb\.)?discord(app)?\.com/api/(v[0-9]+/)?webhooks/[0-9]{15,25}/[A-Za-z0-9_-]{40,120}$'),
  rol text check (rol ~ '^[0-9]{15,25}$'),
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.discord_aviso enable row level security;
revoke all on public.discord_aviso from anon, authenticated;

create or replace function public._es_dueno()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select is_owner from public.profiles where id = auth.uid()), false);
$$;

-- p_url vacío conserva el enlace guardado y solo cambia el rol.
create or replace function public.set_discord_aviso(p_url text, p_rol text)
returns void language plpgsql security definer set search_path = public as $$
declare v_url text := nullif(trim(p_url), ''); v_rol text := nullif(regexp_replace(coalesce(p_rol, ''), '[^0-9]', '', 'g'), '');
begin
  if not public._es_dueno() then raise exception 'Solo el dueño puede cambiar este aviso'; end if;
  if v_url is null then
    update public.discord_aviso set rol = v_rol, updated_by = auth.uid(), updated_at = now();
    if not found then raise exception 'Pega el enlace del webhook'; end if;
  else
    insert into public.discord_aviso (url, rol, updated_by) values (v_url, v_rol, auth.uid())
    on conflict (id) do update set url = excluded.url, rol = excluded.rol, updated_by = excluded.updated_by, updated_at = now();
  end if;
  perform public._log('Configuró el aviso de Discord', 'Llamados a la administración');
end $$;
create or replace function public.clear_discord_aviso()
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public._es_dueno() then raise exception 'Solo el dueño puede cambiar este aviso'; end if;
  delete from public.discord_aviso where id;
  perform public._log('Quitó el aviso de Discord', 'Llamados a la administración');
end $$;
create or replace function public.get_discord_aviso()
returns jsonb language sql stable security definer set search_path = public as $$
  select case when public._es_dueno() then jsonb_build_object('activo', exists (select 1 from public.discord_aviso), 'rol', (select rol from public.discord_aviso)) end;
$$;

-- Envía el mensaje. Solo menciona al rol configurado: nada de lo que escriban los jugadores puede etiquetar a nadie.
create or replace function public._enviar_discord(p_titulo text, p_texto text, p_enlace text, p_campos jsonb default '[]')
returns bigint language plpgsql security definer set search_path = public as $$
declare v public.discord_aviso;
begin
  select * into v from public.discord_aviso limit 1;
  if not found then return null; end if;
  return net.http_post(url := v.url, headers := '{"Content-Type": "application/json"}'::jsonb, body := jsonb_build_object(
    'username', 'MANNY', 'content', coalesce('<@&' || v.rol || '>', ''),
    'allowed_mentions', jsonb_build_object('parse', '[]'::jsonb, 'roles', case when v.rol is null then '[]'::jsonb else jsonb_build_array(v.rol) end),
    'embeds', jsonb_build_array(jsonb_build_object('title', left(p_titulo, 250), 'url', p_enlace, 'description', left(p_texto, 1500), 'color', 15158332, 'fields', p_campos))));
end $$;

create or replace function public._avisar_llamado()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_t public.tournaments; v_quien text; v_msj text; v_a text; v_b text;
begin
  -- Si Discord falla, el llamado dentro de la web sigue funcionando.
  begin
    select * into v_t from public.tournaments where id = new.tournament_id;
    select display_name into v_quien from public.profiles where id = auth.uid();
    v_a := public._nombre_inscripcion(new.a_id); v_b := public._nombre_inscripcion(new.b_id);
    if new.status = 'disputa' and old.status = 'reportado' then
      v_msj := 'No está de acuerdo con el resultado que puso su rival: ' || v_a || ' ' || new.score_a || ' - ' || new.score_b || ' ' || v_b || '.';
    else
      select body into v_msj from public.match_messages where match_id = new.id and kind = 'ayuda' order by id desc limit 1;
    end if;
    perform public._enviar_discord('🚨 ' || v_a || ' contra ' || v_b, coalesce(v_msj, 'Necesitan ayuda en esta llave.'), 'https://www.scrimmaniacos.com/llaves/' || new.id,
      jsonb_build_array(
        jsonb_build_object('name', 'Torneo', 'value', left(v_t.name, 200), 'inline', true),
        jsonb_build_object('name', 'Juego', 'value', case v_t.game::text when 'hok' then 'Honor of Kings' when 'mlbb' then 'Mobile Legends' else 'Pokémon Champions' end, 'inline', true),
        jsonb_build_object('name', 'Llamó', 'value', left(coalesce(v_quien, 'Un capitán'), 200), 'inline', true)));
  exception when others then
    raise warning 'No se pudo avisar en Discord: %', sqlerrm;
  end;
  return null;
end $$;
drop trigger if exists avisar_llamado on public.matches;
create trigger avisar_llamado after update of help_at on public.matches for each row
  when (old.help_at is null and new.help_at is not null) execute function public._avisar_llamado();

-- Prueba del dueño: envía un mensaje y luego consulta qué respondió Discord.
create or replace function public.test_discord_aviso()
returns bigint language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  if not public._es_dueno() then raise exception 'Solo el dueño puede probar este aviso'; end if;
  v_id := public._enviar_discord('Prueba de Scrim Maniacos', 'Si ves este mensaje, los llamados a la administración llegarán a este canal.', 'https://www.scrimmaniacos.com/admin');
  if v_id is null then raise exception 'Primero guarda el enlace del webhook'; end if;
  return v_id;
end $$;
create or replace function public.discord_aviso_estado(p_id bigint)
returns int language plpgsql security definer set search_path = public as $$
begin
  if not public._es_dueno() then return null; end if;
  return (select coalesce(status_code, 0) from net._http_response where id = p_id);
end $$;

do $$
declare f text;
begin
  foreach f in array array['set_discord_aviso(text,text)', 'clear_discord_aviso()', 'get_discord_aviso()', 'test_discord_aviso()', 'discord_aviso_estado(bigint)'] loop
    execute 'revoke execute on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;
revoke execute on function public._es_dueno(), public._enviar_discord(text, text, text, jsonb), public._avisar_llamado() from public, anon, authenticated;
