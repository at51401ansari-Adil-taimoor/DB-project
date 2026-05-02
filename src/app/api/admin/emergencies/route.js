import { NextResponse } from 'next/server';
import pool from '@/lib/db';
import { verifyToken } from '@/lib/auth';
import { cookies } from 'next/headers';

async function checkAdmin() {
  const cookieStore = await cookies();
  const token = cookieStore.get('token')?.value;
  return verifyToken(token);
}

// Get all emergencies
export async function GET(request) {
  const user = await checkAdmin();
  if (!user || user.role !== 'admin')
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const severity = searchParams.get('severity');
  const disaster_type = searchParams.get('disaster_type');
  const status = searchParams.get('status');

  let query = 'SELECT * FROM emergencies WHERE 1=1';
  const params = [];

  if (severity) { query += ' AND severity = ?'; params.push(severity); }
  if (disaster_type) { query += ' AND disaster_type = ?'; params.push(disaster_type); }
  if (status) { query += ' AND status = ?'; params.push(status); }

  query += ' ORDER BY reported_at DESC';

  const [emergencies] = await pool.query(query, params);
  return NextResponse.json({ emergencies });
}

// Submit new emergency
export async function POST(request) {
  const user = await checkAdmin();
  if (!user || user.role !== 'admin')
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { location, disaster_type, severity, description } = await request.json();
  await pool.query(
    'INSERT INTO emergencies (location, disaster_type, severity, reported_by) VALUES (?, ?, ?, ?)',
    [location, disaster_type, severity, user.userId]
  );
  return NextResponse.json({ success: true });
}