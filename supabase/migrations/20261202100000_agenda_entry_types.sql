-- Existing tasks remain agenda entries. Notices and reminders use the same
-- permissions and lifecycle as the existing tasks table.
alter table public.tasks
  add column if not exists entry_type text not null default 'agenda'
  check (entry_type in ('agenda', 'notice', 'reminder'));

create index if not exists tasks_pending_notices_due_at_idx
  on public.tasks (due_at)
  where entry_type in ('notice', 'reminder') and status in ('pending', 'in_progress');