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
