# Silambam Attendance Management System — Setup & Vercel Deployment Guide

## 1. Supabase Project Setup

1. Create a new project in [Supabase](https://supabase.com/).
2. Open **SQL Editor** in your Supabase Dashboard, paste the full contents of [`supabase/schema.sql`](supabase/schema.sql), and run it.
   This creates:
   - `profiles` (linked to `auth.users` with `role`: `'admin' | 'staff'` and `is_active`)
   - `students` (with auto-generated `student_code` like `SLM-0001`)
   - `attendance` (with unique constraint on `(student_id, attendance_date)` and `marked_by` audit foreign key)
   - `academy_settings` (single-row configuration table)
   - Strict Row Level Security (RLS) policies and triggers.

## 2. Create Your First Admin Account

1. In Supabase Dashboard, go to **Authentication → Users → Add User → Create new user**.
2. Enter the Admin's email and strong password, and ensure **Auto Confirm User** is checked.
3. Run the following in the Supabase **SQL Editor** (replace the email and name):

```sql
update public.profiles
set role = 'admin',
    is_active = true,
    full_name = 'Head Master'
where email = 'admin@yourdomain.com';
```

> After signing in as Admin, you can create and manage all Staff accounts directly from **Staff Management** (`/admin/staff`). Staff accounts are created server-side via Supabase Admin API and locked to the `staff` role.

## 3. Environment Variables

Copy `.env.example` to `.env.local` for local development:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

> **Security Note:** Never prefix `SUPABASE_SERVICE_ROLE_KEY` with `NEXT_PUBLIC_`. It is used strictly inside server-side API route handlers (`/api/admin/staff/*`) after verifying the caller is an active Admin.

## 4. Supabase Auth URL Configuration

In Supabase Dashboard → **Authentication → URL Configuration**:
- Set **Site URL** to your production Vercel URL (e.g. `https://silambam-attendance.vercel.app`).
- Add `http://localhost:3000/**` and `https://your-app.vercel.app/**` to **Redirect URLs**.

## 5. Deploy to Vercel

1. Push the `silambam-attendance` repository to GitHub/GitLab/Bitbucket.
2. Import the repository in [Vercel](https://vercel.com/new) (Framework Preset: **Next.js**).
3. Add all environment variables from Section 3 under **Project Settings → Environment Variables**.
4. Deploy! Vercel will run `npm run build` and serve the application globally with HTTPS.
