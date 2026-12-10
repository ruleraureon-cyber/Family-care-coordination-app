-- CareCircle core schema
-- Non-clinical family coordination. There is deliberately NO field for diagnosis,
-- medication, symptoms or clinical notes anywhere in this schema.
--
-- Security model:
--   * Every table has RLS enabled. Nothing is readable without an explicit policy.
--   * Membership + role + recipient-led permission records decide what a user can see.
--   * Privileged state changes go through SECURITY DEFINER functions that re-check
--     authorisation themselves; UI hiding is never relied on.
--   * Audit and notification rows are only ever written by triggers/functions.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Enumerations
-- ---------------------------------------------------------------------------
create type public.circle_role as enum ('recipient', 'coordinator', 'member', 'readonly');
create type public.member_status as enum ('active', 'left', 'removed');
create type public.invite_status as enum ('pending', 'accepted', 'revoked');
create type public.data_category as enum ('tasks', 'appointments', 'updates', 'contacts', 'important_info');
create type public.consent_basis as enum (
  'recipient_in_app',          -- the care recipient granted it themselves while signed in
  'recipient_agreed_in_person',-- the owner records that the recipient told them they agree
  'legal_authority_stated'     -- the owner states they hold relevant legal authority (NOT verified by the app)
);
create type public.visibility as enum ('circle', 'coordinators');
create type public.assignment_status as enum ('unassigned', 'pending', 'accepted', 'declined');
create type public.task_status as enum ('open', 'done', 'cancelled');
create type public.task_category as enum ('shopping', 'transport', 'household', 'appointment_support', 'social', 'admin', 'other');
create type public.recurrence as enum ('none', 'daily', 'weekly', 'fortnightly', 'monthly');
create type public.info_kind as enum ('preferred_contact', 'access_note', 'document_reference', 'other');

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.platform_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.app_settings (
  id boolean primary key default true check (id),
  mfa_required_for_coordinators boolean not null default false,
  updated_at timestamptz not null default now()
);
insert into public.app_settings (id) values (true);

create table public.care_circles (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  owner_id uuid not null references auth.users (id),
  recipient_display_name text not null check (char_length(recipient_display_name) between 1 and 80),
  setup_for text not null check (setup_for in ('self', 'someone_else')),
  scope_acknowledged_at timestamptz not null,
  plan text not null default 'free' check (plan in ('free', 'plus')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.circle_members (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.care_circles (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.circle_role not null,
  status public.member_status not null default 'active',
  joined_at timestamptz not null default now(),
  ended_at timestamptz
);
create unique index circle_members_one_active on public.circle_members (circle_id, user_id) where status = 'active';
create unique index circle_members_one_recipient on public.circle_members (circle_id) where status = 'active' and role = 'recipient';
create index circle_members_user on public.circle_members (user_id) where status = 'active';

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.care_circles (id) on delete cascade,
  email text not null check (email = lower(email) and char_length(email) between 3 and 254),
  role public.circle_role not null,
  token_hash text not null unique,
  invited_by uuid references auth.users (id) on delete set null,
  expires_at timestamptz not null,
  status public.invite_status not null default 'pending',
  accepted_by uuid references auth.users (id) on delete set null,
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index invitations_circle on public.invitations (circle_id);

create table public.recipient_permissions (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.care_circles (id) on delete cascade,
  purpose text not null check (char_length(purpose) between 3 and 300),
  data_categories public.data_category[] not null check (cardinality(data_categories) > 0),
  shared_with_roles public.circle_role[] not null check (cardinality(shared_with_roles) > 0),
  basis public.consent_basis not null,
  granted_by uuid references auth.users (id) on delete set null,
  granted_at timestamptz not null default now(),
  review_by date not null,
  notes text check (char_length(notes) <= 500),
  revoked_at timestamptz,
  revoked_by uuid references auth.users (id) on delete set null
);
create index recipient_permissions_circle on public.recipient_permissions (circle_id) where revoked_at is null;

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.care_circles (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  category public.task_category not null default 'other',
  description text check (char_length(description) <= 1000),
  location text check (char_length(location) <= 200),
  due_at timestamptz,
  assignee_id uuid references auth.users (id) on delete set null,
  assignment_status public.assignment_status not null default 'unassigned',
  status public.task_status not null default 'open',
  recurrence public.recurrence not null default 'none',
  series_id uuid,
  visibility public.visibility not null default 'circle',
  completed_at timestamptz,
  completed_by uuid references auth.users (id) on delete set null,
  completion_note text check (char_length(completion_note) <= 500),
  escalated_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint assignee_matches_status check (
    (assignee_id is null and assignment_status = 'unassigned')
    or (assignee_id is not null and assignment_status <> 'unassigned')
  )
);
create index tasks_circle_due on public.tasks (circle_id, due_at);

create table public.task_events (
  id bigint generated always as identity primary key,
  task_id uuid not null references public.tasks (id) on delete cascade,
  circle_id uuid not null references public.care_circles (id) on delete cascade,
  actor_id uuid references auth.users (id) on delete set null,
  event_type text not null,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index task_events_task on public.task_events (task_id, created_at);

create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.care_circles (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  starts_at timestamptz not null,
  ends_at timestamptz,
  location text check (char_length(location) <= 200),
  official_contact_phone text check (char_length(official_contact_phone) <= 40),
  transport_needed boolean not null default false,
  transport_notes text check (char_length(transport_notes) <= 300),
  companion_id uuid references auth.users (id) on delete set null,
  companion_status public.assignment_status not null default 'unassigned',
  organisational_notes text check (char_length(organisational_notes) <= 500),
  visibility public.visibility not null default 'circle',
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ends_after_start check (ends_at is null or ends_at > starts_at),
  constraint companion_matches_status check (
    (companion_id is null and companion_status = 'unassigned')
    or (companion_id is not null and companion_status <> 'unassigned')
  )
);
create index appointments_circle_start on public.appointments (circle_id, starts_at);

create table public.updates (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.care_circles (id) on delete cascade,
  author_id uuid references auth.users (id) on delete set null,
  body text check (char_length(body) <= 2000),
  visibility public.visibility not null default 'circle',
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  deleted_at timestamptz,
  constraint body_present check (deleted_at is not null or char_length(body) >= 1)
);
create index updates_circle on public.updates (circle_id, created_at desc);

create table public.update_comments (
  id uuid primary key default gen_random_uuid(),
  update_id uuid not null references public.updates (id) on delete cascade,
  circle_id uuid not null references public.care_circles (id) on delete cascade,
  author_id uuid references auth.users (id) on delete set null,
  body text check (char_length(body) <= 1000),
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint comment_body_present check (deleted_at is not null or char_length(body) >= 1)
);

create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.care_circles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  relationship text check (char_length(relationship) <= 120),
  phone text check (char_length(phone) <= 40),
  email text check (char_length(email) <= 254),
  notes text check (char_length(notes) <= 300),
  is_emergency_contact boolean not null default false,
  visibility public.visibility not null default 'circle',
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.important_info (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.care_circles (id) on delete cascade,
  kind public.info_kind not null,
  label text not null check (char_length(label) between 1 and 120),
  body text check (char_length(body) <= 500),
  is_done boolean not null default false,
  visibility public.visibility not null default 'coordinators',
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.availability (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.care_circles (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  is_available boolean not null,
  note text check (char_length(note) <= 120),
  created_at timestamptz not null default now(),
  unique (circle_id, user_id, day)
);

create table public.notification_prefs (
  user_id uuid primary key references auth.users (id) on delete cascade,
  discreet boolean not null default true,
  notify_task_requests boolean not null default true,
  notify_updates boolean not null default true,
  notify_circle_changes boolean not null default true,
  updated_at timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  circle_id uuid references public.care_circles (id) on delete cascade,
  kind text not null,
  -- Text is generated server-side and never contains task, appointment or update content.
  message text not null check (char_length(message) <= 200),
  link text check (link is null or link like '/%'),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user on public.notifications (user_id, created_at desc);

create table public.audit_events (
  id bigint generated always as identity primary key,
  circle_id uuid references public.care_circles (id) on delete set null,
  circle_ref uuid, -- keeps the id after a circle is deleted, for accountability
  actor_id uuid references auth.users (id) on delete set null,
  action text not null,
  target_type text,
  target_id text,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_events_circle on public.audit_events (circle_id, created_at desc);
create index audit_events_actor on public.audit_events (actor_id, created_at desc);

create table public.support_cases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  category text not null check (category in ('account', 'access', 'privacy', 'safety_signposting', 'other')),
  message text not null check (char_length(message) between 5 and 1000),
  status text not null default 'open' check (status in ('open', 'in_progress', 'closed')),
  created_at timestamptz not null default now()
);

create table public.rate_limits (
  key text not null,
  window_start timestamptz not null,
  hits int not null default 0,
  primary key (key, window_start)
);

-- ---------------------------------------------------------------------------
-- Enable RLS everywhere. Tables with no policy are inaccessible to clients.
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.platform_admins enable row level security;
alter table public.app_settings enable row level security;
alter table public.care_circles enable row level security;
alter table public.circle_members enable row level security;
alter table public.invitations enable row level security;
alter table public.recipient_permissions enable row level security;
alter table public.tasks enable row level security;
alter table public.task_events enable row level security;
alter table public.appointments enable row level security;
alter table public.updates enable row level security;
alter table public.update_comments enable row level security;
alter table public.contacts enable row level security;
alter table public.important_info enable row level security;
alter table public.availability enable row level security;
alter table public.notification_prefs enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_events enable row level security;
alter table public.support_cases enable row level security;
alter table public.rate_limits enable row level security;

-- Clients never get table-level DML on audit/notification/event/invite tables.
revoke all on public.audit_events, public.task_events, public.rate_limits, public.platform_admins, public.app_settings from anon, authenticated;
revoke insert, update, delete on public.notifications, public.invitations, public.recipient_permissions, public.circle_members, public.care_circles from anon, authenticated;
revoke all on all tables in schema public from anon;
grant update (read_at) on public.notifications to authenticated;
grant delete on public.notifications to authenticated;
grant update (name, recipient_display_name) on public.care_circles to authenticated;
grant select on public.audit_events, public.task_events to authenticated;
