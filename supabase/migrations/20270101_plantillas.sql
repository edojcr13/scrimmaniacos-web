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
