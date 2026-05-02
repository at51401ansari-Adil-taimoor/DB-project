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
  if (!user || (user.role !== 'admin' && user.role !== 'warehouse_manager'))
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const [warehouses] = await pool.query('SELECT * FROM warehouses ORDER BY name');
  return NextResponse.json({ warehouses });
}