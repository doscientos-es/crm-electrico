-- Align Storage with document visibility. Leave compression and bucket limits alone.
do $$
begin
  if not exists (select 1 from storage.buckets where id = 'documents'
      and not public and file_size_limit = 10000000)
    or not exists (select 1 from storage.buckets where id = 'documents-large'
      and not public and file_size_limit = 50000000) then
    raise exception 'Expected private document buckets with 10/50 MB limits';
  end if;
end $$;

-- A fresh migration chain has legacy policies not present in the deployed
-- schema. Permissive policies combine with OR, so remove both name variants.
drop policy if exists "documents select own org" on public.documents;
drop policy if exists "documents insert permitted roles" on public.documents;
drop policy if exists "documents update permitted roles" on public.documents;
drop policy if exists "documents delete owner admin only" on public.documents;
drop policy if exists documents_write on public.documents;
drop policy if exists documents_select on public.documents;
drop policy if exists documents_insert on public.documents;
drop policy if exists documents_update on public.documents;
drop policy if exists documents_delete on public.documents;

create policy documents_select on public.documents for select to authenticated
using (
  (select public.get_my_role()) in ('owner', 'admin', 'technician', 'viewer')
  or (
    (select public.get_my_role()) = 'sales'
    and (uploaded_by = (select auth.uid()) or exists (
      select 1 from public.customers c where c.id = documents.customer_id
        and c.assigned_to = (select auth.uid())
    ))
  )
);
create policy documents_insert on public.documents for insert to authenticated
with check ((select public.get_my_role()) in ('owner', 'admin', 'sales'));
create policy documents_update on public.documents for update to authenticated
using ((select public.get_my_role()) in ('owner', 'admin', 'sales'))
with check ((select public.get_my_role()) in ('owner', 'admin', 'sales'));
create policy documents_delete on public.documents for delete to authenticated
using ((select public.get_my_role()) in ('owner', 'admin'));

-- The checked-in initial schema has organization_id, while the generated
-- production types do not. Keep isolation where the column exists.
do $$
begin
  if exists (select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'documents'
      and column_name = 'organization_id') then
    execute 'create policy "documents organization boundary" on public.documents
      as restrictive for all to authenticated
      using (organization_id = (select public.current_org_id()))
      with check (organization_id = (select public.current_org_id()))';
  end if;
end $$;

-- Efficient exact lookup; does not rewrite files or metadata.
create index if not exists documents_bucket_file_path_idx
  on public.documents (bucket, file_path);

create or replace function private.document_path_unregistered(p_bucket text, p_path text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select p_bucket in ('documents', 'documents-large')
    and (select auth.uid()) is not null
    and not exists (select 1 from public.documents d
      where d.bucket = p_bucket and d.file_path = p_path);
$$;
revoke all on function private.document_path_unregistered(text, text) from public;
grant execute on function private.document_path_unregistered(text, text) to authenticated;

-- In the upload flow Storage is written before the document row. An uploader
-- must be able to see and clean up their own unregistered upload, but never a
-- registered file (even if its record is hidden by RLS). The definer predicate
-- checks the actual object owner and the absence of ANY matching record.
create or replace function private.document_upload_is_pending(p_bucket text, p_path text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select p_bucket in ('documents', 'documents-large')
    and (select auth.uid()) is not null
    and exists (
      select 1 from storage.objects o
      where o.bucket_id = p_bucket and o.name = p_path
        and o.owner_id = (select auth.uid())::text
    )
    and private.document_path_unregistered(p_bucket, p_path);
$$;
revoke all on function private.document_upload_is_pending(text, text) from public;
grant execute on function private.document_upload_is_pending(text, text) to authenticated;

-- An uploader must not create metadata pointing to someone else's object,
-- nor change a record's authorization/identity fields to gain access.
create or replace function private.guard_document_reference()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if (select auth.role()) = 'authenticated' then
    if tg_op = 'INSERT' then
      if new.bucket not in ('documents', 'documents-large')
         or new.uploaded_by is distinct from (select auth.uid())
         or new.customer_id is null
         or split_part(new.file_path, '/', 1) <> new.customer_id::text
         or not exists (select 1 from public.customers c
           where c.id = new.customer_id
             and (to_jsonb(c)->>'organization_id') is not distinct from
                 (to_jsonb(new)->>'organization_id')
             and ((select public.get_my_role()) in ('owner', 'admin')
                  or c.assigned_to = (select auth.uid())))
         or not private.document_upload_is_pending(new.bucket, new.file_path) then
        raise exception 'Invalid document upload reference' using errcode = '42501';
      end if;
    elsif new.bucket is distinct from old.bucket
       or new.file_path is distinct from old.file_path
       or new.customer_id is distinct from old.customer_id
       or new.uploaded_by is distinct from old.uploaded_by then
      raise exception 'Document reference is immutable' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
revoke all on function private.guard_document_reference() from public;
create trigger guard_document_reference before insert or update on public.documents
for each row execute function private.guard_document_reference();

-- Retain CRM access-enabled and the existing large-record restrictive rules.
-- Restrictive Storage policies also constrain any legacy permissive policies
-- that may exist in a deployed database. They do not affect other buckets.
drop policy if exists "authenticated read" on storage.objects;
drop policy if exists "authenticated upload" on storage.objects;
drop policy if exists "owner delete" on storage.objects;
drop policy if exists "large documents read visible record" on storage.objects;
drop policy if exists "large documents upload admin" on storage.objects;
drop policy if exists "large documents delete admin" on storage.objects;

create policy "Document objects read" on storage.objects for select to authenticated
using (bucket_id in ('documents', 'documents-large'));
create policy "Document objects read boundary" on storage.objects as restrictive
for select to authenticated using (
  bucket_id not in ('documents', 'documents-large')
  or (
    (select public.get_my_role()) is not null
    and (
      exists (select 1 from public.documents d
        where d.bucket = objects.bucket_id and d.file_path = objects.name)
      or (
        (select public.get_my_role()) in ('owner', 'admin', 'sales')
        and owner_id = (select auth.uid())::text
        and private.document_path_unregistered(bucket_id, name)
      )
    )
  )
);

create policy "Document objects upload" on storage.objects for insert to authenticated
with check (bucket_id in ('documents', 'documents-large'));
create policy "Document objects upload boundary" on storage.objects as restrictive
for insert to authenticated with check (
  bucket_id not in ('documents', 'documents-large')
  or (
    (
      (select public.get_my_role()) in ('owner', 'admin')
      or (bucket_id = 'documents' and (select public.get_my_role()) = 'sales')
    )
    and owner_id = (select auth.uid())::text
    and exists (select 1 from public.customers c
      where c.id::text = split_part(objects.name, '/', 1)
        and ((select public.get_my_role()) in ('owner', 'admin')
          or c.assigned_to = (select auth.uid())))
  )
);

create policy "Document objects delete" on storage.objects for delete to authenticated
using (bucket_id in ('documents', 'documents-large'));
create policy "Document objects delete boundary" on storage.objects as restrictive
for delete to authenticated using (
  bucket_id not in ('documents', 'documents-large')
  or (
    (select public.get_my_role()) in ('owner', 'admin')
    and exists (select 1 from public.documents d
      where d.bucket = objects.bucket_id and d.file_path = objects.name)
  )
  or (
    bucket_id in ('documents', 'documents-large')
    and (select public.get_my_role()) in ('owner', 'admin', 'sales')
    and owner_id = (select auth.uid())::text
    and private.document_path_unregistered(bucket_id, name)
  )
);

-- No upsert/move/overwrite of CRM objects: the UI uses new unique keys.
create policy "Document objects immutable" on storage.objects as restrictive
for update to authenticated
using (bucket_id not in ('documents', 'documents-large'))
with check (bucket_id not in ('documents', 'documents-large'));
