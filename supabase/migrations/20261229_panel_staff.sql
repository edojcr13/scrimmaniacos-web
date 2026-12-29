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
