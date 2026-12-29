-- Foto de perfil: cada jugador sube la suya; el staff puede quitar una inapropiada.

-- Antes se podía escribir cualquier dirección en avatar_url; ahora solo cambia con set_avatar.
revoke update (avatar_url) on public.profiles from anon, authenticated;

create or replace function public.set_avatar(p_path text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesión'; end if;
  if p_path is not null and p_path !~ ('^' || auth.uid()::text || '/[0-9]{10,16}\.jpg$') then
    raise exception 'La foto no es válida';
  end if;
  update public.profiles set avatar_url = p_path where id = auth.uid();
end $$;

create or replace function public.clear_avatar(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_nombre text;
begin
  if not public.is_admin() then raise exception 'Solo la administración puede quitar fotos'; end if;
  update public.profiles set avatar_url = null where id = p_user and avatar_url is not null returning display_name into v_nombre;
  if found then perform public._log('Quitó una foto de perfil', v_nombre); end if;
end $$;

-- Cada quien sube solo a su carpeta y sin acumular archivos.
create or replace function public.can_upload_avatar(p_name text)
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null
    and p_name ~ ('^' || auth.uid()::text || '/[0-9]{10,16}\.jpg$')
    and (select count(*) from storage.objects where bucket_id = 'avatares' and name like auth.uid()::text || '/%') < 10;
$$;

revoke execute on function public.set_avatar(text) from public, anon;
revoke execute on function public.clear_avatar(uuid) from public, anon;
revoke execute on function public.can_upload_avatar(text) from public, anon;
grant execute on function public.set_avatar(text) to authenticated;
grant execute on function public.clear_avatar(uuid) to authenticated;
grant execute on function public.can_upload_avatar(text) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatares', 'avatares', true, 524288, array['image/jpeg'])
on conflict (id) do update set
  public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "avatar lista" on storage.objects;
create policy "avatar lista" on storage.objects for select to authenticated
  using (bucket_id = 'avatares' and (split_part(name, '/', 1) = (select auth.uid())::text or (select public.is_admin())));
drop policy if exists "avatar sube" on storage.objects;
create policy "avatar sube" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatares' and public.can_upload_avatar(name));
drop policy if exists "avatar borra" on storage.objects;
create policy "avatar borra" on storage.objects for delete to authenticated
  using (bucket_id = 'avatares' and (split_part(name, '/', 1) = (select auth.uid())::text or (select public.is_admin())));
