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

-- Los torneos por equipos de juegos 5 vs 5 piden al menos 5 integrantes.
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
