-- Cruces entre héroes según las estadísticas de partidas, traídos desde la administración.
create table if not exists public.matchups (
  game       public.juego primary key,
  -- { "Miya": { "por": ["Belerick"], "contra": ["Saber"], "t": "2026-12-29T20:00:00Z" } }
  data       jsonb not null default '{}' check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 300000),
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.matchups enable row level security;
drop policy if exists "lectura publica" on public.matchups;
create policy "lectura publica" on public.matchups for select using (true);
revoke all on public.matchups from anon, authenticated;
grant select on public.matchups to anon, authenticated;

create or replace function public.merge_matchups(p_game public.juego, p_data jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.can_edit_characters() then raise exception 'No tienes permiso para editar personajes'; end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object' then raise exception 'Los datos no son válidos'; end if;
  insert into public.matchups (game, data, updated_by) values (p_game, p_data, auth.uid())
  on conflict (game) do update set data = matchups.data || excluded.data, updated_by = excluded.updated_by, updated_at = now();
  -- Los datos llegan por partes: una sola línea en el registro por actualización.
  if not exists (select 1 from public.staff_log where actor_id = auth.uid() and action = 'Actualizó los cruces'
      and detail = p_game::text and created_at > now() - interval '30 minutes') then
    perform public._log('Actualizó los cruces', p_game::text);
  end if;
end $$;
revoke execute on function public.merge_matchups(public.juego, jsonb) from public, anon;
grant execute on function public.merge_matchups(public.juego, jsonb) to authenticated;
