-- Personajes: héroes y Pokémon que la administración agrega o corrige, con su imagen de referencia.
-- La lista de fábrica vive en el código; aquí solo se guarda lo que cambia sobre ella.

create table if not exists public.characters (
  game       public.juego not null,
  name       text not null check (char_length(name) between 2 and 40 and name = btrim(name)),
  image      text check (image ~ '^(champions|hok|mlbb)/[a-z0-9-]+\.(webp|png)$'),
  data       jsonb check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 8000),
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (game, name),
  check (image is null or split_part(image, '/', 1) = game::text)
);
create unique index if not exists characters_sin_repetir on public.characters (game, lower(name));

alter table public.characters enable row level security;
drop policy if exists "lectura publica" on public.characters;
create policy "lectura publica" on public.characters for select using (true);
revoke all on public.characters from anon, authenticated;
grant select on public.characters to anon, authenticated;

create or replace function public.can_edit_characters()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin or is_owner or is_designer from public.profiles where id = auth.uid()), false);
$$;

create or replace function public.set_character_data(p_game public.juego, p_name text, p_data jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.can_edit_characters() then raise exception 'No tienes permiso para editar personajes'; end if;
  insert into public.characters (game, name, data, updated_by) values (p_game, p_name, p_data, auth.uid())
  on conflict (game, name) do update set data = excluded.data, updated_by = excluded.updated_by, updated_at = now();
  delete from public.characters where game = p_game and name = p_name and data is null and image is null;
  perform public._log('Editó un personaje', p_game || ': ' || p_name);
end $$;

create or replace function public.set_character_image(p_game public.juego, p_name text, p_image text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.can_edit_characters() then raise exception 'No tienes permiso para editar personajes'; end if;
  insert into public.characters (game, name, image, updated_by) values (p_game, p_name, p_image, auth.uid())
  on conflict (game, name) do update set image = excluded.image, updated_by = excluded.updated_by, updated_at = now();
  delete from public.characters where game = p_game and name = p_name and data is null and image is null;
  -- Una tanda de imágenes deja una sola línea en el registro.
  if not exists (select 1 from public.staff_log where actor_id = auth.uid() and action = 'Cambió imágenes de personajes'
      and detail = p_game::text and created_at > now() - interval '10 minutes') then
    perform public._log('Cambió imágenes de personajes', p_game::text);
  end if;
end $$;

create or replace function public.delete_character(p_game public.juego, p_name text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.can_edit_characters() then raise exception 'No tienes permiso para editar personajes'; end if;
  delete from public.characters where game = p_game and name = p_name;
  if found then perform public._log('Quitó un personaje', p_game || ': ' || p_name); end if;
end $$;

revoke execute on function public.can_edit_characters() from public, anon;
revoke execute on function public.set_character_data(public.juego, text, jsonb) from public, anon;
revoke execute on function public.set_character_image(public.juego, text, text) from public, anon;
revoke execute on function public.delete_character(public.juego, text) from public, anon;
grant execute on function public.can_edit_characters() to authenticated;
grant execute on function public.set_character_data(public.juego, text, jsonb) to authenticated;
grant execute on function public.set_character_image(public.juego, text, text) to authenticated;
grant execute on function public.delete_character(public.juego, text) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('personajes', 'personajes', true, 262144, array['image/webp', 'image/png'])
on conflict (id) do update set
  public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "personajes lista" on storage.objects;
create policy "personajes lista" on storage.objects for select to authenticated
  using (bucket_id = 'personajes' and (select public.can_edit_characters()));
drop policy if exists "personajes sube" on storage.objects;
create policy "personajes sube" on storage.objects for insert to authenticated
  with check (bucket_id = 'personajes' and (select public.can_edit_characters()));
drop policy if exists "personajes borra" on storage.objects;
create policy "personajes borra" on storage.objects for delete to authenticated
  using (bucket_id = 'personajes' and (select public.can_edit_characters()));
