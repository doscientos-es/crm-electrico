-- Only personal notices and reminders are restricted. Standard agenda
-- entries and contract expirations retain their existing permissions.
create policy "tasks notices and reminders belong to their assignee"
  on public.tasks
  as restrictive
  for all
  to public
  using (
    entry_type not in ('notice', 'reminder')
    or coalesce(assigned_to, created_by) = (select auth.uid())
  )
  with check (
    entry_type not in ('notice', 'reminder')
    or coalesce(assigned_to, created_by) = (select auth.uid())
  );
