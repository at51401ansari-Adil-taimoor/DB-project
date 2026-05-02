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

  const [requests] = await pool.query(`
    SELECT ar.*, u.full_name as requester_name, u.role as requester_role
    FROM approval_requests ar
    LEFT JOIN users u ON ar.requested_by = u.user_id
    ORDER BY ar.requested_at DESC
  `);
  return NextResponse.json({ requests });
}

export async function PUT(request) {
  const user = await checkAdmin();
  if (!user || user.role !== 'admin')
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { request_id, status } = await request.json();

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    await conn.query(
      'UPDATE approval_requests SET status = ?, reviewed_by = ?, reviewed_at = NOW() WHERE request_id = ?',
      [status, user.userId, request_id]
    );

    if (status === 'approved') {
      const [[req]] = await conn.query(
        'SELECT * FROM approval_requests WHERE request_id = ?',
        [request_id]
      );

      if (req.request_type === 'resource_distribution' && req.reference_id) {
        await conn.query(
          'UPDATE allocations SET status = ? WHERE allocation_id = ?',
          ['approved', req.reference_id]
        );
      }

      if (req.request_type === 'rescue_deployment' && req.reference_id) {
        await conn.query(
          'UPDATE rescue_teams SET status = ? WHERE team_id = ?',
          ['assigned', req.reference_id]
        );
      }

      if (req.request_type === 'financial_approval' && req.reference_id) {
        await conn.query(
          'UPDATE transactions SET status = ? WHERE transaction_id = ?',
          ['approved', req.reference_id]
        );
      }
    }

    await conn.commit();
    return NextResponse.json({ success: true });
  } catch (err) {
    await conn.rollback();
    return NextResponse.json({ error: 'Transaction failed', details: err.message }, { status: 500 });
  } finally {
    conn.release();
  }
}