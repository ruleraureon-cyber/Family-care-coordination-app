-- Triggers and workflow functions.

-- ---------------------------------------------------------------------------
-- New auth user -> profile + discreet notification defaults
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), 'Member'), 80));
  insert into public.notification_prefs (user_id) values (new.id);
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end; $$;

create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();
create trigger circles_touch before update on public.care_circles for each row execute function public.touch_updated_at();
create trigger contacts_touch before update on public.contacts for each row execute function public.touch_updated_at();
create trigger info_touch before update on public.important_info for each row execute function public.touch_updated_at();
create trigger appointments_touch before update on public.appointments for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Assignment integrity: nobody can mark someone else as having accepted.
-- Applies to tasks (assignee) and appointments (companion).
-- auth.uid() is null only for trusted server/maintenance contexts (service role, migrations).
-- ---------------------------------------------------------------------------
create or replace function public.enforce_assignment(
  p_circle uuid, p_old_user uuid, p_new_user uuid,
  p_old_status public.assignment_status, p_new_status public.assignment_status, p_is_insert boolean
) returns public.assignment_status
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if p_new_user is not null and not exists (
    select 1 from public.circle_members m
    where m.circle_id = p_circle and m.user_id = p_new_user and m.status = 'active' and m.role <> 'readonly'
  ) then
    raise exception 'That person is not an active helper in this circle' using errcode = '23514';
  end if;

  if v_uid is null then
    -- trusted context
    if p_new_user is null then return 'unassigned'; end if;
    return case when p_new_status = 'unassigned' then 'pending' else p_new_status end;
  end if;

  if p_new_user is null then
    return 'unassigned';
  end if;

  if p_is_insert or p_new_user is distinct from p_old_user then
    -- Assigning yourself counts as accepting only when you explicitly accept.
    if p_new_user = v_uid and p_new_status = 'accepted' then
      return 'accepted';
    end if;
    return 'pending';
  end if;

  -- Same person, status change.
  if p_new_status is distinct from p_old_status then
    if p_new_status in ('accepted', 'declined') and p_new_user <> v_uid then
      raise exception 'Only the person asked can accept or decline' using errcode = '42501';
    end if;
    if p_new_status = 'unassigned' then
      raise exception 'Invalid assignment state' using errcode = '23514';
    end if;
  end if;
  return p_new_status;
end;
$$;

create or replace function public.tasks_before_write()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.assignment_status := public.enforce_assignment(
    new.circle_id,
    case when tg_op = 'UPDATE' then old.assignee_id end, new.assignee_id,
    case when tg_op = 'UPDATE' then old.assignment_status end, new.assignment_status,
    tg_op = 'INSERT');
  if tg_op = 'UPDATE' then
    if new.circle_id <> old.circle_id then
      raise exception 'Tasks cannot move between circles' using errcode = '42501';
    end if;
    new.updated_at := now();
  end if;
  if new.series_id is null then
    new.series_id := new.id;
  end if;
  return new;
end; $$;
create trigger tasks_before_write before insert or update on public.tasks
  for each row execute function public.tasks_before_write();

create or replace function public.appointments_before_write()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.companion_status := public.enforce_assignment(
    new.circle_id,
    case when tg_op = 'UPDATE' then old.companion_id end, new.companion_id,
    case when tg_op = 'UPDATE' then old.companion_status end, new.companion_status,
    tg_op = 'INSERT');
  if tg_op = 'UPDATE' and new.circle_id <> old.circle_id then
    raise exception 'Appointments cannot move between circles' using errcode = '42501';
  end if;
  return new;
end; $$;
create trigger appointments_before_write before insert or update on public.appointments
  for each row execute function public.appointments_before_write();

create or replace function public.tasks_after_write()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_link text := '/circles/' || new.circle_id || '/tasks/' || new.id;
  v_changed text[] := '{}';
begin
  if tg_op = 'INSERT' then
    insert into public.task_events (task_id, circle_id, actor_id, event_type, detail)
    values (new.id, new.circle_id, auth.uid(), 'created', '{}'::jsonb);
    if new.assignee_id is not null then
      insert into public.task_events (task_id, circle_id, actor_id, event_type, detail)
      values (new.id, new.circle_id, auth.uid(),
              case when new.assignment_status = 'accepted' then 'accepted' else 'requested' end,
              jsonb_build_object('assignee', new.assignee_id));
      if new.assignment_status = 'pending' then
        perform public.notify(new.assignee_id, new.circle_id, 'task_request', v_link);
      end if;
    end if;
    return new;
  end if;

  if new.assignee_id is distinct from old.assignee_id then
    insert into public.task_events (task_id, circle_id, actor_id, event_type, detail)
    values (new.id, new.circle_id, auth.uid(),
            case when new.assignee_id is null then 'unassigned'
                 when new.assignment_status = 'accepted' then 'volunteered'
                 else 'requested' end,
            jsonb_build_object('assignee', new.assignee_id, 'previous', old.assignee_id));
    if new.assignment_status = 'pending' then
      perform public.notify(new.assignee_id, new.circle_id, 'task_request', v_link);
    end if;
  elsif new.assignment_status is distinct from old.assignment_status then
    insert into public.task_events (task_id, circle_id, actor_id, event_type, detail)
    values (new.id, new.circle_id, auth.uid(), new.assignment_status::text, jsonb_build_object('assignee', new.assignee_id));
    if new.assignment_status = 'declined' then
      perform public.notify_leads(new.circle_id, 'task_declined', v_link);
    elsif new.assignment_status = 'pending' then
      perform public.notify(new.assignee_id, new.circle_id, 'task_request', v_link);
    end if;
  end if;

  if new.status is distinct from old.status then
    insert into public.task_events (task_id, circle_id, actor_id, event_type, detail)
    values (new.id, new.circle_id, auth.uid(),
            case new.status when 'done' then 'completed' when 'cancelled' then 'cancelled' else 'reopened' end,
            case when new.completion_note is not null and new.status = 'done'
                 then jsonb_build_object('has_note', true) else '{}'::jsonb end);
  end if;

  if new.title is distinct from old.title then v_changed := v_changed || 'title'; end if;
  if new.description is distinct from old.description then v_changed := v_changed || 'description'; end if;
  if new.due_at is distinct from old.due_at then v_changed := v_changed || 'due date'; end if;
  if new.location is distinct from old.location then v_changed := v_changed || 'location'; end if;
  if new.category is distinct from old.category then v_changed := v_changed || 'category'; end if;
  if new.recurrence is distinct from old.recurrence then v_changed := v_changed || 'repeat'; end if;
  if new.visibility is distinct from old.visibility then v_changed := v_changed || 'visibility'; end if;
  if cardinality(v_changed) > 0 then
    insert into public.task_events (task_id, circle_id, actor_id, event_type, detail)
    values (new.id, new.circle_id, auth.uid(), 'edited', jsonb_build_object('fields', to_jsonb(v_changed)));
  end if;
  return new;
end; $$;
create trigger tasks_after_write after insert or update on public.tasks
  for each row execute function public.tasks_after_write();

create or replace function public.appointments_after_write()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_link text := '/circles/' || new.circle_id || '/appointments#appt-' || new.id;
begin
  if new.companion_status = 'pending'
     and (tg_op = 'INSERT' or new.companion_id is distinct from old.companion_id or old.companion_status <> 'pending') then
    perform public.notify(new.companion_id, new.circle_id, 'appointment_request', v_link);
  end if;
  if tg_op = 'UPDATE' and new.companion_status = 'declined' and old.companion_status <> 'declined' then
    perform public.notify_leads(new.circle_id, 'task_declined', v_link);
  end if;
  return new;
end; $$;
create trigger appointments_after_write after insert or update on public.appointments
  for each row execute function public.appointments_after_write();

create or replace function public.updates_after_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in select m.user_id, m.role from public.circle_members m
           where m.circle_id = new.circle_id and m.status = 'active' and m.user_id <> new.author_id
  loop
    -- Only notify people who are allowed to see the post.
    if (r.role = 'recipient')
       or ((new.visibility = 'circle' or r.role = 'coordinator') and exists (
            select 1 from public.recipient_permissions p
            where p.circle_id = new.circle_id and p.revoked_at is null
              and 'updates' = any (p.data_categories) and r.role = any (p.shared_with_roles))) then
      perform public.notify(r.user_id, new.circle_id, 'new_update', '/circles/' || new.circle_id || '/updates');
    end if;
  end loop;
  return new;
end; $$;
create trigger updates_after_insert after insert on public.updates
  for each row execute function public.updates_after_insert();

-- Audit important information changes (who changed what kind of record; never the content).
create or replace function public.audit_row_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_row record;
begin
  if tg_op = 'DELETE' then v_row := old; else v_row := new; end if;
  -- During a whole-circle deletion the parent row is already gone; skip per-row noise.
  if not exists (select 1 from public.care_circles c where c.id = v_row.circle_id) then
    return null;
  end if;
  perform public.write_audit(v_row.circle_id, lower(tg_op) || '_' || tg_argv[0], tg_argv[0], v_row.id::text, '{}'::jsonb);
  return null;
end; $$;
create trigger contacts_audit after insert or update or delete on public.contacts
  for each row execute function public.audit_row_change('contact');
create trigger info_audit after insert or update or delete on public.important_info
  for each row execute function public.audit_row_change('important_info');
create trigger appointments_audit after insert or delete on public.appointments
  for each row execute function public.audit_row_change('appointment');
create trigger tasks_audit after delete on public.tasks
  for each row execute function public.audit_row_change('task');

-- ---------------------------------------------------------------------------
-- Circle lifecycle
-- ---------------------------------------------------------------------------
create or replace function public.create_circle(
  p_name text, p_recipient_name text, p_setup_for text, p_scope_acknowledged boolean
) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
begin
  if v_uid is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  if not coalesce(p_scope_acknowledged, false) then
    raise exception 'Please confirm you understand what CareCircle is and is not for' using errcode = '23514';
  end if;
  perform public.hit_rate_limit('create_circle:' || v_uid, 5, interval '1 day');
  -- Free plan: one owned circle.
  if exists (select 1 from public.care_circles c where c.owner_id = v_uid) then
    raise exception 'The free plan includes one care circle' using errcode = 'P0001', hint = 'plan_limit';
  end if;

  insert into public.care_circles (name, owner_id, recipient_display_name, setup_for, scope_acknowledged_at)
  values (trim(p_name), v_uid, trim(p_recipient_name), p_setup_for, now())
  returning id into v_id;

  insert into public.circle_members (circle_id, user_id, role)
  values (v_id, v_uid, case when p_setup_for = 'self' then 'recipient'::public.circle_role else 'coordinator'::public.circle_role end);

  perform public.write_audit(v_id, 'circle_created', 'circle', v_id::text, jsonb_build_object('setup_for', p_setup_for));
  return v_id;
end;
$$;

create or replace function public.transfer_ownership(p_circle uuid, p_new_owner uuid)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if not public.is_owner(p_circle) then raise exception 'Only the circle owner can do this' using errcode = '42501'; end if;
  perform public.require_mfa();
  if not exists (select 1 from public.circle_members m where m.circle_id = p_circle and m.user_id = p_new_owner
                 and m.status = 'active' and m.role in ('recipient', 'coordinator')) then
    raise exception 'The new owner must be the care recipient or a coordinator in this circle' using errcode = '23514';
  end if;
  update public.care_circles set owner_id = p_new_owner where id = p_circle;
  perform public.write_audit(p_circle, 'ownership_transferred', 'user', p_new_owner::text, '{}'::jsonb);
  perform public.notify(p_new_owner, p_circle, 'circle_change', '/circles/' || p_circle || '/members');
end;
$$;

create or replace function public.delete_circle(p_circle uuid, p_confirm_name text)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare v_name text;
begin
  -- The owner or the care recipient may delete the whole circle.
  if not (public.is_owner(p_circle) or public.is_recipient(p_circle)) then
    raise exception 'Only the owner or the care recipient can delete this circle' using errcode = '42501';
  end if;
  perform public.require_mfa();
  select name into v_name from public.care_circles where id = p_circle;
  if p_confirm_name is distinct from v_name then
    raise exception 'The circle name you typed does not match' using errcode = '23514';
  end if;
  perform public.write_audit(p_circle, 'circle_deleted', 'circle', p_circle::text, '{}'::jsonb);
  delete from public.care_circles where id = p_circle;
end;
$$;

-- ---------------------------------------------------------------------------
-- Membership
-- ---------------------------------------------------------------------------
create or replace function public.leave_circle(p_circle uuid)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_others int;
begin
  if not public.is_member(p_circle) then raise exception 'You are not a member of this circle' using errcode = '42501'; end if;
  select count(*) into v_others from public.circle_members
   where circle_id = p_circle and status = 'active' and user_id <> v_uid;
  if public.is_owner(p_circle) and v_others > 0 then
    raise exception 'Please hand over ownership to another coordinator or the care recipient first, or delete the circle'
      using errcode = 'P0001', hint = 'transfer_required';
  end if;
  -- Leaving never requires two-step verification: it must always be easy to get out.
  update public.circle_members set status = 'left', ended_at = now()
   where circle_id = p_circle and user_id = v_uid and status = 'active';
  -- Release any task or appointment you were holding so nothing looks covered when it is not.
  update public.tasks set assignee_id = null, assignment_status = 'unassigned'
   where circle_id = p_circle and assignee_id = v_uid and status = 'open';
  update public.appointments set companion_id = null, companion_status = 'unassigned'
   where circle_id = p_circle and companion_id = v_uid;
  perform public.write_audit(p_circle, 'member_left', 'user', v_uid::text, '{}'::jsonb);
  if v_others = 0 then
    delete from public.care_circles where id = p_circle;
  else
    perform public.notify_leads(p_circle, 'circle_change', '/circles/' || p_circle || '/members');
  end if;
end;
$$;

create or replace function public.remove_member(p_member uuid)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  m public.circle_members;
  v_my_role public.circle_role;
  v_owner uuid;
begin
  select * into m from public.circle_members where id = p_member and status = 'active';
  if m.id is null then raise exception 'Member not found' using errcode = 'P0002'; end if;
  v_my_role := public.my_role(m.circle_id);
  select owner_id into v_owner from public.care_circles where id = m.circle_id;
  if m.user_id = auth.uid() then raise exception 'Use "leave circle" to remove yourself' using errcode = '23514'; end if;

  if v_my_role = 'recipient' then
    null; -- the care recipient may remove anyone
  elsif public.is_owner(m.circle_id) then
    if m.role = 'recipient' then
      raise exception 'The care recipient cannot be removed by someone else. They can leave the circle themselves.' using errcode = '42501';
    end if;
  elsif v_my_role = 'coordinator' then
    if m.role in ('recipient', 'coordinator') then
      raise exception 'Coordinators can only remove members and read-only helpers' using errcode = '42501';
    end if;
  else
    raise exception 'You do not have permission to remove members' using errcode = '42501';
  end if;
  perform public.require_mfa();

  update public.circle_members set status = 'removed', ended_at = now() where id = p_member;
  update public.tasks set assignee_id = null, assignment_status = 'unassigned'
   where circle_id = m.circle_id and assignee_id = m.user_id and status = 'open';
  update public.appointments set companion_id = null, companion_status = 'unassigned'
   where circle_id = m.circle_id and companion_id = m.user_id;
  -- If the care recipient removed the owner, ownership passes to the care recipient.
  if m.user_id = v_owner then
    update public.care_circles set owner_id = auth.uid() where id = m.circle_id;
    perform public.write_audit(m.circle_id, 'ownership_transferred', 'user', auth.uid()::text, jsonb_build_object('reason', 'owner_removed_by_recipient'));
  end if;
  perform public.write_audit(m.circle_id, 'member_removed', 'user', m.user_id::text, jsonb_build_object('role', m.role));
end;
$$;

create or replace function public.change_member_role(p_member uuid, p_role public.circle_role)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare m public.circle_members;
begin
  select * into m from public.circle_members where id = p_member and status = 'active';
  if m.id is null then raise exception 'Member not found' using errcode = 'P0002'; end if;
  if not (public.is_owner(m.circle_id) or public.is_recipient(m.circle_id)) then
    raise exception 'Only the owner or the care recipient can change roles' using errcode = '42501';
  end if;
  perform public.require_mfa();
  if m.role = 'recipient' or p_role = 'recipient' then
    raise exception 'The care recipient role cannot be given or taken away here' using errcode = '23514';
  end if;
  if m.user_id = (select owner_id from public.care_circles where id = m.circle_id) and p_role <> 'coordinator' then
    raise exception 'The owner must stay a coordinator. Transfer ownership first.' using errcode = '23514';
  end if;
  update public.circle_members set role = p_role where id = p_member;
  if p_role = 'readonly' then
    update public.tasks set assignee_id = null, assignment_status = 'unassigned'
     where circle_id = m.circle_id and assignee_id = m.user_id and status = 'open';
    update public.appointments set companion_id = null, companion_status = 'unassigned'
     where circle_id = m.circle_id and companion_id = m.user_id;
  end if;
  perform public.write_audit(m.circle_id, 'role_changed', 'user', m.user_id::text,
                             jsonb_build_object('from', m.role, 'to', p_role));
  perform public.notify(m.user_id, m.circle_id, 'circle_change', '/circles/' || m.circle_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- Invitations (token shown once to the inviter; only a SHA-256 hash is stored)
-- ---------------------------------------------------------------------------
create or replace function public.create_invitation(p_circle uuid, p_email text, p_role public.circle_role, p_valid_days int default 7)
returns table (invitation_id uuid, token text)
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_role public.circle_role := public.my_role(p_circle);
  v_token text := encode(extensions.gen_random_bytes(32), 'hex');
  v_email text := lower(trim(p_email));
  v_id uuid;
  v_count int;
begin
  if v_role is null or v_role not in ('recipient', 'coordinator') then
    raise exception 'Only the care recipient or a coordinator can invite people' using errcode = '42501';
  end if;
  perform public.require_mfa();
  perform public.hit_rate_limit('invite:' || p_circle, 20, interval '1 day');
  if p_valid_days is null or p_valid_days < 1 or p_valid_days > 14 then
    raise exception 'Invitations can last between 1 and 14 days' using errcode = '23514';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Please enter a valid email address' using errcode = '23514';
  end if;
  if p_role = 'coordinator' and not (public.is_owner(p_circle) or v_role = 'recipient') then
    raise exception 'Only the owner or the care recipient can invite a coordinator' using errcode = '42501';
  end if;
  if p_role = 'recipient' then
    if not public.is_owner(p_circle) then
      raise exception 'Only the owner can invite the care recipient' using errcode = '42501';
    end if;
    if exists (select 1 from public.circle_members where circle_id = p_circle and role = 'recipient' and status = 'active') then
      raise exception 'The care recipient has already joined this circle' using errcode = '23514';
    end if;
  end if;
  if exists (select 1 from public.circle_members m join auth.users u on u.id = m.user_id
             where m.circle_id = p_circle and m.status = 'active' and lower(u.email) = v_email) then
    raise exception 'That person is already in this circle' using errcode = '23514';
  end if;
  select count(*) into v_count from public.circle_members where circle_id = p_circle and status = 'active';
  select v_count + count(*) into v_count from public.invitations
   where circle_id = p_circle and status = 'pending' and expires_at > now();
  if v_count >= 6 and (select plan from public.care_circles where id = p_circle) = 'free' then
    raise exception 'The free plan allows up to 6 people in a circle (including pending invitations)' using errcode = 'P0001', hint = 'plan_limit';
  end if;
  -- Replace any older pending invitation for the same email.
  update public.invitations set status = 'revoked', revoked_at = now()
   where circle_id = p_circle and email = v_email and status = 'pending';

  insert into public.invitations (circle_id, email, role, token_hash, invited_by, expires_at)
  values (p_circle, v_email, p_role, encode(extensions.digest(v_token, 'sha256'), 'hex'), auth.uid(),
          now() + make_interval(days => p_valid_days))
  returning id into v_id;
  perform public.write_audit(p_circle, 'invitation_created', 'invitation', v_id::text,
                             jsonb_build_object('role', p_role, 'expires_in_days', p_valid_days));
  return query select v_id, v_token;
end;
$$;

create or replace function public.revoke_invitation(p_invitation uuid)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare i public.invitations;
begin
  select * into i from public.invitations where id = p_invitation;
  if i.id is null or not public.is_lead(i.circle_id) then
    raise exception 'Invitation not found' using errcode = 'P0002';
  end if;
  if i.status <> 'pending' then raise exception 'This invitation is no longer pending' using errcode = '23514'; end if;
  update public.invitations set status = 'revoked', revoked_at = now() where id = p_invitation;
  perform public.write_audit(i.circle_id, 'invitation_revoked', 'invitation', i.id::text, '{}'::jsonb);
end;
$$;

-- What an invitee may learn before accepting. Circle details are only revealed to the
-- signed-in account whose email the invitation was sent to.
create or replace function public.preview_invitation(p_token text)
returns table (state text, circle_name text, recipient_name text, role public.circle_role, inviter_name text, expires_at timestamptz)
language plpgsql volatile security definer set search_path = ''
as $$
declare
  i public.invitations;
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if auth.uid() is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  perform public.hit_rate_limit('invite_lookup:' || auth.uid(), 30, interval '1 hour');
  select * into i from public.invitations where token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex');
  if i.id is null then return query select 'not_found', null::text, null::text, null::public.circle_role, null::text, null::timestamptz; return; end if;
  if i.status = 'revoked' then return query select 'revoked', null::text, null::text, null::public.circle_role, null::text, null::timestamptz; return; end if;
  if i.status = 'accepted' then return query select 'used', null::text, null::text, null::public.circle_role, null::text, null::timestamptz; return; end if;
  if i.expires_at <= now() then return query select 'expired', null::text, null::text, null::public.circle_role, null::text, null::timestamptz; return; end if;
  if i.email <> v_email then return query select 'wrong_account', null::text, null::text, null::public.circle_role, null::text, null::timestamptz; return; end if;
  return query
    select 'valid', c.name, c.recipient_display_name, i.role, p.display_name, i.expires_at
    from public.care_circles c left join public.profiles p on p.id = i.invited_by
    where c.id = i.circle_id;
end;
$$;

create or replace function public.accept_invitation(p_token text)
returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  i public.invitations;
  v_uid uuid := auth.uid();
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if v_uid is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  perform public.hit_rate_limit('invite_accept:' || v_uid, 20, interval '1 hour');
  select * into i from public.invitations
   where token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex') for update;
  if i.id is null or i.status <> 'pending' or i.expires_at <= now() then
    raise exception 'This invitation is not valid. It may have expired or been withdrawn.' using errcode = 'P0002';
  end if;
  if i.email <> v_email then
    raise exception 'This invitation was sent to a different email address' using errcode = '42501';
  end if;
  if exists (select 1 from public.circle_members where circle_id = i.circle_id and user_id = v_uid and status = 'active') then
    raise exception 'You are already in this circle' using errcode = '23514';
  end if;
  if i.role = 'recipient' and exists (select 1 from public.circle_members where circle_id = i.circle_id and role = 'recipient' and status = 'active') then
    raise exception 'The care recipient has already joined this circle' using errcode = '23514';
  end if;
  insert into public.circle_members (circle_id, user_id, role) values (i.circle_id, v_uid, i.role);
  update public.invitations set status = 'accepted', accepted_by = v_uid, accepted_at = now() where id = i.id;
  perform public.write_audit(i.circle_id, 'invitation_accepted', 'invitation', i.id::text, jsonb_build_object('role', i.role));
  perform public.notify_leads(i.circle_id, 'circle_change', '/circles/' || i.circle_id || '/members');
  return i.circle_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Recipient-led permissions
-- ---------------------------------------------------------------------------
create or replace function public.record_permission(
  p_circle uuid, p_purpose text, p_categories public.data_category[], p_roles public.circle_role[],
  p_basis public.consent_basis, p_review_by date, p_attested boolean, p_notes text default null
) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_role public.circle_role := public.my_role(p_circle);
  v_recipient_joined boolean;
  v_id uuid;
begin
  if v_role is null then raise exception 'Not a member of this circle' using errcode = '42501'; end if;
  v_recipient_joined := exists (select 1 from public.circle_members
                                where circle_id = p_circle and role = 'recipient' and status = 'active');
  if v_role = 'recipient' then
    if p_basis <> 'recipient_in_app' then
      raise exception 'Invalid basis' using errcode = '23514';
    end if;
  elsif public.is_owner(p_circle) then
    if v_recipient_joined then
      raise exception 'The care recipient has their own account in this circle, so only they can grant new sharing permissions' using errcode = '42501';
    end if;
    if p_basis = 'recipient_in_app' then
      raise exception 'Choose how the care recipient gave their agreement' using errcode = '23514';
    end if;
    if not coalesce(p_attested, false) then
      raise exception 'Please confirm the statement about the care recipient''s agreement' using errcode = '23514';
    end if;
  else
    raise exception 'Only the care recipient (or the owner, when the care recipient has no account) can grant sharing permissions' using errcode = '42501';
  end if;
  perform public.require_mfa();
  if p_review_by is null or p_review_by <= current_date or p_review_by > current_date + 366 then
    raise exception 'Choose a review date within the next 12 months' using errcode = '23514';
  end if;
  if 'recipient' = any (p_roles) then
    raise exception 'The care recipient always sees their own circle' using errcode = '23514';
  end if;
  insert into public.recipient_permissions (circle_id, purpose, data_categories, shared_with_roles, basis, granted_by, review_by, notes)
  values (p_circle, trim(p_purpose), p_categories, p_roles, p_basis, auth.uid(), p_review_by, nullif(trim(p_notes), ''))
  returning id into v_id;
  perform public.write_audit(p_circle, 'permission_granted', 'permission', v_id::text,
    jsonb_build_object('categories', p_categories, 'roles', p_roles, 'basis', p_basis, 'review_by', p_review_by));
  perform public.notify_leads(p_circle, 'consent_change', '/circles/' || p_circle || '/consent');
  return v_id;
end;
$$;

create or replace function public.revoke_permission(p_permission uuid)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare p public.recipient_permissions;
begin
  select * into p from public.recipient_permissions where id = p_permission;
  if p.id is null or not public.is_member(p.circle_id) then raise exception 'Permission not found' using errcode = 'P0002'; end if;
  -- Narrowing sharing must always be easy: recipient or owner, no two-step check.
  if not (public.is_recipient(p.circle_id) or public.is_owner(p.circle_id)) then
    raise exception 'Only the care recipient or the owner can withdraw a permission' using errcode = '42501';
  end if;
  if p.revoked_at is not null then raise exception 'Already withdrawn' using errcode = '23514'; end if;
  update public.recipient_permissions set revoked_at = now(), revoked_by = auth.uid() where id = p_permission;
  perform public.write_audit(p.circle_id, 'permission_revoked', 'permission', p.id::text, '{}'::jsonb);
  perform public.notify_leads(p.circle_id, 'consent_change', '/circles/' || p.circle_id || '/consent');
end;
$$;

-- ---------------------------------------------------------------------------
-- Tasks and appointments: member actions
-- ---------------------------------------------------------------------------
create or replace function public.respond_to_task(p_task uuid, p_accept boolean)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare t public.tasks;
begin
  select * into t from public.tasks where id = p_task;
  if t.id is null or t.assignee_id is distinct from auth.uid() or not public.can_view(t.circle_id, 'tasks') then
    raise exception 'Task not found' using errcode = 'P0002';
  end if;
  if t.status <> 'open' then raise exception 'This task is no longer open' using errcode = '23514'; end if;
  update public.tasks set assignment_status = case when p_accept then 'accepted'::public.assignment_status else 'declined'::public.assignment_status end
   where id = p_task;
end;
$$;

create or replace function public.volunteer_for_task(p_task uuid)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare t public.tasks;
begin
  select * into t from public.tasks where id = p_task;
  if t.id is null or not public.can_see_row(t.circle_id, 'tasks', t.visibility) then
    raise exception 'Task not found' using errcode = 'P0002';
  end if;
  if not public.is_helper(t.circle_id) then raise exception 'Read-only helpers cannot take on tasks' using errcode = '42501'; end if;
  if t.status <> 'open' then raise exception 'This task is no longer open' using errcode = '23514'; end if;
  if t.assignee_id is not null and t.assignment_status <> 'declined' and t.assignee_id <> auth.uid() then
    raise exception 'Someone else has already been asked to do this' using errcode = '23514';
  end if;
  update public.tasks set assignee_id = auth.uid(), assignment_status = 'accepted' where id = p_task;
end;
$$;

create or replace function public.next_occurrence(p_due timestamptz, p_rec public.recurrence)
returns timestamptz language sql immutable set search_path = '' as $$
  select case p_rec
    when 'daily' then p_due + interval '1 day'
    when 'weekly' then p_due + interval '7 days'
    when 'fortnightly' then p_due + interval '14 days'
    when 'monthly' then p_due + interval '1 month'
    else null end
$$;

create or replace function public.complete_task(p_task uuid, p_note text default null)
returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  t public.tasks;
  v_next uuid;
begin
  select * into t from public.tasks where id = p_task for update;
  if t.id is null or not public.can_view(t.circle_id, 'tasks') then raise exception 'Task not found' using errcode = 'P0002'; end if;
  if not (t.assignee_id = auth.uid() or public.can_edit(t.circle_id, 'tasks')) then
    raise exception 'Only the person doing this task or a coordinator can mark it done' using errcode = '42501';
  end if;
  if t.status <> 'open' then raise exception 'This task is already closed' using errcode = '23514'; end if;
  update public.tasks set status = 'done', completed_at = now(), completed_by = auth.uid(),
         completion_note = nullif(left(trim(p_note), 500), '')
   where id = p_task;
  if t.recurrence <> 'none' and t.due_at is not null then
    -- The next occurrence goes back to the same person as a *request*: it is not covered until they accept.
    insert into public.tasks (circle_id, title, category, description, location, due_at, assignee_id,
                              assignment_status, recurrence, series_id, visibility, created_by)
    values (t.circle_id, t.title, t.category, t.description, t.location,
            public.next_occurrence(t.due_at, t.recurrence), t.assignee_id,
            case when t.assignee_id is null then 'unassigned'::public.assignment_status else 'pending'::public.assignment_status end,
            t.recurrence, t.series_id, t.visibility, t.created_by)
    returning id into v_next;
  end if;
  return v_next;
end;
$$;

create or replace function public.respond_to_appointment(p_appt uuid, p_accept boolean)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare a public.appointments;
begin
  select * into a from public.appointments where id = p_appt;
  if a.id is null or a.companion_id is distinct from auth.uid() or not public.can_view(a.circle_id, 'appointments') then
    raise exception 'Appointment not found' using errcode = 'P0002';
  end if;
  update public.appointments
     set companion_status = case when p_accept then 'accepted'::public.assignment_status else 'declined'::public.assignment_status end
   where id = p_appt;
end;
$$;

create or replace function public.volunteer_for_appointment(p_appt uuid)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare a public.appointments;
begin
  select * into a from public.appointments where id = p_appt;
  if a.id is null or not public.can_see_row(a.circle_id, 'appointments', a.visibility) then
    raise exception 'Appointment not found' using errcode = 'P0002';
  end if;
  if not public.is_helper(a.circle_id) then raise exception 'Read-only helpers cannot take this on' using errcode = '42501'; end if;
  if a.companion_id is not null and a.companion_status <> 'declined' and a.companion_id <> auth.uid() then
    raise exception 'Someone else has already been asked' using errcode = '23514';
  end if;
  update public.appointments set companion_id = auth.uid(), companion_status = 'accepted' where id = p_appt;
end;
$$;

-- Neutral reminder to leads about tasks with nobody covering them (due within 48h or overdue).
create or replace function public.escalate_unassigned_tasks(p_circle uuid)
returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare v_count int;
begin
  if auth.uid() is not null and not public.is_member(p_circle) then
    raise exception 'Not a member of this circle' using errcode = '42501';
  end if;
  with due as (
    update public.tasks set escalated_at = now()
     where circle_id = p_circle and status = 'open' and escalated_at is null
       and assignment_status in ('unassigned', 'declined', 'pending')
       and due_at is not null and due_at < now() + interval '48 hours'
    returning id)
  select count(*) into v_count from due;
  if v_count > 0 then
    perform public.notify_leads(p_circle, 'unassigned_tasks', '/circles/' || p_circle || '/tasks?filter=uncovered');
  end if;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- Updates and comments: authors edit/delete their own
-- ---------------------------------------------------------------------------
create or replace function public.edit_update(p_update uuid, p_body text)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare u public.updates;
begin
  select * into u from public.updates where id = p_update;
  if u.id is null or u.author_id is distinct from auth.uid() or not public.is_member(u.circle_id) then
    raise exception 'Update not found' using errcode = 'P0002';
  end if;
  if u.deleted_at is not null then raise exception 'This update was deleted' using errcode = '23514'; end if;
  if char_length(trim(coalesce(p_body, ''))) not between 1 and 2000 then
    raise exception 'Updates must be between 1 and 2000 characters' using errcode = '23514';
  end if;
  update public.updates set body = trim(p_body), edited_at = now() where id = p_update;
end;
$$;

create or replace function public.delete_update(p_update uuid)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare u public.updates;
begin
  select * into u from public.updates where id = p_update;
  if u.id is null or u.author_id is distinct from auth.uid() then
    raise exception 'Update not found' using errcode = 'P0002';
  end if;
  -- Content is erased; a tombstone row keeps the conversation structure and audit trail.
  update public.updates set body = null, deleted_at = now() where id = p_update;
  perform public.write_audit(u.circle_id, 'update_deleted', 'update', u.id::text, '{}'::jsonb);
end;
$$;

create or replace function public.delete_comment(p_comment uuid)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare c public.update_comments;
begin
  select * into c from public.update_comments where id = p_comment;
  if c.id is null or c.author_id is distinct from auth.uid() then
    raise exception 'Comment not found' using errcode = 'P0002';
  end if;
  update public.update_comments set body = null, deleted_at = now() where id = p_comment;
end;
$$;

-- ---------------------------------------------------------------------------
-- Access logging for sensitive areas (deduplicated to one entry per hour)
-- ---------------------------------------------------------------------------
create or replace function public.log_view(p_circle uuid, p_area text)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if p_area not in ('contacts', 'important_info', 'consent', 'access_history', 'members') then
    raise exception 'Unknown area' using errcode = '23514';
  end if;
  if not public.is_member(p_circle) then return; end if;
  if exists (select 1 from public.audit_events
             where circle_id = p_circle and actor_id = auth.uid() and action = 'viewed'
               and target_type = p_area and created_at > now() - interval '1 hour') then
    return;
  end if;
  perform public.write_audit(p_circle, 'viewed', p_area, null, '{}'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------------
-- Support, export, deletion, admin health
-- ---------------------------------------------------------------------------
create or replace function public.create_support_case(p_category text, p_message text)
returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  perform public.hit_rate_limit('support:' || auth.uid(), 5, interval '1 day');
  insert into public.support_cases (user_id, category, message)
  values (auth.uid(), p_category, trim(p_message)) returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.export_my_data()
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_result jsonb;
begin
  if v_uid is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  perform public.hit_rate_limit('export_me:' || v_uid, 10, interval '1 day');
  select jsonb_build_object(
    'exported_at', now(),
    'notice', 'Personal data CareCircle holds about your account. Circle-wide data can be exported separately by the owner or care recipient.',
    'account', (select jsonb_build_object('id', u.id, 'email', u.email, 'created_at', u.created_at) from auth.users u where u.id = v_uid),
    'profile', (select to_jsonb(p) from public.profiles p where p.id = v_uid),
    'notification_preferences', (select to_jsonb(n) from public.notification_prefs n where n.user_id = v_uid),
    'memberships', coalesce((select jsonb_agg(jsonb_build_object('circle_id', m.circle_id, 'role', m.role, 'status', m.status,
                                       'joined_at', m.joined_at, 'ended_at', m.ended_at))
                             from public.circle_members m where m.user_id = v_uid), '[]'::jsonb),
    'tasks_assigned_to_me', coalesce((select jsonb_agg(to_jsonb(t)) from public.tasks t where t.assignee_id = v_uid), '[]'::jsonb),
    'updates_i_wrote', coalesce((select jsonb_agg(to_jsonb(u)) from public.updates u where u.author_id = v_uid), '[]'::jsonb),
    'comments_i_wrote', coalesce((select jsonb_agg(to_jsonb(c)) from public.update_comments c where c.author_id = v_uid), '[]'::jsonb),
    'my_availability', coalesce((select jsonb_agg(to_jsonb(a)) from public.availability a where a.user_id = v_uid), '[]'::jsonb),
    'notifications', coalesce((select jsonb_agg(to_jsonb(n)) from public.notifications n where n.user_id = v_uid), '[]'::jsonb),
    'support_requests', coalesce((select jsonb_agg(to_jsonb(s)) from public.support_cases s where s.user_id = v_uid), '[]'::jsonb),
    'my_activity_log', coalesce((select jsonb_agg(jsonb_build_object('action', a.action, 'target_type', a.target_type, 'created_at', a.created_at))
                                 from public.audit_events a where a.actor_id = v_uid), '[]'::jsonb)
  ) into v_result;
  perform public.write_audit(null, 'personal_data_exported', 'user', v_uid::text, '{}'::jsonb);
  return v_result;
end;
$$;

create or replace function public.export_circle(p_circle uuid)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare v_result jsonb;
begin
  if not (public.is_owner(p_circle) or public.is_recipient(p_circle)) then
    raise exception 'Only the owner or the care recipient can export the whole circle' using errcode = '42501';
  end if;
  perform public.require_mfa();
  perform public.hit_rate_limit('export_circle:' || p_circle, 10, interval '1 day');
  select jsonb_build_object(
    'exported_at', now(),
    'circle', (select to_jsonb(c) from public.care_circles c where c.id = p_circle),
    'members', coalesce((select jsonb_agg(jsonb_build_object('display_name', p.display_name, 'role', m.role, 'status', m.status,
                                    'joined_at', m.joined_at, 'ended_at', m.ended_at))
                         from public.circle_members m join public.profiles p on p.id = m.user_id
                         where m.circle_id = p_circle), '[]'::jsonb),
    'permissions', coalesce((select jsonb_agg(to_jsonb(x)) from public.recipient_permissions x where x.circle_id = p_circle), '[]'::jsonb),
    'tasks', coalesce((select jsonb_agg(to_jsonb(x)) from public.tasks x where x.circle_id = p_circle), '[]'::jsonb),
    'task_events', coalesce((select jsonb_agg(to_jsonb(x)) from public.task_events x where x.circle_id = p_circle), '[]'::jsonb),
    'appointments', coalesce((select jsonb_agg(to_jsonb(x)) from public.appointments x where x.circle_id = p_circle), '[]'::jsonb),
    'updates', coalesce((select jsonb_agg(to_jsonb(x)) from public.updates x where x.circle_id = p_circle), '[]'::jsonb),
    'comments', coalesce((select jsonb_agg(to_jsonb(x)) from public.update_comments x where x.circle_id = p_circle), '[]'::jsonb),
    'contacts', coalesce((select jsonb_agg(to_jsonb(x)) from public.contacts x where x.circle_id = p_circle), '[]'::jsonb),
    'important_info', coalesce((select jsonb_agg(to_jsonb(x)) from public.important_info x where x.circle_id = p_circle), '[]'::jsonb),
    'availability', coalesce((select jsonb_agg(to_jsonb(x)) from public.availability x where x.circle_id = p_circle), '[]'::jsonb),
    'access_history', coalesce((select jsonb_agg(to_jsonb(x)) from public.audit_events x where x.circle_id = p_circle), '[]'::jsonb)
  ) into v_result;
  perform public.write_audit(p_circle, 'circle_exported', 'circle', p_circle::text, '{}'::jsonb);
  return v_result;
end;
$$;

-- Called with the user's own session immediately before the server deletes the auth user.
-- Fails if the user owns a circle that still has other people in it.
create or replace function public.prepare_account_deletion()
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  r record;
begin
  if v_uid is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  if exists (
    select 1 from public.care_circles c
    where c.owner_id = v_uid
      and exists (select 1 from public.circle_members m where m.circle_id = c.id and m.status = 'active' and m.user_id <> v_uid)
  ) then
    raise exception 'You own a circle that other people still use. Hand over ownership or delete that circle first.'
      using errcode = 'P0001', hint = 'transfer_required';
  end if;
  -- Erase content you wrote (tombstones keep thread structure).
  update public.updates set body = null, deleted_at = coalesce(deleted_at, now()) where author_id = v_uid;
  update public.update_comments set body = null, deleted_at = coalesce(deleted_at, now()) where author_id = v_uid;
  for r in select circle_id from public.circle_members where user_id = v_uid and status = 'active' loop
    update public.tasks set assignee_id = null, assignment_status = 'unassigned'
     where circle_id = r.circle_id and assignee_id = v_uid and status = 'open';
    update public.appointments set companion_id = null, companion_status = 'unassigned'
     where circle_id = r.circle_id and companion_id = v_uid;
    perform public.write_audit(r.circle_id, 'member_deleted_account', 'user', v_uid::text, '{}'::jsonb);
  end loop;
  delete from public.care_circles where owner_id = v_uid;
end;
$$;

create or replace function public.is_platform_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.platform_admins where user_id = auth.uid())
$$;

-- Aggregate service health only. No circle content is ever returned.
create or replace function public.admin_service_health()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_platform_admin() then raise exception 'Not authorised' using errcode = '42501'; end if;
  return jsonb_build_object(
    'checked_at', now(),
    'database', 'ok',
    'circles', (select count(*) from public.care_circles),
    'active_memberships', (select count(*) from public.circle_members where status = 'active'),
    'pending_invitations', (select count(*) from public.invitations where status = 'pending' and expires_at > now()),
    'expired_unaccepted_invitations', (select count(*) from public.invitations where status = 'pending' and expires_at <= now()),
    'open_support_cases', (select count(*) from public.support_cases where status <> 'closed'),
    'safety_signposting_cases_open', (select count(*) from public.support_cases where status <> 'closed' and category = 'safety_signposting'),
    'permissions_past_review', (select count(*) from public.recipient_permissions where revoked_at is null and review_by < current_date),
    'notifications_last_24h', (select count(*) from public.notifications where created_at > now() - interval '1 day'),
    'mfa_required_for_coordinators', (select mfa_required_for_coordinators from public.app_settings)
  );
end;
$$;

create or replace function public.admin_list_support_cases()
returns setof public.support_cases
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_platform_admin() then raise exception 'Not authorised' using errcode = '42501'; end if;
  return query select * from public.support_cases order by created_at desc limit 200;
end;
$$;

create or replace function public.admin_set_support_status(p_case uuid, p_status text)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if not public.is_platform_admin() then raise exception 'Not authorised' using errcode = '42501'; end if;
  update public.support_cases set status = p_status where id = p_case;
  perform public.write_audit(null, 'support_case_status', 'support_case', p_case::text, jsonb_build_object('status', p_status));
end;
$$;

-- ---------------------------------------------------------------------------
-- Function privileges: internal helpers are not callable by clients.
-- ---------------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon;
revoke execute on function public.notify(uuid, uuid, text, text) from authenticated;
revoke execute on function public.notify_leads(uuid, text, text) from authenticated;
revoke execute on function public.write_audit(uuid, text, text, text, jsonb) from authenticated;
revoke execute on function public.hit_rate_limit(text, int, interval) from authenticated;
revoke execute on function public.enforce_assignment(uuid, uuid, uuid, public.assignment_status, public.assignment_status, boolean) from authenticated;
revoke execute on function public.handle_new_user() from authenticated;
alter default privileges in schema public revoke execute on functions from public, anon;
