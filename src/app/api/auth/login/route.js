import { NextResponse } from 'next/server';
import pool from '@/lib/db';
import bcrypt from 'bcryptjs';
import { signToken } from '@/lib/auth';

export async function POST(request) {
  const { username, password } = await request.json();

  try {
    const [rows] = await pool.query(
      'SELECT * FROM users WHERE username = ?', [username]
    );

    if (rows.length === 0) {
      return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
    }

    const user = rows[0];
    const valid = await bcrypt.compare(password, user.password_hash);

    if (!valid) {
      return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
    }

    const token = signToken({
      userId: user.user_id,
      username: user.username,
      role: user.role,
      fullName: user.full_name,
    });

    const response = NextResponse.json({
      success: true,
      role: user.role,
      fullName: user.full_name,
    });

    response.cookies.set('token', token, {
      httpOnly: true,
      maxAge: 60 * 60 * 8,
      path: '/',
    });

    return response;
  } catch (err) {
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}