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
