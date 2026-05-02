import { NextResponse } from 'next/server';
import pool from '@/lib/db';
import { verifyToken } from '@/lib/auth';
import { cookies } from 'next/headers';

async function checkFinanceOfficer() {
  const cookieStore = await cookies();
  const token = cookieStore.get('token')?.value;
  const user = verifyToken(token);
  if (!user || (user.role !== 'finance_officer' && user.role !== 'admin')) return null;
  return user;
}

export async function GET(request) {
  const user = await checkFinanceOfficer();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const type = searchParams.get('type');

  const query = type
  ? 'SELECT * FROM v_finance_summary WHERE type = ? ORDER BY created_at DESC'
  : 'SELECT * FROM v_finance_summary ORDER BY created_at DESC';
  const params = type ? [type] : [];

  const [transactions] = await pool.query(query, params);
  return NextResponse.json({ transactions });
}

export async function POST(request) {
  const user = await checkFinanceOfficer();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { type, amount, description } = await request.json();
  if (!type || !amount) return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });

  try {
    await pool.query(
      'INSERT INTO transactions (type, amount, description, recorded_by) VALUES (?, ?, ?, ?)',
      [type, amount, description, user.userId]
    );
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}