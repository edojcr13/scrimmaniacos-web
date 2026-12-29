-- Champions: equipos guardados del constructor.
create table if not exists public.champions_teams (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name       text not null check (char_length(btrim(name)) between 1 and 40),
  format     text not null default 'dobles' check (format in ('dobles', 'individual')),
  shared     boolean not null default false,
  data       jsonb not null check (jsonb_typeof(data) = 'array' and jsonb_array_length(data) between 1 and 6 and pg_column_size(data) < 8000),
  updated_at timestamptz not null default now()
);
create index if not exists champions_teams_owner on public.champions_teams (owner_id, updated_at desc);
alter table public.champions_teams enable row level security;
drop policy if exists "ve los suyos" on public.champions_teams;
create policy "ve los suyos" on public.champions_teams for select using (owner_id = (select auth.uid()));
drop policy if exists "crea los suyos" on public.champions_teams;
create policy "crea los suyos" on public.champions_teams for insert with check (owner_id = (select auth.uid()));
drop policy if exists "edita los suyos" on public.champions_teams;
create policy "edita los suyos" on public.champions_teams for update using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
drop policy if exists "borra los suyos" on public.champions_teams;
create policy "borra los suyos" on public.champions_teams for delete using (owner_id = (select auth.uid()));
revoke all on public.champions_teams from anon, authenticated;
grant select, delete on public.champions_teams to authenticated;
grant insert (name, format, shared, data) on public.champions_teams to authenticated;
grant update (name, format, shared, data) on public.champions_teams to authenticated;

create or replace function public._equipo_champions()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    -- Un candado por jugador: dos envíos a la vez no pueden pasarse del límite.
    perform pg_advisory_xact_lock(hashtext('champions_teams' || new.owner_id::text));
    if (select count(*) from champions_teams where owner_id = new.owner_id) >= 50 then
      raise exception 'Puedes guardar hasta 50 equipos. Borra alguno para crear otro';
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
revoke execute on function public._equipo_champions() from public, anon, authenticated;
drop trigger if exists equipo_champions on public.champions_teams;
create trigger equipo_champions before insert or update on public.champions_teams for each row execute function public._equipo_champions();

-- Un equipo compartido solo se abre con su enlace: no hay forma de listarlos.
create or replace function public.shared_champions_team(p_id uuid)
returns table (name text, format text, data jsonb, owner text)
language sql stable security definer set search_path = public as $$
  select t.name, t.format, t.data, p.display_name from champions_teams t join profiles p on p.id = t.owner_id where t.id = p_id and t.shared
$$;
revoke execute on function public.shared_champions_team(uuid) from public;
grant execute on function public.shared_champions_team(uuid) to anon, authenticated;
