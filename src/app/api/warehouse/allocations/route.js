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

async function ensureAllocationsTable() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS allocations (
      allocation_id INT AUTO_INCREMENT PRIMARY KEY,
      resource_id INT NOT NULL,
      emergency_id INT NOT NULL,
      quantity INT NOT NULL,
      status VARCHAR(50) DEFAULT 'pending',
      requested_by INT NOT NULL,
      requested_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);
}

export async function GET() {
  const user = await checkWarehouseManager();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  await ensureAllocationsTable();
  const [allocations] = await pool.query(`
    SELECT a.*, r.resource_name, e.location
    FROM allocations a
    LEFT JOIN resources r ON a.resource_id = r.resource_id
    LEFT JOIN emergencies e ON a.report_id = e.report_id
    ORDER BY a.requested_at DESC
  `);
  return NextResponse.json({ allocations });
}

export async function POST(request) {
  const user = await checkWarehouseManager();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { resource_id, emergency_id, quantity, note } = await request.json();
  const qty = Number(quantity);
  if (!resource_id || !emergency_id || !Number.isFinite(qty) || qty <= 0) {
    return NextResponse.json({ error: 'Invalid allocation payload' }, { status: 400 });
  }

  await ensureAllocationsTable();
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [result] = await conn.query(
      'INSERT INTO allocations (resource_id, report_id, quantity_allocated, status, requested_by) VALUES (?, ?, ?, ?, ?)',
      [resource_id, emergency_id, qty, 'pending', user.userId]
    );
    const allocationId = result.insertId;

    await conn.query(
      `INSERT INTO approval_requests
      (requested_by, request_type, status, requested_at, reference_id, remarks)
      VALUES (?, 'resource_distribution', 'pending', NOW(), ?, ?)`,
      [user.userId, allocationId, note || `Resource allocation request for emergency ${emergency_id}`]
    );

    await conn.commit();
    return NextResponse.json({ success: true });
  } catch (err) {
    await conn.rollback();
    return NextResponse.json({ error: err.message || 'Allocation request failed' }, { status: 400 });
  } finally {
    conn.release();
  }
}