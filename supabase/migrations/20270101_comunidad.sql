-- Enlaces de la comunidad (Discord, Twitch) y datos del asistente. Se leen en toda la web.
create table if not exists public.site_config (
  key        text primary key check (key in ('discord', 'twitch', 'bot')),
  value      jsonb not null check (jsonb_typeof(value) = 'object' and pg_column_size(value) < 40000),
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);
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
  perform public._log('Cambió la comunidad', case p_key when 'discord' then 'Discord' when 'twitch' then 'Canales de Twitch' else 'Asistente' end);
end $$;
revoke execute on function public.set_site_config(text, jsonb) from public, anon;
grant execute on function public.set_site_config(text, jsonb) to authenticated;
