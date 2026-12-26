-- =============================================================================
-- Silambam Attendance Management System — Supabase PostgreSQL Schema & RLS
-- Run this entire script in the Supabase SQL Editor (Project -> SQL Editor).
-- =============================================================================

create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. TABLES
-- -----------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (char_length(trim(full_name)) >= 2),
  email text not null unique,
  phone text not null default '',
  role text not null default 'staff' check (role in ('admin', 'staff')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create sequence if not exists public.student_code_seq start 1;

create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  student_code text not null unique,
  full_name text not null check (char_length(trim(full_name)) >= 2),
  parent_name text not null check (char_length(trim(parent_name)) >= 2),
  contact_number text not null check (char_length(trim(contact_number)) >= 7),
  age integer not null check (age >= 3 and age <= 100),
  gender text not null check (gender in ('Male', 'Female', 'Other')),
  joining_date date not null default current_date,
  address text not null default '' check (char_length(trim(address)) <= 300),
  status text not null default 'Active' check (status in ('Active', 'Inactive')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.attendance (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete restrict,
  attendance_date date not null,
  status text not null check (status in ('Present', 'Absent')),
  marked_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint attendance_student_date_unique unique (student_id, attendance_date)
);

create table if not exists public.academy_settings (
  id integer primary key default 1 check (id = 1),
  academy_name text not null default 'Silambam Academy',
  branch_name text not null default 'Main Training Ground',
  session_timing text not null default '6:00 AM - 7:30 AM & 5:30 PM - 7:00 PM',
  contact_phone text not null default '',
  contact_email text not null default '',
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.academy_settings (id)
values (1)
on conflict (id) do nothing;

-- -----------------------------------------------------------------------------
-- 2. INDEXES
-- -----------------------------------------------------------------------------

create index if not exists idx_profiles_role_active on public.profiles (role, is_active);
create index if not exists idx_students_status on public.students (status);
create index if not exists idx_students_full_name on public.students (full_name);
create index if not exists idx_attendance_date on public.attendance (attendance_date desc);
create index if not exists idx_attendance_student_date on public.attendance (student_id, attendance_date desc);
create index if not exists idx_attendance_marked_by on public.attendance (marked_by);

-- -----------------------------------------------------------------------------
-- 3. FUNCTIONS & TRIGGERS
-- -----------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_students_updated_at on public.students;
create trigger trg_students_updated_at
  before update on public.students
  for each row execute function public.set_updated_at();

drop trigger if exists trg_attendance_updated_at on public.attendance;
create trigger trg_attendance_updated_at
  before update on public.attendance
  for each row execute function public.set_updated_at();

drop trigger if exists trg_academy_settings_updated_at on public.academy_settings;
create trigger trg_academy_settings_updated_at
  before update on public.academy_settings
  for each row execute function public.set_updated_at();

-- Automatically generate Student ID (e.g. SLM-0001) on insert
create or replace function public.assign_student_code()
returns trigger
language plpgsql
as $$
declare
  next_val bigint;
begin
  if new.student_code is null or trim(new.student_code) = '' then
    next_val := nextval('public.student_code_seq');
    new.student_code := 'SLM-' || lpad(next_val::text, 4, '0');
  end if;
  return new;
end;
$$;

drop trigger if exists trg_students_assign_code on public.students;
create trigger trg_students_assign_code
  before insert on public.students
  for each row execute function public.assign_student_code();

-- Automatically create profile when a new auth user is inserted
-- Role defaults to 'staff' unless set in raw_app_meta_data (service_role only).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  assigned_role text;
begin
  assigned_role := coalesce(new.raw_app_meta_data->>'role', 'staff');
  if assigned_role not in ('admin', 'staff') then
    assigned_role := 'staff';
  end if;

  insert into public.profiles (id, full_name, email, phone, role, is_active)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'), ''), split_part(new.email, '@', 1)),
    new.email,
    coalesce(new.raw_user_meta_data->>'phone', ''),
    assigned_role,
    true
  )
  on conflict (id) do update
    set email = excluded.email;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- -----------------------------------------------------------------------------
-- 4. ROW LEVEL SECURITY (RLS) HELPERS & POLICIES
-- -----------------------------------------------------------------------------

create or replace function public.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and is_active = true
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and is_active = true
      and role = 'admin'
  );
$$;

alter table public.profiles enable row level security;
alter table public.students enable row level security;
alter table public.attendance enable row level security;
alter table public.academy_settings enable row level security;

-- PROFILES POLICIES
-- Users can always read their own profile (even if deactivated, so the UI can show a clear message).
-- Active users can read other profiles so attendance logs can display who marked attendance.
drop policy if exists "profiles_select_policy" on public.profiles;
create policy "profiles_select_policy"
  on public.profiles
  for select
  to authenticated
  using (id = auth.uid() or public.is_active_user());

-- Only active admins can insert profiles directly (service_role bypasses RLS for user creation).
drop policy if exists "profiles_insert_admin_only" on public.profiles;
create policy "profiles_insert_admin_only"
  on public.profiles
  for insert
  to authenticated
  with check (public.is_admin());

-- Only active admins can update profiles, and cannot promote a user to admin via client RLS.
drop policy if exists "profiles_update_admin_only" on public.profiles;
create policy "profiles_update_admin_only"
  on public.profiles
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Prevent profile deletion via client API
drop policy if exists "profiles_delete_none" on public.profiles;
create policy "profiles_delete_none"
  on public.profiles
  for delete
  to authenticated
  using (false);

-- STUDENTS POLICIES
-- Active Admin and Staff share full visibility, creation, and editing of students.
drop policy if exists "students_select_active" on public.students;
create policy "students_select_active"
  on public.students
  for select
  to authenticated
  using (public.is_active_user());

drop policy if exists "students_insert_active" on public.students;
create policy "students_insert_active"
  on public.students
  for insert
  to authenticated
  with check (
    public.is_active_user()
    and (created_by is null or created_by = auth.uid())
  );

drop policy if exists "students_update_active" on public.students;
create policy "students_update_active"
  on public.students
  for update
  to authenticated
  using (public.is_active_user())
  with check (public.is_active_user());

-- Preserve attendance history: deactivate students instead of deleting them.
drop policy if exists "students_delete_none" on public.students;
create policy "students_delete_none"
  on public.students
  for delete
  to authenticated
  using (false);

-- ATTENDANCE POLICIES
-- Active Admin and Staff share attendance visibility, marking, and editing.
-- marked_by is strictly enforced to match auth.uid() to guarantee audit accuracy.
drop policy if exists "attendance_select_active" on public.attendance;
create policy "attendance_select_active"
  on public.attendance
  for select
  to authenticated
  using (public.is_active_user());

drop policy if exists "attendance_insert_active" on public.attendance;
create policy "attendance_insert_active"
  on public.attendance
  for insert
  to authenticated
  with check (
    public.is_active_user()
    and marked_by = auth.uid()
  );

drop policy if exists "attendance_update_active" on public.attendance;
create policy "attendance_update_active"
  on public.attendance
  for update
  to authenticated
  using (public.is_active_user())
  with check (
    public.is_active_user()
    and marked_by = auth.uid()
  );

drop policy if exists "attendance_delete_none" on public.attendance;
create policy "attendance_delete_none"
  on public.attendance
  for delete
  to authenticated
  using (false);

-- ACADEMY SETTINGS POLICIES
drop policy if exists "academy_settings_select_active" on public.academy_settings;
create policy "academy_settings_select_active"
  on public.academy_settings
  for select
  to authenticated
  using (public.is_active_user());

drop policy if exists "academy_settings_update_admin" on public.academy_settings;
create policy "academy_settings_update_admin"
  on public.academy_settings
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- -----------------------------------------------------------------------------
-- 5. SCHEMA & TABLE GRANTS (Required for PostgREST / Supabase API roles)
-- -----------------------------------------------------------------------------

grant usage on schema public to authenticated, service_role;
grant select, insert, update on public.profiles, public.students, public.attendance, public.academy_settings to authenticated;
grant all on public.profiles, public.students, public.attendance, public.academy_settings to service_role;
grant usage, select on sequence public.student_code_seq to authenticated, service_role;

-- =============================================================================
-- BOOTSTRAP FIRST ADMIN ACCOUNT (Run AFTER creating your Admin user in Auth):
--
-- 1. In Supabase Dashboard -> Authentication -> Users -> Add User:
--    Create your Admin email & password (check "Auto Confirm User").
-- 2. Run this SQL replacing the email below:
--
-- update public.profiles
-- set role = 'admin', is_active = true, full_name = 'Head Master'
-- where email = 'admin@yourdomain.com';
-- =============================================================================
