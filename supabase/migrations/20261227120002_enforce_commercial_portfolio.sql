-- Installed schemas can contain permissive contract policies that do not
-- join through the assigned customer. Apply the portfolio boundary explicitly.
create policy "Commercial contract portfolio" on public.contracts as restrictive
  for all to authenticated
  using ((select public.get_my_role()) <> 'sales' or exists (
    select 1 from public.customers c where c.id = contracts.customer_id
      and c.assigned_to = (select auth.uid()) and c.deleted_at is null
  ))
  with check ((select public.get_my_role()) <> 'sales' or exists (
    select 1 from public.customers c where c.id = contracts.customer_id
      and c.assigned_to = (select auth.uid()) and c.deleted_at is null
  ));

create policy "Commercial incident portfolio" on public.incidents as restrictive
  for all to authenticated
  using ((select public.get_my_role()) <> 'sales' or exists (
    select 1 from public.customers c where c.id = incidents.customer_id
      and c.assigned_to = (select auth.uid()) and c.deleted_at is null
  ))
  with check ((select public.get_my_role()) <> 'sales' or exists (
    select 1 from public.customers c where c.id = incidents.customer_id
      and c.assigned_to = (select auth.uid()) and c.deleted_at is null
  ));

create policy "Commercial related agenda portfolio" on public.tasks as restrictive
  for all to authenticated
  using ((select public.get_my_role()) <> 'sales' or customer_id is null or exists (
    select 1 from public.customers c where c.id = tasks.customer_id
      and c.assigned_to = (select auth.uid()) and c.deleted_at is null
  ))
  with check ((select public.get_my_role()) <> 'sales' or customer_id is null or exists (
    select 1 from public.customers c where c.id = tasks.customer_id
      and c.assigned_to = (select auth.uid()) and c.deleted_at is null
  ));

create policy "Commercial customer activity portfolio" on public.activity_logs as restrictive
  for select to authenticated using ((select public.get_my_role()) <> 'sales'
    or (entity_type = 'customer' and exists (
      select 1 from public.customers c where c.id = activity_logs.entity_id
        and c.assigned_to = (select auth.uid()) and c.deleted_at is null
    ) and (action not like 'contract_%' or (select private.commercial_module_allowed('contracts.read')))
      and (action not like 'incident_%' or (select private.commercial_module_allowed('incidents.read'))))
    or (entity_type <> 'customer' and actor_id = (select auth.uid()))
  );

create policy "Commercial contact log portfolio" on public.activity_logs as restrictive
  for insert to authenticated with check (
    (select public.get_my_role()) <> 'sales' or action <> 'renewal_contact'
    or (entity_type = 'customer' and exists (
      select 1 from public.customers c where c.id = activity_logs.entity_id
        and c.assigned_to = (select auth.uid()) and c.deleted_at is null
    ))
  );
