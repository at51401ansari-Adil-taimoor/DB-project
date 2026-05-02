import { NextResponse } from 'next/server';
import pool from '@/lib/db';
import { verifyToken } from '@/lib/auth';
import { cookies } from 'next/headers';

async function checkFieldOfficer() {
  const cookieStore = await cookies();
  const token = cookieStore.get('token')?.value;
  const user = verifyToken(token);
  if (!user || (user.role !== 'field_officer' && user.role !== 'admin')) return null;
  return user;
}

export async function GET() {
  const user = await checkFieldOfficer();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const [[{ assignedEmergencies }]] = await pool.query(
    "SELECT COUNT(*) as assignedEmergencies FROM emergencies WHERE status IN ('assigned', 'in_progress')"
  );
  const [[{ resolvedToday }]] = await pool.query(
    "SELECT COUNT(*) as resolvedToday FROM emergencies WHERE status = 'resolved' AND DATE(reported_at) = CURDATE()"
  );
  const [[{ pendingApprovals }]] = await pool.query(
    "SELECT COUNT(*) as pendingApprovals FROM approval_requests WHERE requested_by = ? AND status = 'pending'",
    [user.userId]
  );
  const [[{ criticalOpen }]] = await pool.query(
    "SELECT COUNT(*) as criticalOpen FROM emergencies WHERE severity = 'critical' AND status IN ('pending', 'assigned', 'in_progress', 'active')"
  );

  return NextResponse.json({
    stats: { assignedEmergencies, resolvedToday, pendingApprovals, criticalOpen },
  });
}
