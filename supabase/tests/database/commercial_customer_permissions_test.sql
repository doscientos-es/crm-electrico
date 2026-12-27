-- Disposable local Supabase only; every fixture and permission change rolls back.
begin;
create extension if not exists pgtap;
set local search_path = public, extensions, storage, pg_catalog;
select no_plan();

insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at) values
  ('e1000000-0000-4000-8000-000000000001','authenticated','authenticated','permissions-admin@test.invalid','x',now()),
  ('e1000000-0000-4000-8000-000000000002','authenticated','authenticated','permissions-sales@test.invalid','x',now()),
  ('e1000000-0000-4000-8000-000000000003','authenticated','authenticated','permissions-sales-other@test.invalid','x',now()),
  ('e1000000-0000-4000-8000-000000000004','authenticated','authenticated','permissions-admin-other@test.invalid','x',now());
insert into public.organizations(id,name) values
  ('e2000000-0000-4000-8000-000000000001','Permissions org 1'),
  ('e2000000-0000-4000-8000-000000000002','Permissions org 2');
insert into public.profiles(id,organization_id,full_name,email,role) values
  ('e1000000-0000-4000-8000-000000000001','e2000000-0000-4000-8000-000000000001','Admin','permissions-admin@test.invalid','admin'),
  ('e1000000-0000-4000-8000-000000000002','e2000000-0000-4000-8000-000000000001','Sales','permissions-sales@test.invalid','sales'),
  ('e1000000-0000-4000-8000-000000000003','e2000000-0000-4000-8000-000000000002','Other sales','permissions-sales-other@test.invalid','sales'),
  ('e1000000-0000-4000-8000-000000000004','e2000000-0000-4000-8000-000000000002','Other admin','permissions-admin-other@test.invalid','admin');
insert into public.customers(id,organization_id,name,assigned_to) values
  ('e3000000-0000-4000-8000-000000000001','e2000000-0000-4000-8000-000000000001','Own fixture','e1000000-0000-4000-8000-000000000002'),
  ('e3000000-0000-4000-8000-000000000002','e2000000-0000-4000-8000-000000000001','Other portfolio','e1000000-0000-4000-8000-000000000001');
insert into public.contracts(organization_id,customer_id,status) values
  ('e2000000-0000-4000-8000-000000000001','e3000000-0000-4000-8000-000000000001','active');
insert into public.incidents(customer_id,title) values
  ('e3000000-0000-4000-8000-000000000001','Private incident');
insert into public.tasks(organization_id,customer_id,title,assigned_to,due_at) values
  ('e2000000-0000-4000-8000-000000000001','e3000000-0000-4000-8000-000000000001','Customer meeting','e1000000-0000-4000-8000-000000000002',now()),
  ('e2000000-0000-4000-8000-000000000001',null,'Personal reminder','e1000000-0000-4000-8000-000000000002',now());
insert into public.documents(organization_id,customer_id,bucket,file_path,file_name,uploaded_by) values
  ('e2000000-0000-4000-8000-000000000001','e3000000-0000-4000-8000-000000000001','documents','e3000000-0000-4000-8000-000000000001/permissions.pdf','permissions.pdf','e1000000-0000-4000-8000-000000000002');
insert into storage.objects(bucket_id,name,owner_id) values
  ('documents','e3000000-0000-4000-8000-000000000001/permissions.pdf','e1000000-0000-4000-8000-000000000002');

-- No overrides: commercial behavior is retained, within the assigned portfolio.
set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"e1000000-0000-4000-8000-000000000002"}',true);
select is((select count(*)::int from public.customers where id in ('e3000000-0000-4000-8000-000000000001','e3000000-0000-4000-8000-000000000002')),1,'default sales sees only assigned fixture');
select lives_ok($q$insert into public.customers(organization_id,name,assigned_to) values ('e2000000-0000-4000-8000-000000000001','Default create','e1000000-0000-4000-8000-000000000002')$q$,'default sales can create');
with changed as (update public.customers set notes='Default edit' where id='e3000000-0000-4000-8000-000000000001' returning id)
  select is((select count(*)::int from changed),1,'default sales can edit');
select throws_ok($q$insert into public.commercial_customer_permissions(profile_id,can_create) values ('e1000000-0000-4000-8000-000000000002',false)$q$,'42501',null,'sales cannot set own permissions');
select throws_ok($q$insert into public.customers(organization_id,name,assigned_to) values ('e2000000-0000-4000-8000-000000000001','Other portfolio','e1000000-0000-4000-8000-000000000001')$q$,'42501',null,'create cannot assign another portfolio');

-- Admin revokes create, retaining view/edit.
select set_config('request.jwt.claims','{"role":"authenticated","sub":"e1000000-0000-4000-8000-000000000001"}',true);
select lives_ok($q$insert into public.commercial_customer_permissions(profile_id,can_create) values ('e1000000-0000-4000-8000-000000000002',false)$q$,'admin configures a commercial');
select is((select updated_by from public.commercial_customer_permissions where profile_id='e1000000-0000-4000-8000-000000000002'),'e1000000-0000-4000-8000-000000000001'::uuid,'server records the editor');
select throws_ok($q$insert into public.commercial_customer_permissions(profile_id) values ('e1000000-0000-4000-8000-000000000001')$q$,'42501',null,'commercial permissions cannot target an admin');
select throws_ok($q$insert into public.commercial_customer_permissions(profile_id) values ('e1000000-0000-4000-8000-000000000003')$q$,'42501',null,'admin cannot manage another organization');

select set_config('request.jwt.claims','{"role":"authenticated","sub":"e1000000-0000-4000-8000-000000000002"}',true);
select is((select can_create from public.commercial_customer_permissions where profile_id='e1000000-0000-4000-8000-000000000002'),false,'sales can read own configuration');
select throws_ok($q$insert into public.customers(organization_id,name,assigned_to) values ('e2000000-0000-4000-8000-000000000001','Blocked create','e1000000-0000-4000-8000-000000000002')$q$,'42501',null,'direct API insert denied when create is off');
with changed as (update public.customers set notes='Allowed edit' where id='e3000000-0000-4000-8000-000000000001' returning id)
  select is((select count(*)::int from changed),1,'edit remains independent of create');
with changed as (update public.commercial_customer_permissions set can_create=true where profile_id='e1000000-0000-4000-8000-000000000002' returning profile_id)
  select is((select count(*)::int from changed),0,'sales cannot restore own permission');
select throws_ok($q$update public.customers set assigned_to='e1000000-0000-4000-8000-000000000001' where id='e3000000-0000-4000-8000-000000000001'$q$,'42501',null,'editing does not grant portfolio reassignment');

-- Read-only commercial; the original JWT is reused after each admin change.
select set_config('request.jwt.claims','{"role":"authenticated","sub":"e1000000-0000-4000-8000-000000000001"}',true);
update public.commercial_customer_permissions set can_edit=false where profile_id='e1000000-0000-4000-8000-000000000002';
select set_config('request.jwt.claims','{"role":"authenticated","sub":"e1000000-0000-4000-8000-000000000002"}',true);
select is((select count(*)::int from public.customers where id='e3000000-0000-4000-8000-000000000001'),1,'read-only sales still reads');
with changed as (update public.customers set notes='Forbidden edit' where id='e3000000-0000-4000-8000-000000000001' returning id)
  select is((select count(*)::int from changed),0,'direct API update denied when edit is off');
with changed as (update public.customers set notes='Forbidden edit' where id='e3000000-0000-4000-8000-000000000002' returning id)
  select is((select count(*)::int from changed),0,'another portfolio stays protected');

-- Read disabled closes related data, including uploaded_by document fallback.
select set_config('request.jwt.claims','{"role":"authenticated","sub":"e1000000-0000-4000-8000-000000000001"}',true);
select throws_ok($q$update public.commercial_customer_permissions set can_view=false,can_create=true where profile_id='e1000000-0000-4000-8000-000000000002'$q$,'23514',null,'writes require read');
update public.commercial_customer_permissions set can_view=false where profile_id='e1000000-0000-4000-8000-000000000002';
select set_config('request.jwt.claims','{"role":"authenticated","sub":"e1000000-0000-4000-8000-000000000002"}',true);
select is((select count(*)::int from public.customers),0,'no customer reads');
select is((select count(*)::int from public.customers_due_for_renewal),0,'no renewal view reads');
select is((select count(*)::int from public.contracts),0,'no indirect contract reads');
select is((select count(*)::int from public.incidents),0,'no indirect incident reads');
select is((select count(*)::int from public.documents),0,'no uploaded-by document bypass');
select is((select count(*)::int from public.activity_logs),0,'no historical activity bypass');
select is((select count(*)::int from storage.objects where name='e3000000-0000-4000-8000-000000000001/permissions.pdf'),0,'no storage reads');
select is((select count(*)::int from public.tasks where customer_id='e3000000-0000-4000-8000-000000000001'),0,'no customer meetings');
select is((select count(*)::int from public.tasks where title='Personal reminder'),1,'personal agenda remains available');

-- Other administrators cannot inspect or edit this organization configuration.
select set_config('request.jwt.claims','{"role":"authenticated","sub":"e1000000-0000-4000-8000-000000000004"}',true);
select is((select count(*)::int from public.commercial_customer_permissions where profile_id='e1000000-0000-4000-8000-000000000002'),0,'another tenant cannot inspect overrides');
with changed as (update public.commercial_customer_permissions set can_view=true where profile_id='e1000000-0000-4000-8000-000000000002' returning profile_id)
  select is((select count(*)::int from changed),0,'another tenant cannot restore overrides');

-- Restoring each permission works without issuing a new session.
select set_config('request.jwt.claims','{"role":"authenticated","sub":"e1000000-0000-4000-8000-000000000001"}',true);
update public.commercial_customer_permissions set can_view=true,can_create=true,can_edit=true where profile_id='e1000000-0000-4000-8000-000000000002';
select is((select count(*)::int from public.customers where id in ('e3000000-0000-4000-8000-000000000001','e3000000-0000-4000-8000-000000000002')),2,'admin retains portfolio access');
select set_config('request.jwt.claims','{"role":"authenticated","sub":"e1000000-0000-4000-8000-000000000002"}',true);
select is((select count(*)::int from public.customers where id='e3000000-0000-4000-8000-000000000001'),1,'read restored');
select lives_ok($q$insert into public.customers(organization_id,name,assigned_to) values ('e2000000-0000-4000-8000-000000000001','Restored create','e1000000-0000-4000-8000-000000000002')$q$,'create restored');
with changed as (update public.customers set notes='Restored edit' where id='e3000000-0000-4000-8000-000000000001' returning id)
  select is((select count(*)::int from changed),1,'edit restored');

reset role;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"e1000000-0000-4000-8000-000000000001"}',true);
update public.profiles set is_active=false where id='e1000000-0000-4000-8000-000000000002';
set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"e1000000-0000-4000-8000-000000000002"}',true);
select is((select count(*)::int from public.customers),0,'suspension overrides individual permissions');
reset role;
set local role anon;
select set_config('request.jwt.claims','{"role":"anon"}',true);
select throws_ok($q$select * from public.commercial_customer_permissions$q$,'42501',null,'anonymous cannot read overrides');
select * from finish();
rollback;
