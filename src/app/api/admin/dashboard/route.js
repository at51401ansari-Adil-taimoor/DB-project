import { NextResponse } from 'next/server';
import pool from '@/lib/db';
import { verifyToken } from '@/lib/auth';
import { cookies } from 'next/headers';

export async function GET() {
  const cookieStore = await cookies();
  const token = cookieStore.get('token')?.value;
  const user = verifyToken(token);

  if (!user || user.role !== 'admin') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const [users] = await pool.query('SELECT user_id, full_name, username, role FROM users');
  const [[{ totalUsers }]] = await pool.query('SELECT COUNT(*) as totalUsers FROM users');
  const [[{ activeEmergencies }]] = await pool.query(`
    SELECT COUNT(*) as activeEmergencies
    FROM emergencies
    WHERE status IN ('pending', 'assigned', 'in_progress', 'active')
  `);
  const [[{ rescueTeams }]] = await pool.query('SELECT COUNT(*) as rescueTeams FROM rescue_teams');
  const [[{ totalResources }]] = await pool.query('SELECT COUNT(*) as totalResources FROM resources');

  return NextResponse.json({
    stats: { totalUsers, activeEmergencies, rescueTeams, totalResources },
    users,
  });
}