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
