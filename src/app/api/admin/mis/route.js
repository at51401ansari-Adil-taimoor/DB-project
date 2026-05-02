import { NextResponse } from 'next/server';
import pool from '@/lib/db';
import { verifyToken } from '@/lib/auth';
import { cookies } from 'next/headers';

export async function GET() {
  const cookieStore = await cookies();
  const token = cookieStore.get('token')?.value;
  const user = verifyToken(token);

  if (!user || user.role !== 'admin')
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const [emergenciesByType] = await pool.query(`
    SELECT disaster_type, COUNT(*) as count FROM v_active_emergencies GROUP BY disaster_type
  `);
  const [emergenciesBySeverity] = await pool.query(`
    SELECT severity, COUNT(*) as count
    FROM emergencies GROUP BY severity
  `);
  const [emergenciesByStatus] = await pool.query(`
    SELECT status, COUNT(*) as count
    FROM emergencies GROUP BY status
  `);
  const [transactionColumns] = await pool.query('SHOW COLUMNS FROM transactions');
  const transactionColumnSet = new Set(transactionColumns.map((col) => col.Field));
  const transactionTypeColumn = ['transaction_type', 'type', 'category', 'transaction_category']
    .find((col) => transactionColumnSet.has(col));
  const amountColumn = ['amount', 'transaction_amount', 'total_amount', 'value']
    .find((col) => transactionColumnSet.has(col));

  let financialSummary = [];
  if (amountColumn && transactionTypeColumn) {
    [financialSummary] = await pool.query(`
      SELECT \`${transactionTypeColumn}\` as transaction_type, SUM(\`${amountColumn}\`) as total
      FROM transactions GROUP BY \`${transactionTypeColumn}\`
    `);
  } else if (amountColumn) {
    [financialSummary] = await pool.query(`
      SELECT 'all' as transaction_type, SUM(\`${amountColumn}\`) as total
      FROM transactions
    `);
  }
  const [resourceSummary] = await pool.query(`
    SELECT resource_type, SUM(quantity) as total
    FROM resources GROUP BY resource_type
  `);

  return NextResponse.json({
    emergenciesByType,
    emergenciesBySeverity,
    emergenciesByStatus,
    financialSummary,
    resourceSummary,
  });
}