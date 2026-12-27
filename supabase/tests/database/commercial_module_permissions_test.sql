begin;
create extension if not exists pgtap;
set local search_path = public, extensions, storage, pg_catalog;
select no_plan();

insert into auth.users (id, aud, role, email) values
  ('e4100000-0000-4000-8000-000000000001', 'authenticated','authenticated','modules-admin@test.invalid'),
  ('e4100000-0000-4000-8000-000000000002', 'authenticated','authenticated','modules-sales@test.invalid'),
  ('e4100000-0000-4000-8000-000000000003', 'authenticated','authenticated','modules-other@test.invalid');
insert into public.organizations (id, name) values ('e4200000-0000-4000-8000-000000000001', 'Modules test');
insert into public.profiles (id, organization_id, full_name, email, role) values
  ('e4100000-0000-4000-8000-000000000001','e4200000-0000-4000-8000-000000000001','Admin','modules-admin@test.invalid','admin'),
  ('e4100000-0000-4000-8000-000000000002','e4200000-0000-4000-8000-000000000001','Sales','modules-sales@test.invalid','sales'),
  ('e4100000-0000-4000-8000-000000000003','e4200000-0000-4000-8000-000000000001','Other','modules-other@test.invalid','sales');
insert into public.customers (id, organization_id, name, assigned_to) values
  ('e4300000-0000-4000-8000-000000000001','e4200000-0000-4000-8000-000000000001','Assigned','e4100000-0000-4000-8000-000000000002'),
  ('e4300000-0000-4000-8000-000000000002','e4200000-0000-4000-8000-000000000001','Other portfolio','e4100000-0000-4000-8000-000000000003');
insert into public.contracts (id, organization_id, customer_id, status, settlement_status, incident_reason) values
  ('e4400000-0000-4000-8000-000000000001','e4200000-0000-4000-8000-000000000001','e4300000-0000-4000-8000-000000000001','active','pending',null),
  ('e4400000-0000-4000-8000-000000000002','e4200000-0000-4000-8000-000000000001','e4300000-0000-4000-8000-000000000002','active','pending',null),
  ('e4400000-0000-4000-8000-000000000003','e4200000-0000-4000-8000-000000000001','e4300000-0000-4000-8000-000000000001','incident',null,'Fixture');
insert into public.tasks (organization_id, title, due_at, assigned_to, entry_type) values
  ('e4200000-0000-4000-8000-000000000001','Team fixture',now(),'e4100000-0000-4000-8000-000000000002','agenda'),
  ('e4200000-0000-4000-8000-000000000001','Personal fixture',now(),'e4100000-0000-4000-8000-000000000002','reminder');
insert into public.announcements (author_id, title, body)
  values ('e4100000-0000-4000-8000-000000000001','Fixture','Announcement');

set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"e4100000-0000-4000-8000-000000000002"}',true);
select is((select count(*)::int from public.my_commercial_settlements()),0,'own settlements are opt-in');
select is((select count(*)::int from public.contracts where id in (
  'e4400000-0000-4000-8000-000000000001','e4400000-0000-4000-8000-000000000003')),2,'contract and incident access inherited');
select is((select count(*)::int from public.contracts where id='e4400000-0000-4000-8000-000000000002'),
  0,'direct contract query cannot read another portfolio');
with changed as (update public.contracts set notes='Blocked outside portfolio'
  where id='e4400000-0000-4000-8000-000000000002' returning id)
  select is((select count(*)::int from changed),0,'direct contract update cannot change another portfolio');

select set_config('request.jwt.claims','{"role":"authenticated","sub":"e4100000-0000-4000-8000-000000000001"}',true);
select throws_ok($q$insert into public.commercial_customer_permissions(profile_id,module_overrides)
  values ('e4100000-0000-4000-8000-000000000002','{"contracts.read":"no"}')$q$,'23514',null,'rejects non-Boolean overrides');
insert into public.commercial_customer_permissions(profile_id,module_overrides)
  values ('e4100000-0000-4000-8000-000000000002','{"incidents.read":false,"incidents.resolve":false,
    "renewals.follow_up":false,"documents.upload":false,"agenda.team":false,
    "announcements.read":false,"settlements.own":true}');

select set_config('request.jwt.claims','{"role":"authenticated","sub":"e4100000-0000-4000-8000-000000000002"}',true);
select is((select array_agg(id) from public.my_commercial_settlements()),
  array['e4400000-0000-4000-8000-000000000001'::uuid],'settlements limited to the assigned portfolio');
select is((select count(*)::int from public.contracts where id='e4400000-0000-4000-8000-000000000003'),0,'incident excluded from contracts');
select throws_ok($q$update public.contracts set status='incident',incident_reason='reason' where id='e4400000-0000-4000-8000-000000000001'$q$,'42501',null,'cannot create incident through contract edit');
select throws_ok($q$update public.contracts set renewal_followup_status='expired' where id='e4400000-0000-4000-8000-000000000001'$q$,'42501',null,'cannot alter renewal follow-up');
select throws_ok($q$insert into storage.objects(bucket_id,name,owner_id)
  values ('documents','e4300000-0000-4000-8000-000000000001/blocked.pdf','e4100000-0000-4000-8000-000000000002')$q$,'42501',null,'upload denied in Storage');
select is((select count(*)::int from public.tasks where title='Team fixture'),0,'cannot read shared agenda');
select is((select count(*)::int from public.tasks where title='Personal fixture'),1,'personal agenda remains available');
select is((select count(*)::int from public.announcements where title='Fixture'),0,'announcement feed denied');

select set_config('request.jwt.claims','{"role":"authenticated","sub":"e4100000-0000-4000-8000-000000000001"}',true);
update public.commercial_customer_permissions set module_overrides='{"contracts.write":false}'
  where profile_id='e4100000-0000-4000-8000-000000000002';
select set_config('request.jwt.claims','{"role":"authenticated","sub":"e4100000-0000-4000-8000-000000000002"}',true);
with changed as (update public.contracts set notes='Blocked' where id='e4400000-0000-4000-8000-000000000001' returning id)
  select is((select count(*)::int from changed),0,'read-only contract access blocks direct updates');
select is((select count(*)::int from public.my_commercial_settlements()),0,'removing an exception revokes access in the existing session');
select * from finish();
rollback;
