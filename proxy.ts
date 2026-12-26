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

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;
  const isAuthPage =
    pathname === '/login' ||
    pathname === '/admin/login' ||
    pathname === '/staff/login';
  const isProtectedAdmin =
    pathname.startsWith('/admin') && pathname !== '/admin/login';
  const isProtectedStaff =
    pathname.startsWith('/staff') && pathname !== '/staff/login';

  if (!user && (isProtectedAdmin || isProtectedStaff)) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('next', pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (user && (isProtectedAdmin || isProtectedStaff || isAuthPage)) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('role, is_active')
      .eq('id', user.id)
      .single<{ role: 'admin' | 'staff'; is_active: boolean }>();

    if (!profile) {
      if (isProtectedAdmin || isProtectedStaff) {
        return NextResponse.redirect(new URL('/login', request.url));
      }
      return response;
    }

    if (!profile.is_active) {
      if (pathname !== '/deactivated') {
        return NextResponse.redirect(new URL('/deactivated', request.url));
      }
      return response;
    }

    if (isAuthPage) {
      return NextResponse.redirect(
        new URL(profile.role === 'admin' ? '/admin' : '/staff', request.url)
      );
    }
    if (isProtectedAdmin && profile.role !== 'admin') {
      return NextResponse.redirect(new URL('/staff', request.url));
    }
    if (isProtectedStaff && profile.role === 'admin') {
      return NextResponse.redirect(new URL('/admin', request.url));
    }
  }

  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
