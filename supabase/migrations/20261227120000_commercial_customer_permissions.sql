-- Phase 1: retain current capabilities until an administrator saves overrides.
create table public.commercial_customer_permissions (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  can_view boolean not null default true,
  can_create boolean not null default true,
  can_edit boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null,
  constraint customer_writes_require_read check (can_view or (not can_create and not can_edit))
);

alter table public.commercial_customer_permissions enable row level security;
revoke all on public.commercial_customer_permissions from anon, authenticated;
grant select, insert, update on public.commercial_customer_permissions to authenticated;

-- Resolve the current database state on every request, not JWT role claims.
-- A definer lookup avoids recursion when this predicate is used in RLS.
create function private.customer_permission(p_action text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((
    select p.is_active and case
      when p_action not in ('read', 'create', 'update') then false
      when p.role <> 'sales' then
        p_action = 'read' or p.role in ('owner', 'admin')
      else coalesce(cp.can_view, true) and case p_action
        when 'read' then true
        when 'create' then coalesce(cp.can_create, true)
        when 'update' then coalesce(cp.can_edit, true)
        else false end
      end
    from public.profiles p
    left join public.commercial_customer_permissions cp on cp.profile_id = p.id
    where p.id = (select auth.uid())
  ), false);
$$;
revoke all on function private.customer_permission(text) from public;
grant execute on function private.customer_permission(text) to authenticated;

-- The deployed schema and the original local schema differ in tenant columns.
-- Compare organizations where present; neither schema may cross an org boundary.
create function private.can_manage_customer_permissions(p_profile_id uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles actor join public.profiles target on target.id = p_profile_id
    where actor.id = (select auth.uid()) and actor.is_active
      and actor.role in ('owner', 'admin') and target.role = 'sales'
      and (to_jsonb(actor)->>'organization_id') is not distinct from
          (to_jsonb(target)->>'organization_id')
  );
$$;
revoke all on function private.can_manage_customer_permissions(uuid) from public;
grant execute on function private.can_manage_customer_permissions(uuid) to authenticated;

create policy "Read own or managed customer permissions"
  on public.commercial_customer_permissions for select to authenticated
  using (profile_id = (select auth.uid()) or private.can_manage_customer_permissions(profile_id));
create policy "Administrators insert customer permissions"
  on public.commercial_customer_permissions for insert to authenticated
  with check (private.can_manage_customer_permissions(profile_id));
create policy "Administrators update customer permissions"
  on public.commercial_customer_permissions for update to authenticated
  using (private.can_manage_customer_permissions(profile_id))
  with check (private.can_manage_customer_permissions(profile_id));

create function private.stamp_customer_permissions() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.profile_id is distinct from old.profile_id then
    raise exception 'Permission owner is immutable' using errcode = '42501';
  end if;
  new.updated_at := now();
  new.updated_by := (select auth.uid());
  return new;
end;
$$;
revoke all on function private.stamp_customer_permissions() from public;
create trigger stamp_customer_permissions before insert or update on public.commercial_customer_permissions
  for each row execute function private.stamp_customer_permissions();

-- Restrictive policies compose with every existing permissive policy, including
-- legacy policies in production. Portfolio and tenant restrictions stay in place.
create policy "Customer read permission" on public.customers as restrictive
  for all to authenticated
  using ((select private.customer_permission('read')))
  with check ((select private.customer_permission('read')));
create policy "Customer create permission" on public.customers as restrictive
  for insert to authenticated with check (
    (select private.customer_permission('create'))
    and ((select public.get_my_role()) <> 'sales' or assigned_to = (select auth.uid()))
  );
create policy "Customer edit permission" on public.customers as restrictive
  for update to authenticated
  using ((select private.customer_permission('update')))
  with check (
    (select private.customer_permission('update'))
    and ((select public.get_my_role()) <> 'sales' or assigned_to = (select auth.uid()))
  );

-- No indirect customer access through contracts, documents, incidents, agenda,
-- renewal queues or historical activity when the read permission is disabled.
do $$
declare related_table record;
begin
  for related_table in
    select distinct t.tablename from pg_tables t
    where t.schemaname = 'public' and t.rowsecurity
      and (t.tablename = 'activity_logs' or exists (
        select 1 from information_schema.columns c
        where c.table_schema = 'public' and c.table_name = t.tablename and c.column_name = 'customer_id'
      ))
  loop
    if related_table.tablename = 'tasks' then
      execute 'create policy "Customer data read permission" on public.tasks as restrictive
        for all to authenticated
        using (customer_id is null or (select private.customer_permission(''read'')))
        with check (customer_id is null or (select private.customer_permission(''read'')))';
    else
      execute format('create policy "Customer data read permission" on public.%I as restrictive
        for all to authenticated
        using ((select private.customer_permission(''read'')))
        with check ((select private.customer_permission(''read'')))', related_table.tablename);
    end if;
  end loop;
end;
$$;

create policy "Customer files read permission" on storage.objects as restrictive
  for all to authenticated
  using (bucket_id not in ('documents', 'documents-large', 'invoices', 'proposals', 'contracts', 'customer-documents', 'installation-photos')
    or (select private.customer_permission('read')))
  with check (bucket_id not in ('documents', 'documents-large', 'invoices', 'proposals', 'contracts', 'customer-documents', 'installation-photos')
    or (select private.customer_permission('read')));
