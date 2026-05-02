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

export async function GET() {
  const user = await checkFinanceOfficer();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const [[{ totalDonations }]] = await pool.query(
    "SELECT COALESCE(SUM(amount), 0) as totalDonations FROM transactions WHERE type = 'donation'"
  );
  const [[{ totalExpenses }]] = await pool.query(
    "SELECT COALESCE(SUM(amount), 0) as totalExpenses FROM transactions WHERE type = 'expense'"
  );
  const [[{ totalProcurement }]] = await pool.query(
    "SELECT COALESCE(SUM(amount), 0) as totalProcurement FROM transactions WHERE type = 'procurement'"
  );
  const [[{ totalCount }]] = await pool.query(
    'SELECT COUNT(*) as totalCount FROM transactions'
  );

  return NextResponse.json({
    stats: { totalDonations, totalExpenses, totalProcurement, totalCount }
  });
}