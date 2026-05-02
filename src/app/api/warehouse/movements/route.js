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

export async function GET() {
  const user = await checkWarehouseManager();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  await ensureStockMovementsTable();
  const [movements] = await pool.query(`
    SELECT sm.*, r.resource_name
    FROM stock_movements sm
    LEFT JOIN resources r ON sm.resource_id = r.resource_id
    ORDER BY sm.created_at DESC
    LIMIT 100
  `);
  return NextResponse.json({ movements });
}
