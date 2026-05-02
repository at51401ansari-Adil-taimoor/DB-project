import { NextResponse } from 'next/server';
import pool from '@/lib/db';
import { verifyToken } from '@/lib/auth';
import { cookies } from 'next/headers';

async function checkWarehouseManager() {
  const cookieStore = await cookies();
  const token = cookieStore.get('token')?.value;
  const user = verifyToken(token);
  if (!user || (user.role !== 'warehouse_manager' && user.role !== 'admin')) return null;
  return user;
}

export async function GET() {
  const user = await checkWarehouseManager();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const [[{ totalItems }]] = await pool.query('SELECT COUNT(*) as totalItems FROM resources');
  const [[{ lowStockItems }]] = await pool.query('SELECT COUNT(*) as lowStockItems FROM resources WHERE quantity <= 50');
  const [[{ totalQuantity }]] = await pool.query('SELECT COALESCE(SUM(quantity), 0) as totalQuantity FROM resources');
  const [[{ pendingRequests }]] = await pool.query(
    "SELECT COUNT(*) as pendingRequests FROM approval_requests WHERE requested_by = ? AND status = 'pending'",
    [user.userId]
  );

  let pendingAllocations = 0;
  try {
    const [[row]] = await pool.query("SELECT COUNT(*) as pendingAllocations FROM allocations WHERE status = 'pending'");
    pendingAllocations = row.pendingAllocations ?? 0;
  } catch {
    pendingAllocations = 0;
  }

  return NextResponse.json({
    stats: { totalItems, lowStockItems, totalQuantity, pendingRequests, pendingAllocations },
  });
}
