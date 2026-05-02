import { NextResponse } from 'next/server';
import pool from '@/lib/db';
import { verifyToken } from '@/lib/auth';
import { cookies } from 'next/headers';

async function checkAdmin() {
  const cookieStore = await cookies();
  const token = cookieStore.get('token')?.value;
  return verifyToken(token);
}

// Get all rescue teams
export async function GET() {
  const user = await checkAdmin();
  if (!user || user.role !== 'admin')
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const [teams] = await pool.query('SELECT * FROM rescue_teams');
  return NextResponse.json({ teams });
}

// Assign team to emergency
export async function POST(request) {
  const user = await checkAdmin();
  if (!user || user.role !== 'admin')
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { emergency_id, team_id } = await request.json();
  await pool.query(
    'INSERT INTO team_assignments (report_id, team_id, assigned_by) VALUES (?, ?, ?)',
    [emergency_id, team_id, user.userId]
  );
  return NextResponse.json({ success: true });
}