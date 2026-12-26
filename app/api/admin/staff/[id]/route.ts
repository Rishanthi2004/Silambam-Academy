import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { validateStaffUpdateInput } from '@/lib/validation';
import type { Profile } from '@/types/database';

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id: targetId } = await context.params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { data: caller } = await supabase
    .from('profiles')
    .select('id, role, is_active')
    .eq('id', user.id)
    .single<Pick<Profile, 'id' | 'role' | 'is_active'>>();

  if (!caller || !caller.is_active || caller.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  let body: {
    full_name?: string;
    phone?: string;
    password?: string;
    is_active?: boolean;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  try {
    const supabaseAdmin = createAdminClient();

    const { data: targetProfile, error: targetError } = await supabaseAdmin
      .from('profiles')
      .select('*')
      .eq('id', targetId)
      .single<Profile>();

    if (targetError || !targetProfile) {
      return NextResponse.json({ error: 'Staff member not found.' }, { status: 404 });
    }

    if (targetProfile.role !== 'staff') {
      return NextResponse.json(
        { error: 'Only staff accounts can be modified from Staff Management.' },
        { status: 403 }
      );
    }

    // Status-only toggle (Activate / Deactivate)
    if (
      typeof body.is_active === 'boolean' &&
      body.full_name === undefined &&
      body.phone === undefined &&
      body.password === undefined
    ) {
      if (targetId === caller.id && !body.is_active) {
        return NextResponse.json(
          { error: 'You cannot deactivate your own account.' },
          { status: 400 }
        );
      }

      const { error: authErr } = await supabaseAdmin.auth.admin.updateUserById(
        targetId,
        {
          ban_duration: body.is_active ? 'none' : '876000h',
        }
      );

      if (authErr) {
        return NextResponse.json({ error: authErr.message }, { status: 400 });
      }

      const { data: updated, error: updateErr } = await supabaseAdmin
        .from('profiles')
        .update({ is_active: body.is_active })
        .eq('id', targetId)
        .select('*')
        .single<Profile>();

      if (updateErr || !updated) {
        return NextResponse.json(
          { error: updateErr?.message || 'Unable to update staff status.' },
          { status: 500 }
        );
      }

      return NextResponse.json({ profile: updated });
    }

    // Edit staff details & optional password reset
    const input = {
      full_name: body.full_name ?? targetProfile.full_name,
      phone: body.phone ?? targetProfile.phone ?? '',
      password: body.password,
    };

    const validation = validateStaffUpdateInput(input);
    if (!validation.valid) {
      return NextResponse.json(
        {
          error: Object.values(validation.errors)[0] || 'Validation failed',
          errors: validation.errors,
        },
        { status: 400 }
      );
    }

    const authUpdate: {
      password?: string;
      user_metadata: { full_name: string; phone: string };
    } = {
      user_metadata: {
        full_name: input.full_name.trim(),
        phone: input.phone.trim(),
      },
    };
    if (input.password && input.password.length >= 8) {
      authUpdate.password = input.password;
    }

    const { error: authUpdateErr } =
      await supabaseAdmin.auth.admin.updateUserById(targetId, authUpdate);

    if (authUpdateErr) {
      return NextResponse.json({ error: authUpdateErr.message }, { status: 400 });
    }

    const { data: updated, error: updateErr } = await supabaseAdmin
      .from('profiles')
      .update({
        full_name: input.full_name.trim(),
        phone: input.phone.trim(),
      })
      .eq('id', targetId)
      .select('*')
      .single<Profile>();

    if (updateErr || !updated) {
      return NextResponse.json(
        { error: updateErr?.message || 'Failed to update staff profile.' },
        { status: 500 }
      );
    }

    return NextResponse.json({ profile: updated });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Server error while updating staff.',
      },
      { status: 500 }
    );
  }
}
