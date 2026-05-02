import { NextResponse } from 'next/server';
import pool from '@/lib/db';
import { verifyToken } from '@/lib/auth';
import { cookies } from 'next/headers';

async function checkAdmin() {
  const cookieStore = await cookies();
  const token = cookieStore.get('token')?.value;
  return verifyToken(token);
}

export async function GET() {
  const user = await checkAdmin();
  if (!user || user.role !== 'admin')
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const [transactions] = await pool.query(
    'SELECT * FROM transactions ORDER BY created_at DESC'
  );
  return NextResponse.json({ transactions });
}

export async function POST(request) {
  const user = await checkAdmin();
  if (!user || user.role !== 'admin')
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { type, amount, description } = await request.json();
  await pool.query(
    'INSERT INTO transactions (type, amount, description, recorded_by) VALUES (?, ?, ?, ?)',
    [type, amount, description, user.userId]
  );
  return NextResponse.json({ success: true });
}