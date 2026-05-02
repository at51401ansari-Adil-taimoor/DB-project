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

export async function GET(request) {
  const user = await checkFieldOfficer();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const severity = searchParams.get('severity');
  const disaster_type = searchParams.get('disaster_type');
  const status = searchParams.get('status');

  let query = 'SELECT * FROM v_active_emergencies WHERE 1=1';
  const params = [];

  if (severity) {
    query += ' AND severity = ?';
    params.push(severity);
  }
  if (disaster_type) {
    query += ' AND disaster_type = ?';
    params.push(disaster_type);
  }
  if (status) {
    query += ' AND status = ?';
    params.push(status);
  }

  query += ' ORDER BY reported_at DESC';
  const [emergencies] = await pool.query(query, params);
  return NextResponse.json({ emergencies });
}
