-- Limit new uploads while preserving existing object keys and read access.
insert into storage.buckets (id, name, public, file_size_limit)
values ('documents', 'documents', false, 10000000)
on conflict (id) do update set file_size_limit = excluded.file_size_limit;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
select 'documents-large', 'documents-large', false, 50000000, allowed_mime_types
from storage.buckets where id = 'documents'
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Fresh databases may not yet have the existing production policies.
do $$
begin
  if not exists (
    select from pg_policies where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'authenticated read'
  ) then
    create policy "authenticated read" on storage.objects for select to authenticated
      using (bucket_id = 'documents');
  end if;
  if not exists (
    select from pg_policies where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'authenticated upload'
  ) then
    create policy "authenticated upload" on storage.objects for insert to authenticated
      with check (bucket_id = 'documents');
  end if;
  if not exists (
    select from pg_policies where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'owner delete'
  ) then
    create policy "owner delete" on storage.objects for delete to authenticated
      using (bucket_id = 'documents');
  end if;
end $$;

create policy "large documents read visible record" on storage.objects for select to authenticated
using (
  bucket_id = 'documents-large' and (
    (select public.get_my_role()) in ('owner', 'admin')
    or exists (
      select 1 from public.documents d
      where d.bucket = objects.bucket_id and d.file_path = objects.name
    )
  )
);

create policy "large documents upload admin" on storage.objects for insert to authenticated
with check (
  bucket_id = 'documents-large'
  and (select public.get_my_role()) in ('owner', 'admin')
  and exists (
    select 1 from public.customers c where c.id::text = split_part(objects.name, '/', 1)
  )
);

create policy "large documents delete admin" on storage.objects for delete to authenticated
using (bucket_id = 'documents-large' and (select public.get_my_role()) in ('owner', 'admin'));

create policy "large documents record insert admin" on public.documents
as restrictive for insert to authenticated
with check (bucket <> 'documents-large' or (select public.get_my_role()) in ('owner', 'admin'));

create policy "large documents record update admin" on public.documents
as restrictive for update to authenticated
using (bucket <> 'documents-large' or (select public.get_my_role()) in ('owner', 'admin'))
with check (bucket <> 'documents-large' or (select public.get_my_role()) in ('owner', 'admin'));
