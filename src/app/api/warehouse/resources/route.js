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

async function ensureStockMovementsTable() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS stock_movements (
      movement_id INT AUTO_INCREMENT PRIMARY KEY,
      resource_id INT NOT NULL,
      warehouse_manager_id INT NOT NULL,
      movement_type VARCHAR(50) NOT NULL,
      quantity INT NOT NULL,
      note TEXT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);
}

export async function GET(request) {
  const user = await checkWarehouseManager();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const resource_type = searchParams.get('resource_type');
  const threshold = Number(searchParams.get('threshold') || 50);
  const lowOnly = searchParams.get('low_only') === 'true';

  let query = `
    SELECT * FROM v_resource_utilization
    WHERE 1=1
  `;
  const params = [];

  if (resource_type) {
    query += ' AND r.resource_type = ?';
    params.push(resource_type);
  }
  if (lowOnly) {
    query += ' AND r.quantity <= ?';
    params.push(threshold);
  }
  query += ' ORDER BY r.resource_name ASC';

  const [resources] = await pool.query(query, params);
  return NextResponse.json({ resources });
}

export async function POST(request) {
  const user = await checkWarehouseManager();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { resource_name, resource_type, quantity, warehouse_id } = await request.json();
  if (!resource_name || !resource_type || quantity == null || !warehouse_id) {
    return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
  }

  await pool.query(
    'INSERT INTO resources (resource_name, resource_type, quantity, warehouse_id) VALUES (?, ?, ?, ?)',
    [resource_name, resource_type, quantity, warehouse_id]
  );
  return NextResponse.json({ success: true });
}

export async function PUT(request) {
  const user = await checkWarehouseManager();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { resource_id, movement_type, quantity, note } = await request.json();
  const qty = Number(quantity);
  if (!resource_id || !movement_type || !Number.isFinite(qty) || qty <= 0) {
    return NextResponse.json({ error: 'Invalid movement payload' }, { status: 400 });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [[resource]] = await conn.query('SELECT quantity FROM resources WHERE resource_id = ? FOR UPDATE', [resource_id]);
    if (!resource) {
      throw new Error('Resource not found');
    }

    let newQuantity = Number(resource.quantity || 0);
    if (movement_type === 'restock') newQuantity += qty;
    else if (movement_type === 'dispatch' || movement_type === 'consume') newQuantity -= qty;
    else throw new Error('Invalid movement type');

    if (newQuantity < 0) {
      throw new Error('Insufficient stock for this movement');
    }

    await conn.query('UPDATE resources SET quantity = ? WHERE resource_id = ?', [newQuantity, resource_id]);
    await ensureStockMovementsTable();
    await conn.query(
      'INSERT INTO stock_movements (resource_id, warehouse_manager_id, movement_type, quantity, note) VALUES (?, ?, ?, ?, ?)',
      [resource_id, user.userId, movement_type, qty, note || null]
    );

    await conn.commit();
    return NextResponse.json({ success: true });
  } catch (err) {
    await conn.rollback();
    return NextResponse.json({ error: err.message || 'Movement failed' }, { status: 400 });
  } finally {
    conn.release();
  }
}
