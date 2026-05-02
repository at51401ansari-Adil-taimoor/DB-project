import { NextResponse } from 'next/server';
import pool from '@/lib/db';
import { verifyToken } from '@/lib/auth';
import { cookies } from 'next/headers';

async function checkOperator() {
  const cookieStore = await cookies();
  const token = cookieStore.get('token')?.value;
  const user = verifyToken(token);
  if (!user || (user.role !== 'emergency_operator' && user.role !== 'admin')) return null;
  return user;
}

export async function GET() {
  const user = await checkOperator();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const [[{ totalIncidents }]] = await pool.query('SELECT COUNT(*) as totalIncidents FROM emergencies');
  const [[{ openIncidents }]] = await pool.query(
    "SELECT COUNT(*) as openIncidents FROM emergencies WHERE status IN ('pending','assigned','in_progress','active')"
  );
  const [[{ criticalIncidents }]] = await pool.query(
    "SELECT COUNT(*) as criticalIncidents FROM emergencies WHERE severity = 'critical' AND status IN ('pending','assigned','in_progress','active')"
  );
  const [[{ availableTeams }]] = await pool.query(
    "SELECT COUNT(*) as availableTeams FROM rescue_teams WHERE status = 'available'"
  );
  const [[{ pendingRequests }]] = await pool.query(
    "SELECT COUNT(*) as pendingRequests FROM approval_requests WHERE status = 'pending' AND requested_by = ?",
    [user.userId]
  );

  return NextResponse.json({
    stats: { totalIncidents, openIncidents, criticalIncidents, availableTeams, pendingRequests },
  });
}
