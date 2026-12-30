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
