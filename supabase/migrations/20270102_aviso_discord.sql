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
