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

  const [teams] = await pool.query('SELECT * FROM rescue_teams ORDER BY team_name ASC');
  return NextResponse.json({ teams });
}
