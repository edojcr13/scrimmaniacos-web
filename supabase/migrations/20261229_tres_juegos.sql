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
