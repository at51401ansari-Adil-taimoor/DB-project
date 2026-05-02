import { NextResponse } from 'next/server';
import pool from '@/lib/db';
import { verifyToken } from '@/lib/auth';
import { cookies } from 'next/headers';
import bcrypt from 'bcryptjs';

async function checkAdmin() {
  const cookieStore = await cookies();
  const token = cookieStore.get('token')?.value;
  return verifyToken(token);
}

// Add new user
export async function POST(request) {
  const user = await checkAdmin();
  if (!user || user.role !== 'admin')
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { username, password, full_name, role } = await request.json();
  const password_hash = await bcrypt.hash(password, 10);

  await pool.query(
    'INSERT INTO users (username, password_hash, full_name, role) VALUES (?, ?, ?, ?)',
    [username, password_hash, full_name, role]
  );

  return NextResponse.json({ success: true });
}

// Delete user
export async function DELETE(request) {
  const user = await checkAdmin();
  if (!user || user.role !== 'admin')
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { user_id } = await request.json();
  await pool.query('DELETE FROM users WHERE user_id = ?', [user_id]);
  return NextResponse.json({ success: true });
}