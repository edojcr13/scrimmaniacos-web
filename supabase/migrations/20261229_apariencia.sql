-- Apariencia: imágenes, GIF y videos cortos que el dueño y quien él designe cambian desde la web.

alter table public.profiles add column if not exists is_designer boolean not null default false;

create or replace function public.can_edit_media()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select is_owner or is_designer from public.profiles where id = auth.uid()), false);
$$;

create table if not exists public.site_media (
  slot       text primary key check (slot ~ '^[a-z0-9-]{3,40}$'),
  path       text not null check (path ~ '^[a-z0-9-]+/[a-z0-9-]+\.(webp|png|jpg|gif|mp4|webm)$'),
  poster     text check (poster ~ '^[a-z0-9-]+/[a-z0-9-]+\.(webp|png|jpg)$'),
  contain    boolean not null default false,
  pos_x      smallint not null default 50 check (pos_x between 0 and 100),
  pos_y      smallint not null default 50 check (pos_y between 0 and 100),
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  check (split_part(path, '/', 1) = slot and (poster is null or split_part(poster, '/', 1) = slot))
);
alter table public.site_media enable row level security;
drop policy if exists "lectura publica" on public.site_media;
create policy "lectura publica" on public.site_media for select using (true);
revoke all on public.site_media from anon, authenticated;
grant select on public.site_media to anon, authenticated;

create or replace function public.set_site_media(
  p_slot text, p_path text, p_poster text, p_contain boolean, p_x int, p_y int
) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.can_edit_media() then raise exception 'No tienes permiso para cambiar las imágenes'; end if;
  insert into public.site_media (slot, path, poster, contain, pos_x, pos_y, updated_by)
  values (p_slot, p_path, p_poster, p_contain, p_x, p_y, auth.uid())
  on conflict (slot) do update set
    path = excluded.path, poster = excluded.poster, contain = excluded.contain,
    pos_x = excluded.pos_x, pos_y = excluded.pos_y, updated_by = excluded.updated_by, updated_at = now();
  perform public._log('Cambió una imagen', p_slot);
end $$;

create or replace function public.clear_site_media(p_slot text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.can_edit_media() then raise exception 'No tienes permiso para cambiar las imágenes'; end if;
  delete from public.site_media where slot = p_slot;
  if found then perform public._log('Quitó una imagen', p_slot); end if;
end $$;

-- Solo el dueño designa quién cambia las imágenes.
create or replace function public.set_designer(p_user uuid, p_designer boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_p public.profiles;
begin
  if not coalesce((select is_owner from public.profiles where id = auth.uid()), false) then
    raise exception 'Solo el dueño puede dar o quitar permisos';
  end if;
  if p_designer is null then raise exception 'Indica si das o quitas el permiso'; end if;
  select * into v_p from public.profiles where id = p_user for update;
  if not found then raise exception 'Jugador no encontrado'; end if;
  if v_p.is_designer = p_designer then return; end if;
  update public.profiles set is_designer = p_designer where id = p_user;
  perform public._log(case when p_designer then 'Dio permiso de apariencia' else 'Quitó permiso de apariencia' end, v_p.display_name);
end $$;

revoke execute on function public.can_edit_media() from public, anon;
revoke execute on function public.set_site_media(text, text, text, boolean, int, int) from public, anon;
revoke execute on function public.clear_site_media(text) from public, anon;
revoke execute on function public.set_designer(uuid, boolean) from public, anon;
grant execute on function public.can_edit_media() to authenticated;
grant execute on function public.set_site_media(text, text, text, boolean, int, int) to authenticated;
grant execute on function public.clear_site_media(text) to authenticated;
grant execute on function public.set_designer(uuid, boolean) to authenticated;

-- Archivos: cualquiera los ve, solo quien tiene permiso sube o borra. Máximo 4 MB.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sitio', 'sitio', true, 4194304,
  array['image/webp', 'image/png', 'image/jpeg', 'image/gif', 'video/mp4', 'video/webm'])
on conflict (id) do update set
  public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "apariencia lista" on storage.objects;
create policy "apariencia lista" on storage.objects for select to authenticated
  using (bucket_id = 'sitio' and (select public.can_edit_media()));
drop policy if exists "apariencia sube" on storage.objects;
create policy "apariencia sube" on storage.objects for insert to authenticated
  with check (bucket_id = 'sitio' and (select public.can_edit_media()));
drop policy if exists "apariencia borra" on storage.objects;
create policy "apariencia borra" on storage.objects for delete to authenticated
  using (bucket_id = 'sitio' and (select public.can_edit_media()));
