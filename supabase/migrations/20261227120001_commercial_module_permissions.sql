alter table public.commercial_customer_permissions
  add column module_overrides jsonb not null default '{}'::jsonb,
  add constraint valid_commercial_module_overrides check (
    jsonb_typeof(module_overrides) = 'object'
    and (module_overrides - array[
      'customers.export', 'customers.print', 'contracts.read', 'contracts.write', 'contracts.export', 'renewals.follow_up',
      'incidents.read', 'incidents.resolve', 'documents.read', 'documents.upload',
      'agenda.personal', 'agenda.team', 'announcements.read', 'settlements.own'
    ]) = '{}'::jsonb
    and not jsonb_path_exists(module_overrides, '$.* ? (@.type() != "boolean")')
  );

create function private.commercial_module_allowed(permission text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((
    select p.is_active and case
      when p.role <> 'sales' then true
      else coalesce((cp.module_overrides ->> permission)::boolean, permission <> 'settlements.own')
    end
    from public.profiles p
    left join public.commercial_customer_permissions cp on cp.profile_id = p.id
    where p.id = (select auth.uid())
  ), false);
$$;
revoke all on function private.commercial_module_allowed(text) from public;
grant execute on function private.commercial_module_allowed(text) to authenticated;

create policy "Commercial contract access" on public.contracts as restrictive
  for all to authenticated
  using ((select private.commercial_module_allowed('contracts.read'))
    and (status <> 'incident' or (select private.commercial_module_allowed('incidents.read'))))
  with check ((select private.commercial_module_allowed('contracts.read'))
    and (status <> 'incident' or (select private.commercial_module_allowed('incidents.read'))));

create policy "Commercial contract creation" on public.contracts as restrictive
  for insert to authenticated with check ((select private.commercial_module_allowed('contracts.write')));
create policy "Commercial contract edits" on public.contracts as restrictive
  for update to authenticated using ((select private.commercial_module_allowed('contracts.write')))
  with check ((select private.commercial_module_allowed('contracts.write')));
create policy "Commercial contract deletion" on public.contracts as restrictive
  for delete to authenticated using ((select private.commercial_module_allowed('contracts.write'))
    and (status <> 'incident' or (select private.commercial_module_allowed('incidents.resolve'))));

create function private.guard_commercial_contract_actions() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.role() is distinct from 'authenticated' then return new; end if;
  if tg_op = 'INSERT' then
    if new.status = 'incident' and not private.commercial_module_allowed('incidents.resolve') then
      raise exception 'Sin permiso para gestionar incidencias' using errcode = '42501';
    end if;
    if new.renewal_followup_status is not null and not private.commercial_module_allowed('renewals.follow_up') then
      raise exception 'Sin permiso para gestionar renovaciones' using errcode = '42501';
    end if;
  elsif tg_op = 'UPDATE' then
    if (new.incident_reason is distinct from old.incident_reason
      or (new.status is distinct from old.status and (new.status = 'incident' or old.status = 'incident')))
      and not private.commercial_module_allowed('incidents.resolve') then
      raise exception 'Sin permiso para gestionar incidencias' using errcode = '42501';
    end if;
    if (new.renewal_followup_status is distinct from old.renewal_followup_status
      or new.renewal_ends_at is distinct from old.renewal_ends_at)
      and not private.commercial_module_allowed('renewals.follow_up') then
      raise exception 'Sin permiso para gestionar renovaciones' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.guard_commercial_contract_actions() from public;
create trigger commercial_contract_actions
  before insert or update on public.contracts
  for each row execute function private.guard_commercial_contract_actions();

create policy "Commercial incident read" on public.incidents as restrictive
  for all to authenticated using ((select private.commercial_module_allowed('incidents.read')))
  with check ((select private.commercial_module_allowed('incidents.read')));
create policy "Commercial incident creation" on public.incidents as restrictive
  for insert to authenticated with check ((select private.commercial_module_allowed('incidents.resolve')));
create policy "Commercial incident editing" on public.incidents as restrictive
  for update to authenticated using ((select private.commercial_module_allowed('incidents.resolve')))
  with check ((select private.commercial_module_allowed('incidents.resolve')));
create policy "Commercial incident deletion" on public.incidents as restrictive
  for delete to authenticated using ((select private.commercial_module_allowed('incidents.resolve')));

create policy "Commercial documents read" on public.documents as restrictive
  for all to authenticated using ((select private.commercial_module_allowed('documents.read')))
  with check ((select private.commercial_module_allowed('documents.read')));
create policy "Commercial documents upload" on public.documents as restrictive
  for insert to authenticated with check ((select private.commercial_module_allowed('documents.upload')));
create policy "Commercial files read" on storage.objects as restrictive
  for all to authenticated using (
    case
      when bucket_id = 'announcements' then (select private.commercial_module_allowed('announcements.read'))
      when bucket_id in ('documents', 'documents-large', 'invoices', 'proposals', 'contracts', 'customer-documents', 'installation-photos')
        then (select private.commercial_module_allowed('documents.read'))
      else true
    end
  ) with check (
    case
      when bucket_id = 'announcements' then (select private.commercial_module_allowed('announcements.read'))
      when bucket_id in ('documents', 'documents-large', 'invoices', 'proposals', 'contracts', 'customer-documents', 'installation-photos')
        then (select private.commercial_module_allowed('documents.read'))
      else true
    end
  );
create policy "Commercial files upload" on storage.objects as restrictive
  for insert to authenticated with check (
    bucket_id not in ('documents', 'documents-large', 'invoices', 'proposals', 'contracts', 'customer-documents', 'installation-photos')
    or (select private.commercial_module_allowed('documents.upload'))
  );

create policy "Commercial agenda access" on public.tasks as restrictive
  for all to authenticated
  using (case when entry_type = 'agenda' then (select private.commercial_module_allowed('agenda.team'))
    else (select private.commercial_module_allowed('agenda.personal')) end)
  with check (case when entry_type = 'agenda' then (select private.commercial_module_allowed('agenda.team'))
    else (select private.commercial_module_allowed('agenda.personal')) end);

create policy "Commercial announcement access" on public.announcements as restrictive
  for select to authenticated using ((select private.commercial_module_allowed('announcements.read')));

create policy "Commercial activity scope" on public.activity_logs as restrictive
  for select to authenticated using (
    (entity_type <> 'contract' or (select private.commercial_module_allowed('contracts.read')))
    and ((entity_type <> 'incident' and coalesce(metadata->>'old_status', '') <> 'incident'
      and coalesce(metadata->>'new_status', '') <> 'incident')
      or (select private.commercial_module_allowed('incidents.read')))
  );
create policy "Commercial renewal contact" on public.activity_logs as restrictive
  for insert to authenticated with check (
    action <> 'renewal_contact'
    or ((select private.commercial_module_allowed('renewals.follow_up'))
      and (select private.commercial_module_allowed('contracts.read'))
      and (select private.commercial_module_allowed('contracts.write')))
  );

-- A dedicated read path for a commercial's own payments. Existing row policies
-- still apply, and the query returns only the fields needed by this screen.
create function public.my_commercial_settlements()
returns table (id uuid, customer_name text, cups text, provider text, commission numeric,
  settlement_status text, settlement_date date)
language sql stable security invoker set search_path = ''
begin atomic
  select c.id, u.name, c.cups, c.provider, c.commission_commercial_eur,
    c.settlement_status::text, c.settlement_date::date
  from public.contracts c
  join public.customers u on u.id = c.customer_id
  where u.assigned_to = (select auth.uid())
    and u.deleted_at is null
    and (select public.get_my_role()) = 'sales'
    and (select private.commercial_module_allowed('settlements.own'))
    and c.settlement_status in ('pending', 'paid');
end;
revoke all on function public.my_commercial_settlements() from public, anon;
grant execute on function public.my_commercial_settlements() to authenticated;
