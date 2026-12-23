begin;
-- Only on a disposable local database. Everything is rolled back.
create extension if not exists pgtap;
set local search_path = public, extensions, storage, pg_catalog;
insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at) values
  ('a0000000-0000-4000-8000-000000000001','authenticated','authenticated','rls-owner-1@test.invalid','x',now()),
  ('a0000000-0000-4000-8000-000000000002','authenticated','authenticated','rls-admin-2@test.invalid','x',now()),
  ('a0000000-0000-4000-8000-000000000003','authenticated','authenticated','rls-sales-3@test.invalid','x',now()),
  ('a0000000-0000-4000-8000-000000000004','authenticated','authenticated','rls-technician-4@test.invalid','x',now()),
  ('a0000000-0000-4000-8000-000000000005','authenticated','authenticated','rls-viewer-5@test.invalid','x',now()),
  ('a0000000-0000-4000-8000-000000000006','authenticated','authenticated','rls-sales-6@test.invalid','x',now());
insert into public.organizations (id,name) values ('c0000000-0000-4000-8000-000000000001','RLS fixture');
insert into public.profiles (id,organization_id,full_name,email,role,is_active) values
  ('a0000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000001','RLS owner 1','rls-owner-1@test.invalid','owner',true),
  ('a0000000-0000-4000-8000-000000000002','c0000000-0000-4000-8000-000000000001','RLS admin 2','rls-admin-2@test.invalid','admin',true),
  ('a0000000-0000-4000-8000-000000000003','c0000000-0000-4000-8000-000000000001','RLS sales 3','rls-sales-3@test.invalid','sales',true),
  ('a0000000-0000-4000-8000-000000000004','c0000000-0000-4000-8000-000000000001','RLS technician 4','rls-technician-4@test.invalid','technician',true),
  ('a0000000-0000-4000-8000-000000000005','c0000000-0000-4000-8000-000000000001','RLS viewer 5','rls-viewer-5@test.invalid','viewer',true),
  ('a0000000-0000-4000-8000-000000000006','c0000000-0000-4000-8000-000000000001','RLS sales 6','rls-sales-6@test.invalid','sales',false);
insert into public.customers (id,organization_id,type,name,assigned_to) values
  ('b0000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000001','business','Fixture assigned','a0000000-0000-4000-8000-000000000003'),
  ('b0000000-0000-4000-8000-000000000002','c0000000-0000-4000-8000-000000000001','business','Fixture hidden','a0000000-0000-4000-8000-000000000002');
insert into public.documents (organization_id,customer_id,bucket,file_path,file_name,uploaded_by) values
  ('c0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000001','documents','b0000000-0000-4000-8000-000000000001/assigned.pdf','fixture.pdf','a0000000-0000-4000-8000-000000000002'),
  ('c0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000002','documents','b0000000-0000-4000-8000-000000000002/hidden.pdf','fixture.pdf','a0000000-0000-4000-8000-000000000002'),
  ('c0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000001','documents-large','b0000000-0000-4000-8000-000000000001/large-assigned.pdf','fixture.pdf','a0000000-0000-4000-8000-000000000002'),
  ('c0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000002','documents-large','b0000000-0000-4000-8000-000000000002/large-hidden.pdf','fixture.pdf','a0000000-0000-4000-8000-000000000002'),
  ('c0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000002','documents','b0000000-0000-4000-8000-000000000002/historical-own.pdf','fixture.pdf','a0000000-0000-4000-8000-000000000003');
insert into storage.objects (bucket_id,name,owner_id) values
  ('documents','b0000000-0000-4000-8000-000000000001/assigned.pdf','a0000000-0000-4000-8000-000000000002'),
  ('documents','b0000000-0000-4000-8000-000000000002/hidden.pdf','a0000000-0000-4000-8000-000000000002'),
  ('documents-large','b0000000-0000-4000-8000-000000000001/large-assigned.pdf','a0000000-0000-4000-8000-000000000002'),
  ('documents-large','b0000000-0000-4000-8000-000000000002/large-hidden.pdf','a0000000-0000-4000-8000-000000000002'),
  ('documents','b0000000-0000-4000-8000-000000000002/historical-own.pdf','a0000000-0000-4000-8000-000000000003');
-- Additional permissive legacy policies must not bypass the restrictive guards.
create policy fixture_legacy_read on storage.objects for select to authenticated using (bucket_id in ('documents','documents-large'));
create policy fixture_legacy_delete on storage.objects for delete to authenticated using (bucket_id in ('documents','documents-large'));

select plan(49);
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"a0000000-0000-4000-8000-000000000001"}',true);
select is((select count(*)::int from public.documents where file_path in ('b0000000-0000-4000-8000-000000000001/assigned.pdf','b0000000-0000-4000-8000-000000000002/hidden.pdf','b0000000-0000-4000-8000-000000000001/large-assigned.pdf','b0000000-0000-4000-8000-000000000002/large-hidden.pdf','b0000000-0000-4000-8000-000000000002/historical-own.pdf')), 5, 'owner 1 document visibility');
select is((select count(*)::int from storage.objects where bucket_id='documents' and name in ('b0000000-0000-4000-8000-000000000001/assigned.pdf','b0000000-0000-4000-8000-000000000002/hidden.pdf','b0000000-0000-4000-8000-000000000001/large-assigned.pdf','b0000000-0000-4000-8000-000000000002/large-hidden.pdf','b0000000-0000-4000-8000-000000000002/historical-own.pdf')), 3, 'owner 1 ordinary read');
select is((select count(*)::int from storage.objects where bucket_id='documents-large' and name in ('b0000000-0000-4000-8000-000000000001/assigned.pdf','b0000000-0000-4000-8000-000000000002/hidden.pdf','b0000000-0000-4000-8000-000000000001/large-assigned.pdf','b0000000-0000-4000-8000-000000000002/large-hidden.pdf','b0000000-0000-4000-8000-000000000002/historical-own.pdf')), 2, 'owner 1 large read');
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"a0000000-0000-4000-8000-000000000002"}',true);
select is((select count(*)::int from public.documents where file_path in ('b0000000-0000-4000-8000-000000000001/assigned.pdf','b0000000-0000-4000-8000-000000000002/hidden.pdf','b0000000-0000-4000-8000-000000000001/large-assigned.pdf','b0000000-0000-4000-8000-000000000002/large-hidden.pdf','b0000000-0000-4000-8000-000000000002/historical-own.pdf')), 5, 'admin 2 document visibility');
select is((select count(*)::int from storage.objects where bucket_id='documents' and name in ('b0000000-0000-4000-8000-000000000001/assigned.pdf','b0000000-0000-4000-8000-000000000002/hidden.pdf','b0000000-0000-4000-8000-000000000001/large-assigned.pdf','b0000000-0000-4000-8000-000000000002/large-hidden.pdf','b0000000-0000-4000-8000-000000000002/historical-own.pdf')), 3, 'admin 2 ordinary read');
select is((select count(*)::int from storage.objects where bucket_id='documents-large' and name in ('b0000000-0000-4000-8000-000000000001/assigned.pdf','b0000000-0000-4000-8000-000000000002/hidden.pdf','b0000000-0000-4000-8000-000000000001/large-assigned.pdf','b0000000-0000-4000-8000-000000000002/large-hidden.pdf','b0000000-0000-4000-8000-000000000002/historical-own.pdf')), 2, 'admin 2 large read');
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"a0000000-0000-4000-8000-000000000003"}',true);
select is((select count(*)::int from public.documents where file_path in ('b0000000-0000-4000-8000-000000000001/assigned.pdf','b0000000-0000-4000-8000-000000000002/hidden.pdf','b0000000-0000-4000-8000-000000000001/large-assigned.pdf','b0000000-0000-4000-8000-000000000002/large-hidden.pdf','b0000000-0000-4000-8000-000000000002/historical-own.pdf')), 3, 'sales 3 document visibility');
select is((select count(*)::int from storage.objects where bucket_id='documents' and name in ('b0000000-0000-4000-8000-000000000001/assigned.pdf','b0000000-0000-4000-8000-000000000002/hidden.pdf','b0000000-0000-4000-8000-000000000001/large-assigned.pdf','b0000000-0000-4000-8000-000000000002/large-hidden.pdf','b0000000-0000-4000-8000-000000000002/historical-own.pdf')), 2, 'sales 3 ordinary read');
select is((select count(*)::int from storage.objects where bucket_id='documents-large' and name in ('b0000000-0000-4000-8000-000000000001/assigned.pdf','b0000000-0000-4000-8000-000000000002/hidden.pdf','b0000000-0000-4000-8000-000000000001/large-assigned.pdf','b0000000-0000-4000-8000-000000000002/large-hidden.pdf','b0000000-0000-4000-8000-000000000002/historical-own.pdf')), 1, 'sales 3 large read');
with deleted as (delete from storage.objects where bucket_id='documents' and name in ('b0000000-0000-4000-8000-000000000001/assigned.pdf','b0000000-0000-4000-8000-000000000002/hidden.pdf','b0000000-0000-4000-8000-000000000001/large-assigned.pdf','b0000000-0000-4000-8000-000000000002/large-hidden.pdf','b0000000-0000-4000-8000-000000000002/historical-own.pdf') returning id) select is((select count(*)::int from deleted), 0, 'sales 3 cannot delete registered documents');
with deleted as (delete from storage.objects where bucket_id='documents-large' and name in ('b0000000-0000-4000-8000-000000000001/assigned.pdf','b0000000-0000-4000-8000-000000000002/hidden.pdf','b0000000-0000-4000-8000-000000000001/large-assigned.pdf','b0000000-0000-4000-8000-000000000002/large-hidden.pdf','b0000000-0000-4000-8000-000000000002/historical-own.pdf') returning id) select is((select count(*)::int from deleted), 0, 'sales 3 cannot delete registered documents-large');
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"a0000000-0000-4000-8000-000000000004"}',true);
select is((select count(*)::int from public.documents where file_path in ('b0000000-0000-4000-8000-000000000001/assigned.pdf','b0000000-0000-4000-8000-000000000002/hidden.pdf','b0000000-0000-4000-8000-000000000001/large-assigned.pdf','b0000000-0000-4000-8000-000000000002/large-hidden.pdf','b0000000-0000-4000-8000-000000000002/historical-own.pdf')), 5, 'technician 4 document visibility');
select is((select count(*)::int from storage.objects where bucket_id='documents' and name in ('b0000000-0000-4000-8000-000000000001/assigned.pdf','b0000000-0000-4000-8000-000000000002/hidden.pdf','b0000000-0000-4000-8000-000000000001/large-assigned.pdf','b0000000-0000-4000-8000-000000000002/large-hidden.pdf','b0000000-0000-4000-8000-000000000002/historical-own.pdf')), 3, 'technician 4 ordinary read');
select is((select count(*)::int from storage.objects where bucket_id='documents-large' and name in ('b0000000-0000-4000-8000-000000000001/assigned.pdf','b0000000-0000-4000-8000-000000000002/hidden.pdf','b0000000-0000-4000-8000-000000000001/large-assigned.pdf','b0000000-0000-4000-8000-000000000002/large-hidden.pdf','b0000000-0000-4000-8000-000000000002/historical-own.pdf')), 2, 'technician 4 large read');
with deleted as (delete from storage.objects where bucket_id='documents' and name in ('b0000000-0000-4000-8000-000000000001/assigned.pdf','b0000000-0000-4000-8000-000000000002/hidden.pdf','b0000000-0000-4000-8000-000000000001/large-assigned.pdf','b0000000-0000-4000-8000-000000000002/large-hidden.pdf','b0000000-0000-4000-8000-000000000002/historical-own.pdf') returning id) select is((select count(*)::int from deleted), 0, 'technician 4 cannot delete registered documents');
with deleted as (delete from storage.objects where bucket_id='documents-large' and name in ('b0000000-0000-4000-8000-000000000001/assigned.pdf','b0000000-0000-4000-8000-000000000002/hidden.pdf','b0000000-0000-4000-8000-000000000001/large-assigned.pdf','b0000000-0000-4000-8000-000000000002/large-hidden.pdf','b0000000-0000-4000-8000-000000000002/historical-own.pdf') returning id) select is((select count(*)::int from deleted), 0, 'technician 4 cannot delete registered documents-large');
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"a0000000-0000-4000-8000-000000000005"}',true);
select is((select count(*)::int from public.documents where file_path in ('b0000000-0000-4000-8000-000000000001/assigned.pdf','b0000000-0000-4000-8000-000000000002/hidden.pdf','b0000000-0000-4000-8000-000000000001/large-assigned.pdf','b0000000-0000-4000-8000-000000000002/large-hidden.pdf','b0000000-0000-4000-8000-000000000002/historical-own.pdf')), 5, 'viewer 5 document visibility');
select is((select count(*)::int from storage.objects where bucket_id='documents' and name in ('b0000000-0000-4000-8000-000000000001/assigned.pdf','b0000000-0000-4000-8000-000000000002/hidden.pdf','b0000000-0000-4000-8000-000000000001/large-assigned.pdf','b0000000-0000-4000-8000-000000000002/large-hidden.pdf','b0000000-0000-4000-8000-000000000002/historical-own.pdf')), 3, 'viewer 5 ordinary read');
select is((select count(*)::int from storage.objects where bucket_id='documents-large' and name in ('b0000000-0000-4000-8000-000000000001/assigned.pdf','b0000000-0000-4000-8000-000000000002/hidden.pdf','b0000000-0000-4000-8000-000000000001/large-assigned.pdf','b0000000-0000-4000-8000-000000000002/large-hidden.pdf','b0000000-0000-4000-8000-000000000002/historical-own.pdf')), 2, 'viewer 5 large read');
with deleted as (delete from storage.objects where bucket_id='documents' and name in ('b0000000-0000-4000-8000-000000000001/assigned.pdf','b0000000-0000-4000-8000-000000000002/hidden.pdf','b0000000-0000-4000-8000-000000000001/large-assigned.pdf','b0000000-0000-4000-8000-000000000002/large-hidden.pdf','b0000000-0000-4000-8000-000000000002/historical-own.pdf') returning id) select is((select count(*)::int from deleted), 0, 'viewer 5 cannot delete registered documents');
with deleted as (delete from storage.objects where bucket_id='documents-large' and name in ('b0000000-0000-4000-8000-000000000001/assigned.pdf','b0000000-0000-4000-8000-000000000002/hidden.pdf','b0000000-0000-4000-8000-000000000001/large-assigned.pdf','b0000000-0000-4000-8000-000000000002/large-hidden.pdf','b0000000-0000-4000-8000-000000000002/historical-own.pdf') returning id) select is((select count(*)::int from deleted), 0, 'viewer 5 cannot delete registered documents-large');
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"a0000000-0000-4000-8000-000000000006"}',true);
select is((select count(*)::int from public.documents where file_path in ('b0000000-0000-4000-8000-000000000001/assigned.pdf','b0000000-0000-4000-8000-000000000002/hidden.pdf','b0000000-0000-4000-8000-000000000001/large-assigned.pdf','b0000000-0000-4000-8000-000000000002/large-hidden.pdf','b0000000-0000-4000-8000-000000000002/historical-own.pdf')), 0, 'sales 6 document visibility');
select is((select count(*)::int from storage.objects where bucket_id='documents' and name in ('b0000000-0000-4000-8000-000000000001/assigned.pdf','b0000000-0000-4000-8000-000000000002/hidden.pdf','b0000000-0000-4000-8000-000000000001/large-assigned.pdf','b0000000-0000-4000-8000-000000000002/large-hidden.pdf','b0000000-0000-4000-8000-000000000002/historical-own.pdf')), 0, 'sales 6 ordinary read');
select is((select count(*)::int from storage.objects where bucket_id='documents-large' and name in ('b0000000-0000-4000-8000-000000000001/assigned.pdf','b0000000-0000-4000-8000-000000000002/hidden.pdf','b0000000-0000-4000-8000-000000000001/large-assigned.pdf','b0000000-0000-4000-8000-000000000002/large-hidden.pdf','b0000000-0000-4000-8000-000000000002/historical-own.pdf')), 0, 'sales 6 large read');
with deleted as (delete from storage.objects where bucket_id='documents' and name in ('b0000000-0000-4000-8000-000000000001/assigned.pdf','b0000000-0000-4000-8000-000000000002/hidden.pdf','b0000000-0000-4000-8000-000000000001/large-assigned.pdf','b0000000-0000-4000-8000-000000000002/large-hidden.pdf','b0000000-0000-4000-8000-000000000002/historical-own.pdf') returning id) select is((select count(*)::int from deleted), 0, 'sales 6 cannot delete registered documents');
with deleted as (delete from storage.objects where bucket_id='documents-large' and name in ('b0000000-0000-4000-8000-000000000001/assigned.pdf','b0000000-0000-4000-8000-000000000002/hidden.pdf','b0000000-0000-4000-8000-000000000001/large-assigned.pdf','b0000000-0000-4000-8000-000000000002/large-hidden.pdf','b0000000-0000-4000-8000-000000000002/historical-own.pdf') returning id) select is((select count(*)::int from deleted), 0, 'sales 6 cannot delete registered documents-large');
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"a0000000-0000-4000-8000-000000000003"}',true);
select throws_ok($q$insert into storage.objects(bucket_id,name,owner_id) values ('documents-large','b0000000-0000-4000-8000-000000000001/over-limit.pdf','a0000000-0000-4000-8000-000000000003')$q$, '42501', null, 'sales cannot upload large object');
select throws_ok($q$insert into storage.objects(bucket_id,name,owner_id) values ('documents','b0000000-0000-4000-8000-000000000002/unauthorized.pdf','a0000000-0000-4000-8000-000000000003')$q$, '42501', null, 'sales cannot upload to unassigned customer');
select throws_ok($q$insert into public.documents(organization_id,customer_id,bucket,file_path,file_name,uploaded_by) values ('c0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000002','documents','b0000000-0000-4000-8000-000000000002/hidden.pdf','fixture.pdf','a0000000-0000-4000-8000-000000000003')$q$, '42501', null, 'sales cannot forge own metadata for hidden path');
select throws_ok($q$insert into public.documents(organization_id,customer_id,bucket,file_path,file_name,uploaded_by) values ('c0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000001','documents','b0000000-0000-4000-8000-000000000001/assigned.pdf','fixture.pdf','a0000000-0000-4000-8000-000000000003')$q$, '42501', null, 'sales cannot register another user object');
select throws_ok($q$update public.documents set file_path='b0000000-0000-4000-8000-000000000002/hidden.pdf' where file_path='b0000000-0000-4000-8000-000000000001/assigned.pdf'$q$, '42501', null, 'sales cannot retarget visible record');
select lives_ok($q$insert into storage.objects(bucket_id,name,owner_id) values ('documents','b0000000-0000-4000-8000-000000000001/pending.pdf','a0000000-0000-4000-8000-000000000003') returning id$q$, 'sales can upload ordinary object');
select is((select count(*)::int from storage.objects where bucket_id='documents' and name='b0000000-0000-4000-8000-000000000001/pending.pdf'), 1, 'sales can see own pending upload');
select lives_ok($q$insert into public.documents(organization_id,customer_id,bucket,file_path,file_name,uploaded_by) values ('c0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000001','documents','b0000000-0000-4000-8000-000000000001/pending.pdf','fixture.pdf','a0000000-0000-4000-8000-000000000003')$q$, 'sales can register own upload');
with deleted as (delete from public.documents where file_path='b0000000-0000-4000-8000-000000000001/pending.pdf' returning id) select is((select count(*)::int from deleted), 0, 'sales cannot delete own document record');
with deleted as (delete from storage.objects where bucket_id='documents' and name='b0000000-0000-4000-8000-000000000001/pending.pdf' returning id) select is((select count(*)::int from deleted), 0, 'sales cannot delete own registered upload');
select lives_ok($q$insert into storage.objects(bucket_id,name,owner_id) values ('documents','b0000000-0000-4000-8000-000000000001/cleanup.pdf','a0000000-0000-4000-8000-000000000003')$q$, 'sales can stage a second upload');
with deleted as (delete from storage.objects where bucket_id='documents' and name='b0000000-0000-4000-8000-000000000001/cleanup.pdf' returning id) select is((select count(*)::int from deleted), 1, 'sales can clean up own unregistered upload');
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"a0000000-0000-4000-8000-000000000005"}',true);
select throws_ok($q$insert into storage.objects(bucket_id,name,owner_id) values ('documents','b0000000-0000-4000-8000-000000000001/viewer.pdf','a0000000-0000-4000-8000-000000000005')$q$, '42501', null, 'viewer cannot upload');
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"a0000000-0000-4000-8000-000000000002"}',true);
select lives_ok($q$insert into storage.objects(bucket_id,name,owner_id) values ('documents-large','b0000000-0000-4000-8000-000000000002/admin-large.pdf','a0000000-0000-4000-8000-000000000002') returning id$q$, 'admin can upload large object');
select lives_ok($q$insert into public.documents(organization_id,customer_id,bucket,file_path,file_name,uploaded_by) values ('c0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000002','documents-large','b0000000-0000-4000-8000-000000000002/admin-large.pdf','fixture.pdf','a0000000-0000-4000-8000-000000000002')$q$, 'admin can register large upload');
with changed as (update storage.objects set name='b0000000-0000-4000-8000-000000000002/moved.pdf' where bucket_id='documents-large' and name='b0000000-0000-4000-8000-000000000002/admin-large.pdf' returning id) select is((select count(*)::int from changed), 0, 'admin cannot overwrite or move registered object');
with deleted as (delete from storage.objects where bucket_id='documents-large' and name='b0000000-0000-4000-8000-000000000002/large-hidden.pdf' returning id) select is((select count(*)::int from deleted), 1, 'admin can delete registered large document');
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"a0000000-0000-4000-8000-000000000001"}',true);
with deleted as (delete from storage.objects where bucket_id='documents' and name='b0000000-0000-4000-8000-000000000001/assigned.pdf' returning id) select is((select count(*)::int from deleted), 1, 'owner can delete registered ordinary document');
reset role;
set local role anon;
select set_config('request.jwt.claims','{"role":"anon"}',true);
select is((select count(*)::int from storage.objects where name in ('b0000000-0000-4000-8000-000000000001/assigned.pdf','b0000000-0000-4000-8000-000000000002/hidden.pdf','b0000000-0000-4000-8000-000000000001/large-assigned.pdf','b0000000-0000-4000-8000-000000000002/large-hidden.pdf','b0000000-0000-4000-8000-000000000002/historical-own.pdf')), 0, 'anon cannot read document objects');
reset role;
select is((select file_size_limit::bigint from storage.buckets where id='documents'), 10000000::bigint, 'ordinary bucket limit remains 10 MB');
select is((select file_size_limit::bigint from storage.buckets where id='documents-large'), 50000000::bigint, 'large bucket limit remains 50 MB');
select is((select public from storage.buckets where id='documents'), false, 'ordinary bucket remains private');
select is((select public from storage.buckets where id='documents-large'), false, 'large bucket remains private');
select * from finish();
rollback;

