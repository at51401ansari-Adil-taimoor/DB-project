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

  const [resources] = await pool.query(
    'SELECT r.*, w.location as warehouse_location FROM resources r LEFT JOIN warehouses w ON r.warehouse_id = w.warehouse_id'
  );
  return NextResponse.json({ resources });
}

export async function POST(request) {
  const user = await checkAdmin();
  if (!user || user.role !== 'admin')
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { resource_name, resource_type, quantity, warehouse_id } = await request.json();
  await pool.query(
    'INSERT INTO resources (resource_name, resource_type, quantity, warehouse_id) VALUES (?, ?, ?, ?)',
    [resource_name, resource_type, quantity, warehouse_id]
  );
  return NextResponse.json({ success: true });
}