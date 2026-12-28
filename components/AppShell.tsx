'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Users,
  CheckSquare,
  FileBarChart2,
  UserCog,
  Settings,
  LogOut,
  MoreHorizontal,
  X,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { SilambamLogo } from '@/components/SilambamLogo';
import type { AcademySettings, Profile } from '@/types/database';

interface NavItem {
  label: string;
  shortLabel: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface AppShellProps {
  profile: Profile;
  settings: AcademySettings;
  children: React.ReactNode;
}

export function AppShell({ profile, settings, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  const isAdmin = profile.role === 'admin';
  const basePath = isAdmin ? '/admin' : '/staff';

  const primaryNav: NavItem[] = [
    {
      label: 'Dashboard',
      shortLabel: 'Home',
      href: basePath,
      icon: LayoutDashboard,
    },
    {
      label: 'Students',
      shortLabel: 'Students',
      href: `${basePath}/students`,
      icon: Users,
    },
    {
      label: 'Daily Attendance',
      shortLabel: 'Attend',
      href: `${basePath}/attendance`,
      icon: CheckSquare,
    },
    {
      label: 'Reports',
      shortLabel: 'Reports',
      href: `${basePath}/reports`,
      icon: FileBarChart2,
    },
  ];

  const adminExtraNav: NavItem[] = isAdmin
    ? [
        {
          label: 'Staff Management',
          shortLabel: 'Staff',
          href: '/admin/staff',
          icon: UserCog,
        },
        {
          label: 'System Settings',
          shortLabel: 'Settings',
          href: '/admin/settings',
          icon: Settings,
        },
      ]
    : [];

  const allNav = [...primaryNav, ...adminExtraNav];

  const isActive = (href: string) => {
    if (href === basePath) return pathname === basePath;
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  async function handleSignOut() {
    setSigningOut(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      router.push('/login');
      router.refresh();
    } catch {
      setSigningOut(false);
    }
  }

  return (
    <div className="min-h-dvh bg-[#F8FAFC] text-[#0F172A] flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-[#E2E8F0] bg-white z-30">
        <div className="flex items-center gap-3 px-5 py-5 border-b border-[#E2E8F0]">
          <SilambamLogo className="h-10 w-10 shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#0F172A] truncate">
              {settings.academy_name || 'Silambam Academy'}
            </p>
            <p className="text-xs font-medium text-[#0A244D]">
              {isAdmin ? 'Admin Portal' : 'Staff Portal'}
            </p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4 overflow-y-auto" aria-label="Primary">
          {allNav.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium ${
                  active
                    ? 'bg-[#0A244D] text-white shadow-xs'
                    : 'text-[#334155] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
                }`}
              >
                <Icon className="h-5 w-5 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-[#E2E8F0] p-4 space-y-3 bg-[#F8FAFC]">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#0F172A] truncate">
              {profile.full_name}
            </p>
            <p className="text-xs text-[#64748B] truncate">{profile.email}</p>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            disabled={signingOut}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm font-medium text-[#0F172A] hover:bg-[#F1F5F9] disabled:opacity-50"
          >
            <LogOut className="h-4 w-4" />
            <span>{signingOut ? 'Signing out...' : 'Sign Out'}</span>
          </button>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-[#E2E8F0] bg-white/95 backdrop-blur px-3 sm:px-5 lg:hidden">
        <Link href={basePath} className="flex items-center gap-2.5 min-w-0">
          <SilambamLogo className="h-8 w-8 shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#0F172A] truncate">
              {settings.academy_name || 'Silambam Academy'}
            </p>
            <p className="text-[11px] font-medium text-[#0A244D] leading-tight">
              {isAdmin ? 'Admin' : 'Staff'} • {profile.full_name}
            </p>
          </div>
        </Link>

        <button
          type="button"
          onClick={handleSignOut}
          disabled={signingOut}
          aria-label="Sign out"
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-[#F1F5F9] shrink-0"
        >
          <LogOut className="h-4 w-4 text-[#0A244D]" />
          <span className="hidden xs:inline">Sign Out</span>
        </button>
      </header>

      {/* Main Content */}
      <main className="flex-1 min-w-0 w-full lg:pl-64 pb-20 lg:pb-8">
        <div className="mx-auto w-full max-w-7xl px-3 py-4 sm:px-6 sm:py-6">
          {children}
        </div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 inset-x-0 z-30 border-t border-[#E2E8F0] bg-white lg:hidden"
      >
        <div
          className={`grid ${
            isAdmin ? 'grid-cols-5' : 'grid-cols-4'
          } h-16 items-stretch`}
        >
          {primaryNav.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMoreOpen(false)}
                className={`flex flex-col items-center justify-center gap-1 px-1 text-[11px] font-medium ${
                  active ? 'text-[#0A244D]' : 'text-[#64748B]'
                }`}
              >
                <span
                  className={`flex h-7 w-11 items-center justify-center rounded-full ${
                    active ? 'bg-[#E0F2FE] text-[#0A244D]' : ''
                  }`}
                >
                  <Icon className="h-4.5 w-4.5" />
                </span>
                <span className="truncate max-w-full">{item.shortLabel}</span>
              </Link>
            );
          })}

          {isAdmin ? (
            <button
              type="button"
              onClick={() => setMoreOpen((prev) => !prev)}
              className={`flex flex-col items-center justify-center gap-1 px-1 text-[11px] font-medium ${
                moreOpen ||
                isActive('/admin/staff') ||
                isActive('/admin/settings')
                  ? 'text-[#0A244D]'
                  : 'text-[#64748B]'
              }`}
            >
              <span
                className={`flex h-7 w-11 items-center justify-center rounded-full ${
                  moreOpen ||
                  isActive('/admin/staff') ||
                  isActive('/admin/settings')
                    ? 'bg-[#E0F2FE] text-[#0A244D]'
                    : ''
                }`}
              >
                <MoreHorizontal className="h-4.5 w-4.5" />
              </span>
              <span>More</span>
            </button>
          ) : null}
        </div>
      </nav>

      {/* Mobile Admin More Drawer */}
      {isAdmin && moreOpen ? (
        <div
          className="fixed inset-0 z-40 bg-black/40 lg:hidden flex items-end"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMoreOpen(false);
          }}
        >
          <div className="w-full rounded-t-2xl bg-white border-t border-[#E2E8F0] p-4 pb-6 space-y-2">
            <div className="flex items-center justify-between pb-2 border-b border-[#E2E8F0]">
              <p className="text-sm font-semibold text-[#0F172A]">Admin Controls</p>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F1F5F9]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {adminExtraNav.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMoreOpen(false)}
                  className={`flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium ${
                    active
                      ? 'bg-[#0A244D] text-white'
                      : 'bg-[#F8FAFC] text-[#0F172A] hover:bg-[#F1F5F9]'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              className="flex w-full items-center gap-3 rounded-xl border border-[#E2E8F0] bg-white px-4 py-3 text-sm font-medium text-red-700 hover:bg-red-50"
            >
              <LogOut className="h-5 w-5" />
              <span>{signingOut ? 'Signing out...' : 'Sign Out'}</span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
