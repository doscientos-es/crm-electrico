alter table public.profiles
  add column is_active boolean not null default true,
  add constraint profiles_only_sales_can_be_inactive check (is_active or role = 'sales');

create schema if not exists private;

-- Check the current state on each request, including requests using an older JWT.
create function private.crm_access_enabled() returns boolean
language sql stable security definer set search_path = ''
as $$
  select not exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and not is_active
  );
$$;

revoke all on function private.crm_access_enabled() from public;
grant execute on function private.crm_access_enabled() to authenticated;

create function private.guard_commercial_access() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.is_active is distinct from old.is_active
     and (old.role <> 'sales' or new.role <> 'sales'
          or coalesce(public.get_my_role()::text, '') not in ('owner', 'admin')) then
    raise exception 'Solo los administradores pueden cambiar el acceso de un comercial.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger guard_commercial_access
  before update of is_active on public.profiles
  for each row execute function private.guard_commercial_access();

-- Keep the existing policies and add a common gate to the CRM's current tables.
do $$
declare
  crm_table record;
begin
  for crm_table in
    select tablename from pg_tables
    where schemaname = 'public' and rowsecurity and tablename <> 'profiles'
  loop
    execute format(
      'create policy "CRM access enabled" on public.%I as restrictive for all to authenticated
       using ((select private.crm_access_enabled()))
       with check ((select private.crm_access_enabled()))',
      crm_table.tablename
    );
  end loop;
end;
$$;

-- A paused member can read their own status to see why access is blocked.
create policy "CRM profile access enabled" on public.profiles
  as restrictive for all to authenticated
  using (id = (select auth.uid()) or (select private.crm_access_enabled()))
  with check ((select private.crm_access_enabled()));

create policy "CRM profile delete access enabled" on public.profiles
  as restrictive for delete to authenticated
  using ((select private.crm_access_enabled()));

create policy "CRM document access enabled" on storage.objects
  as restrictive for all to authenticated
  using (bucket_id not in ('documents', 'documents-large') or (select private.crm_access_enabled()))
  with check (bucket_id not in ('documents', 'documents-large') or (select private.crm_access_enabled()));
