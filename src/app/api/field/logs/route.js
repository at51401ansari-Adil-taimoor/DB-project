import { NextResponse } from 'next/server';
import pool from '@/lib/db';
import { verifyToken } from '@/lib/auth';
import { cookies } from 'next/headers';

async function checkFieldOfficer() {
  const cookieStore = await cookies();
  const token = cookieStore.get('token')?.value;
  const user = verifyToken(token);
  if (!user || (user.role !== 'field_officer' && user.role !== 'admin')) return null;
  return user;
}

async function ensureFieldLogsTable() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS field_activity_logs (
      log_id INT AUTO_INCREMENT PRIMARY KEY,
      report_id INT NOT NULL,
      officer_id INT NOT NULL,
      note TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);
}

export async function GET() {
  const user = await checkFieldOfficer();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  await ensureFieldLogsTable();
  const [logs] = await pool.query(
    `SELECT l.*, e.location, e.disaster_type
     FROM field_activity_logs l
     LEFT JOIN emergencies e ON l.report_id = e.report_id
     WHERE l.officer_id = ?
     ORDER BY l.created_at DESC
     LIMIT 100`,
    [user.userId]
  );
  return NextResponse.json({ logs });
}

export async function POST(request) {
  const user = await checkFieldOfficer();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { report_id, note } = await request.json();
  if (!report_id || !note) {
    return NextResponse.json({ error: 'Missing report_id or note' }, { status: 400 });
  }

  await ensureFieldLogsTable();
  await pool.query(
    'INSERT INTO field_activity_logs (report_id, officer_id, note) VALUES (?, ?, ?)',
    [report_id, user.userId, note]
  );

  return NextResponse.json({ success: true });
}
