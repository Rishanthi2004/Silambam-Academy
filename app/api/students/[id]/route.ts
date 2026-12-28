import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import type { Profile } from '@/types/database';

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id: studentId } = await context.params;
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

  if (!caller || !caller.is_active || !['admin', 'staff'].includes(caller.role)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  if (!studentId || !/^[0-9a-f-]{36}$/i.test(studentId)) {
    return NextResponse.json({ error: 'Invalid student ID.' }, { status: 400 });
  }

  try {
    const supabaseAdmin = createAdminClient();

    const { data: student, error: findError } = await supabaseAdmin
      .from('students')
      .select('id, full_name, student_code')
      .eq('id', studentId)
      .single();

    if (findError || !student) {
      return NextResponse.json({ error: 'Student not found.' }, { status: 404 });
    }

    // Remove attendance rows first because attendance.student_id uses ON DELETE RESTRICT.
    const { error: attendanceDeleteError } = await supabaseAdmin
      .from('attendance')
      .delete()
      .eq('student_id', studentId);

    if (attendanceDeleteError) {
      return NextResponse.json(
        { error: attendanceDeleteError.message },
        { status: 500 }
      );
    }

    const { error: studentDeleteError } = await supabaseAdmin
      .from('students')
      .delete()
      .eq('id', studentId);

    if (studentDeleteError) {
      return NextResponse.json(
        { error: studentDeleteError.message },
        { status: 500 }
      );
    }

    return NextResponse.json({ deleted: true, student });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Unable to delete student right now.',
      },
      { status: 500 }
    );
  }
}
