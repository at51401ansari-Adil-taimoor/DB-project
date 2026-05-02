import { NextResponse } from 'next/server';
import pool from '@/lib/db';
import { verifyToken } from '@/lib/auth';
import { cookies } from 'next/headers';

const ALLOWED_STATUSES = new Set(['assigned', 'in_progress', 'resolved']);

export async function PUT(request) {
  const cookieStore = await cookies();
  const token = cookieStore.get('token')?.value;
  const user = verifyToken(token);

  if (!user || (user.role !== 'field_officer' && user.role !== 'admin')) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { report_id, status } = await request.json();
  if (!ALLOWED_STATUSES.has(status)) {
    return NextResponse.json({ error: 'Invalid status transition for field officer' }, { status: 400 });
  }

  await pool.query('UPDATE emergencies SET status = ? WHERE report_id = ?', [status, report_id]);
  return NextResponse.json({ success: true });
}
