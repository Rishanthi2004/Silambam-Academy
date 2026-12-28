import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { getPublicSupabaseEnv } from '@/lib/supabase/env';

export async function proxy(request: NextRequest) {
  const { url, anonKey, isConfigured } = getPublicSupabaseEnv();

  if (!isConfigured) {
    return NextResponse.next();
  }

  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        response = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
      },
    },
  });

  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub ?? null;

  const pathname = request.nextUrl.pathname;
  const isAuthPage =
    pathname === '/login' ||
    pathname === '/admin/login' ||
    pathname === '/staff/login';
  const isProtectedAdmin =
    pathname.startsWith('/admin') && pathname !== '/admin/login';
  const isProtectedStaff =
    pathname.startsWith('/staff') && pathname !== '/staff/login';

  if (!userId && (isProtectedAdmin || isProtectedStaff)) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('next', pathname);
    return NextResponse.redirect(loginUrl);
  }

  // Only look up profile role in proxy on login pages; portal layouts/pages
  // enforce role & is_active via cached requireRole() without extra DB round-trips.
  if (userId && isAuthPage) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('role, is_active')
      .eq('id', userId)
      .single<{ role: 'admin' | 'staff'; is_active: boolean }>();

    if (profile && !profile.is_active) {
      return NextResponse.redirect(new URL('/deactivated', request.url));
    }

    if (profile) {
      return NextResponse.redirect(
        new URL(profile.role === 'admin' ? '/admin' : '/staff', request.url)
      );
    }
  }

  return response;
}

export const config = {
  matcher: [
    {
      source:
        '/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
