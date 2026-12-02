import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/apiGuards';
import { apiError, forbidden } from '@/lib/apiResponse';
import { parseListParams } from '@/lib/apiParams';
import dbConnect from '@/lib/mongodb';
import AuditLog from '@/models/AuditLog';

/** Read the append-only admin audit log. */
export async function GET(request) {
  try {
    if (!(await requireAdmin())) return forbidden();

    const { page, limit, skip, searchParams } = parseListParams(request, { limit: 50 });
    const action = searchParams.get('action') || '';

    await dbConnect();

    const query = {};
    if (action) query.action = action;

    const [entries, total] = await Promise.all([
      AuditLog.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      AuditLog.countDocuments(query),
    ]);

    return NextResponse.json({
      entries: entries.map(e => ({
        id: e._id.toString(),
        actorName: e.actorName || 'Unknown admin',
        action: e.action,
        entity: e.entity,
        entityId: e.entityId,
        meta: e.meta || {},
        createdAt: e.createdAt,
      })),
      total,
      page,
      totalPages: Math.ceil(total / limit),
    });
  } catch (error) {
    return apiError(error, 'GET /api/admin/audit');
  }
}
