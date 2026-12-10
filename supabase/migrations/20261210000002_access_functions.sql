-- Access-control helper functions and RLS policies.
-- Helper functions are SECURITY DEFINER so policies can consult membership without
-- recursive RLS evaluation. They only ever answer questions about the *calling* user.

create or replace function public.my_role(p_circle uuid)
returns public.circle_role
language sql stable security definer set search_path = ''
as $$
  select m.role from public.circle_members m
  where m.circle_id = p_circle and m.user_id = auth.uid() and m.status = 'active'
$$;

create or replace function public.is_member(p_circle uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$ select public.my_role(p_circle) is not null $$;

-- All boolean helpers below are NULL-safe (always true/false) so they can be negated safely.
create or replace function public.is_recipient(p_circle uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce(public.my_role(p_circle) = 'recipient', false) $$;

-- Active member who can take on tasks (anyone except read-only helpers).
create or replace function public.is_helper(p_circle uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce(public.my_role(p_circle) <> 'readonly', false) $$;

-- "Lead" = the care recipient or a coordinator (the circle owner is always one of these).
create or replace function public.is_lead(p_circle uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce(public.my_role(p_circle) in ('recipient', 'coordinator'), false) $$;

create or replace function public.is_owner(p_circle uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.care_circles c
    where c.id = p_circle and c.owner_id = auth.uid()
  ) and public.is_member(p_circle)
$$;

-- Recipient-led permission gate. The care recipient always sees their own circle.
-- Everyone else (owner included) sees a data category only while an un-revoked
-- permission record covers that category for their role.
create or replace function public.can_view(p_circle uuid, p_cat public.data_category)
returns boolean
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_role public.circle_role := public.my_role(p_circle);
begin
  if v_role is null then
    return false;
  end if;
  if v_role = 'recipient' then
    return true;
  end if;
  return exists (
    select 1 from public.recipient_permissions p
    where p.circle_id = p_circle
      and p.revoked_at is null
      and p_cat = any (p.data_categories)
      and v_role = any (p.shared_with_roles)
  );
end;
$$;

create or replace function public.can_see_row(p_circle uuid, p_cat public.data_category, p_vis public.visibility)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.can_view(p_circle, p_cat)
     and (p_vis = 'circle' or public.is_lead(p_circle))
$$;

create or replace function public.can_edit(p_circle uuid, p_cat public.data_category)
returns boolean
language sql stable security definer set search_path = ''
as $$ select public.is_lead(p_circle) and public.can_view(p_circle, p_cat) $$;

create or replace function public.shares_circle_with(p_user uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.circle_members a
    join public.circle_members b on a.circle_id = b.circle_id
    where a.user_id = auth.uid() and a.status = 'active'
      and b.user_id = p_user
  )
$$;

create or replace function public.mfa_ok()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select (not s.mfa_required_for_coordinators)
      or coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
  from public.app_settings s
$$;

create or replace function public.require_mfa()
returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.mfa_ok() then
    raise exception 'Two-step verification is required for this action'
      using errcode = '42501', hint = 'mfa_required';
  end if;
end;
$$;

create or replace function public.hit_rate_limit(p_key text, p_max int, p_window interval)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_start timestamptz := to_timestamp(floor(extract(epoch from now()) / extract(epoch from p_window)) * extract(epoch from p_window));
  v_hits int;
begin
  insert into public.rate_limits as r (key, window_start, hits)
  values (p_key, v_start, 1)
  on conflict (key, window_start) do update set hits = r.hits + 1
  returning hits into v_hits;
  if v_hits > p_max then
    raise exception 'Too many requests. Please wait and try again.' using errcode = 'P0001', hint = 'rate_limited';
  end if;
  delete from public.rate_limits where window_start < now() - interval '2 days';
end;
$$;

create or replace function public.write_audit(
  p_circle uuid, p_action text, p_target_type text, p_target_id text, p_detail jsonb default '{}'::jsonb
) returns void
language sql volatile security definer set search_path = ''
as $$
  insert into public.audit_events (circle_id, circle_ref, actor_id, action, target_type, target_id, detail)
  values (p_circle, p_circle, auth.uid(), p_action, p_target_type, p_target_id, coalesce(p_detail, '{}'::jsonb));
$$;

-- Discreet notifications: message text never contains task, appointment or update content.
-- In discreet mode (the default) it does not even name the circle.
create or replace function public.notify(p_user uuid, p_circle uuid, p_kind text, p_link text)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_prefs public.notification_prefs;
  v_circle_name text;
  v_message text;
begin
  if p_user is null or (p_user = auth.uid()) then
    return;
  end if;
  if p_circle is not null and not exists (
    select 1 from public.circle_members m where m.circle_id = p_circle and m.user_id = p_user and m.status = 'active'
  ) then
    return;
  end if;
  select * into v_prefs from public.notification_prefs where user_id = p_user;
  if v_prefs.user_id is not null then
    if p_kind in ('task_request', 'appointment_request') and not v_prefs.notify_task_requests then return; end if;
    if p_kind = 'new_update' and not v_prefs.notify_updates then return; end if;
    if p_kind in ('circle_change', 'task_declined', 'unassigned_tasks', 'consent_change') and not v_prefs.notify_circle_changes then return; end if;
  end if;

  if coalesce(v_prefs.discreet, true) then
    v_message := 'You have something new to look at in CareCircle.';
  else
    select c.name into v_circle_name from public.care_circles c where c.id = p_circle;
    v_message := case p_kind
      when 'task_request' then 'You have been asked to help with a task'
      when 'appointment_request' then 'You have been asked to help with an appointment'
      when 'task_declined' then 'A task request was declined and needs someone'
      when 'unassigned_tasks' then 'Some tasks need someone to take them on'
      when 'new_update' then 'There is a new family update'
      when 'consent_change' then 'Sharing permissions have changed'
      else 'There has been a change to your circle'
    end || coalesce(' in ' || left(v_circle_name, 60), '') || '.';
  end if;

  insert into public.notifications (user_id, circle_id, kind, message, link)
  values (p_user, p_circle, p_kind, v_message, p_link);
end;
$$;

create or replace function public.notify_leads(p_circle uuid, p_kind text, p_link text)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare r record;
begin
  for r in select m.user_id from public.circle_members m
           where m.circle_id = p_circle and m.status = 'active' and m.role in ('recipient', 'coordinator')
  loop
    perform public.notify(r.user_id, p_circle, p_kind, p_link);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- RLS policies
-- ---------------------------------------------------------------------------
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.shares_circle_with(id));
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy circles_select on public.care_circles for select to authenticated
  using (public.is_member(id));
create policy circles_update on public.care_circles for update to authenticated
  using (public.is_owner(id) or public.is_recipient(id))
  with check (public.is_owner(id) or public.is_recipient(id));

create policy members_select on public.circle_members for select to authenticated
  using (user_id = auth.uid() or (public.is_member(circle_id) and (status = 'active' or public.is_lead(circle_id))));

revoke select on public.invitations from authenticated;
grant select (id, circle_id, email, role, invited_by, expires_at, status, accepted_by, accepted_at, revoked_at, created_at)
  on public.invitations to authenticated;
create policy invitations_select on public.invitations for select to authenticated
  using (public.is_lead(circle_id));

create policy permissions_select on public.recipient_permissions for select to authenticated
  using (public.is_member(circle_id));

create policy tasks_select on public.tasks for select to authenticated
  using (public.can_see_row(circle_id, 'tasks', visibility)
         or (assignee_id = auth.uid() and public.can_view(circle_id, 'tasks')));
create policy tasks_insert on public.tasks for insert to authenticated
  with check (public.can_edit(circle_id, 'tasks') and created_by = auth.uid());
create policy tasks_update on public.tasks for update to authenticated
  using (public.can_edit(circle_id, 'tasks')) with check (public.can_edit(circle_id, 'tasks'));
create policy tasks_delete on public.tasks for delete to authenticated
  using (public.can_edit(circle_id, 'tasks'));

create policy task_events_select on public.task_events for select to authenticated
  using (exists (select 1 from public.tasks t where t.id = task_id));

create policy appointments_select on public.appointments for select to authenticated
  using (public.can_see_row(circle_id, 'appointments', visibility)
         or (companion_id = auth.uid() and public.can_view(circle_id, 'appointments')));
create policy appointments_insert on public.appointments for insert to authenticated
  with check (public.can_edit(circle_id, 'appointments') and created_by = auth.uid());
create policy appointments_update on public.appointments for update to authenticated
  using (public.can_edit(circle_id, 'appointments')) with check (public.can_edit(circle_id, 'appointments'));
create policy appointments_delete on public.appointments for delete to authenticated
  using (public.can_edit(circle_id, 'appointments'));

create policy updates_select on public.updates for select to authenticated
  using (author_id = auth.uid() and public.is_member(circle_id)
         or public.can_see_row(circle_id, 'updates', visibility));
create policy updates_insert on public.updates for insert to authenticated
  with check (author_id = auth.uid()
              and public.can_view(circle_id, 'updates')
              and public.is_helper(circle_id)
              and deleted_at is null and edited_at is null);

create policy comments_select on public.update_comments for select to authenticated
  using (exists (select 1 from public.updates u where u.id = update_id and u.circle_id = update_comments.circle_id));
create policy comments_insert on public.update_comments for insert to authenticated
  with check (author_id = auth.uid()
              and public.is_helper(circle_id)
              and deleted_at is null
              and exists (select 1 from public.updates u
                          where u.id = update_id and u.circle_id = update_comments.circle_id and u.deleted_at is null));

create policy contacts_select on public.contacts for select to authenticated
  using (public.can_see_row(circle_id, 'contacts', visibility));
create policy contacts_insert on public.contacts for insert to authenticated
  with check (public.can_edit(circle_id, 'contacts') and created_by = auth.uid());
create policy contacts_update on public.contacts for update to authenticated
  using (public.can_edit(circle_id, 'contacts')) with check (public.can_edit(circle_id, 'contacts'));
create policy contacts_delete on public.contacts for delete to authenticated
  using (public.can_edit(circle_id, 'contacts'));

create policy info_select on public.important_info for select to authenticated
  using (public.can_see_row(circle_id, 'important_info', visibility));
create policy info_insert on public.important_info for insert to authenticated
  with check (public.can_edit(circle_id, 'important_info') and created_by = auth.uid());
create policy info_update on public.important_info for update to authenticated
  using (public.can_edit(circle_id, 'important_info')) with check (public.can_edit(circle_id, 'important_info'));
create policy info_delete on public.important_info for delete to authenticated
  using (public.can_edit(circle_id, 'important_info'));

create policy availability_select on public.availability for select to authenticated
  using (public.can_view(circle_id, 'tasks') or user_id = auth.uid() and public.is_member(circle_id));
create policy availability_insert on public.availability for insert to authenticated
  with check (user_id = auth.uid() and public.is_member(circle_id) and public.is_helper(circle_id));
create policy availability_update on public.availability for update to authenticated
  using (user_id = auth.uid() and public.is_member(circle_id))
  with check (user_id = auth.uid() and public.is_member(circle_id));
create policy availability_delete on public.availability for delete to authenticated
  using (user_id = auth.uid());

create policy prefs_select on public.notification_prefs for select to authenticated using (user_id = auth.uid());
create policy prefs_insert on public.notification_prefs for insert to authenticated with check (user_id = auth.uid());
create policy prefs_update on public.notification_prefs for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy notifications_select on public.notifications for select to authenticated using (user_id = auth.uid());
create policy notifications_update on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notifications_delete on public.notifications for delete to authenticated using (user_id = auth.uid());

create policy audit_select on public.audit_events for select to authenticated
  using (actor_id = auth.uid() or (circle_id is not null and public.is_lead(circle_id)));

revoke insert, update, delete on public.support_cases from authenticated;
create policy support_select on public.support_cases for select to authenticated using (user_id = auth.uid());

-- Members may only change rows through the dedicated functions below.
revoke update, delete on public.updates, public.update_comments from authenticated;
