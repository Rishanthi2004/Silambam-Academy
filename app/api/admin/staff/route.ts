import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { validateStaffCreateInput } from '@/lib/validation';
import type { Profile } from '@/types/database';

async function requireActiveAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, role, is_active')
    .eq('id', user.id)
    .single<Pick<Profile, 'id' | 'role' | 'is_active'>>();

  if (!profile || !profile.is_active || profile.role !== 'admin') {
    return { error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) };
  }

  return { adminId: profile.id };
}

export async function POST(request: NextRequest) {
  const authCheck = await requireActiveAdmin();
  if (authCheck.error) return authCheck.error;

  let body: {
    full_name?: string;
    email?: string;
    phone?: string;
    password?: string;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const input = {
    full_name: body.full_name ?? '',
    email: body.email ?? '',
    phone: body.phone ?? '',
    password: body.password ?? '',
  };

  const validation = validateStaffCreateInput(input);
  if (!validation.valid) {
    return NextResponse.json(
      { error: Object.values(validation.errors)[0] || 'Validation failed', errors: validation.errors },
      { status: 400 }
    );
  }

  try {
    const supabaseAdmin = createAdminClient();
    const normalizedEmail = input.email.trim().toLowerCase();
    const trimmedName = input.full_name.trim();
    const trimmedPhone = input.phone.trim();

    const { data: created, error: createError } =
      await supabaseAdmin.auth.admin.createUser({
        email: normalizedEmail,
        password: input.password,
        email_confirm: true,
        app_metadata: { role: 'staff' },
        user_metadata: {
          full_name: trimmedName,
          phone: trimmedPhone,
        },
      });

    if (createError || !created.user) {
      return NextResponse.json(
        { error: createError?.message || 'Unable to create staff account.' },
        { status: 400 }
      );
    }

    // Explicitly upsert profile with role='staff' (never admin).
    const { data: profile, error: profileError } = await supabaseAdmin
      .from('profiles')
      .upsert(
        {
          id: created.user.id,
          full_name: trimmedName,
          email: normalizedEmail,
          phone: trimmedPhone,
          role: 'staff',
          is_active: true,
        },
        { onConflict: 'id' }
      )
      .select('*')
      .single<Profile>();

    if (profileError || !profile) {
      return NextResponse.json(
        { error: profileError?.message || 'Staff auth created, but profile insert failed.' },
        { status: 500 }
      );
    }

    return NextResponse.json({ profile }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Server configuration error while creating staff.',
      },
      { status: 500 }
    );
  }
}
