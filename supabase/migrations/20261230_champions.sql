-- Champions: correcciones de la administración sobre la base de datos del juego.
create table if not exists public.champions_edits (
  kind       text not null check (kind in ('pokemon', 'movimiento', 'habilidad', 'objeto')),
  id         text not null check (id ~ '^[a-z0-9]{2,40}$'),
  data       jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 8000),
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (kind, id)
);
alter table public.champions_edits enable row level security;
drop policy if exists "lectura publica" on public.champions_edits;
create policy "lectura publica" on public.champions_edits for select using (true);
revoke all on public.champions_edits from anon, authenticated;
grant select on public.champions_edits to anon, authenticated;

-- Con p_data nulo se vuelve a los datos originales.
create or replace function public.set_champions_edit(p_kind text, p_id text, p_name text, p_data jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.can_edit_characters() then raise exception 'No tienes permiso para editar personajes'; end if;
  if p_data is null then
    delete from public.champions_edits where kind = p_kind and id = p_id;
  else
    insert into public.champions_edits (kind, id, data, updated_by) values (p_kind, p_id, p_data, auth.uid())
    on conflict (kind, id) do update set data = excluded.data, updated_by = excluded.updated_by, updated_at = now();
  end if;
  perform public._log('Editó datos de Champions', left(p_name, 60));
end $$;
revoke execute on function public.set_champions_edit(text, text, text, jsonb) from public, anon;
grant execute on function public.set_champions_edit(text, text, text, jsonb) to authenticated;
