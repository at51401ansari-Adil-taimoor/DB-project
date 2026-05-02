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

  const [hospitals] = await pool.query('SELECT * FROM hospitals');
  return NextResponse.json({ hospitals });
}

export async function POST(request) {
  const user = await checkAdmin();
  if (!user || user.role !== 'admin')
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { name, location, total_beds, available_beds } = await request.json();
  await pool.query(
    'INSERT INTO hospitals (name, location, total_beds, available_beds) VALUES (?, ?, ?, ?)',
    [name, location, total_beds, available_beds]
  );
  return NextResponse.json({ success: true });
}