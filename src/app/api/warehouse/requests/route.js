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

  const [requests] = await pool.query(
    'SELECT * FROM approval_requests WHERE requested_by = ? ORDER BY requested_at DESC',
    [user.userId]
  );
  return NextResponse.json({ requests });
}

export async function POST(request) {
  const user = await checkWarehouseManager();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { request_type, description, reference_id } = await request.json();
  if (!request_type || !description) {
    return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
  }

  const refId = reference_id ? parseInt(reference_id, 10) || 0 : 0;

  try {
    await pool.query(
      `INSERT INTO approval_requests
      (requested_by, request_type, status, requested_at, reference_id, remarks)
      VALUES (?, ?, 'pending', NOW(), ?, ?)`,
      [user.userId, request_type, refId, description ?? null]
    );
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}