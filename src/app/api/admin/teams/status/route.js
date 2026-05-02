import { NextResponse } from 'next/server';
import pool from '@/lib/db';
import { verifyToken } from '@/lib/auth';
import { cookies } from 'next/headers';

export async function PUT(request) {
  const cookieStore = await cookies();
  const token = cookieStore.get('token')?.value;
  const user = verifyToken(token);

  if (!user || user.role !== 'admin')
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { team_id, status } = await request.json();
  await pool.query(
    'UPDATE rescue_teams SET status = ? WHERE team_id = ?',
    [status, team_id]
  );
  return NextResponse.json({ success: true });
}