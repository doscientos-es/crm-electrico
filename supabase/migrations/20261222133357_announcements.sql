create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  -- Keep the publisher's id even if the account is later removed.
  author_id uuid not null default auth.uid(),
  title text not null check (char_length(btrim(title)) between 1 and 160),
  body text not null check (char_length(btrim(body)) between 1 and 20000),
  published_at timestamptz not null default now(),
  attachments jsonb not null default '[]'::jsonb
    check (jsonb_typeof(attachments) = 'array' and jsonb_array_length(attachments) <= 10)
);

create index announcements_feed_idx on public.announcements (published_at desc, id desc);

alter table public.announcements enable row level security;
revoke all on public.announcements from anon, authenticated;
grant select, insert (id, title, body, attachments) on public.announcements to authenticated;

create policy "Active team reads announcements" on public.announcements
for select to authenticated
using ((select private.crm_access_enabled()) and (select public.get_my_role()) is not null);

create policy "Administrators publish announcements" on public.announcements
for insert to authenticated
with check (
  author_id = (select auth.uid())
  and (select private.crm_access_enabled())
  and (select public.get_my_role()) in ('owner', 'admin')
);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'announcements', 'announcements', false, 10000000,
  array['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']
);

-- Only published attachments are visible to the team. Publishers also need
-- access to their own staging files so they can clean up after a failed upload.
create policy "Read announcement attachments" on storage.objects
for select to authenticated
using (
  bucket_id = 'announcements'
  and (select private.crm_access_enabled())
  and (
    (
      (select public.get_my_role()) in ('owner', 'admin')
      and split_part(name, '/', 1) = (select auth.uid())::text
    )
    or exists (
      select 1 from public.announcements a
      where a.id = case
        when split_part(objects.name, '/', 2) ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
        then split_part(objects.name, '/', 2)::uuid
      end
      and a.author_id::text = split_part(objects.name, '/', 1)
      and a.attachments @> jsonb_build_array(jsonb_build_object('key', split_part(objects.name, '/', 3)))
    )
  )
);

create policy "Upload announcement attachments" on storage.objects
for insert to authenticated
with check (
  bucket_id = 'announcements'
  and (select private.crm_access_enabled())
  and (select public.get_my_role()) in ('owner', 'admin')
  and split_part(name, '/', 1) = (select auth.uid())::text
  and split_part(name, '/', 2) ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
  and split_part(name, '/', 3) ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(pdf|jpg|png|webp|gif|avif)$'
  and array_length(string_to_array(name, '/'), 1) = 3
);

create policy "Clean up unpublished announcement attachments" on storage.objects
for delete to authenticated
using (
  bucket_id = 'announcements'
  and (select private.crm_access_enabled())
  and (select public.get_my_role()) in ('owner', 'admin')
  and split_part(name, '/', 1) = (select auth.uid())::text
  and not exists (
    select 1 from public.announcements a
    where a.id = case
      when split_part(objects.name, '/', 2) ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
      then split_part(objects.name, '/', 2)::uuid
    end
  )
);
