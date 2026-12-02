import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/apiGuards';
import { apiError, forbidden, badRequest, notFound } from '@/lib/apiResponse';
import dbConnect from '@/lib/mongodb';
import Withdrawal from '@/models/Withdrawal';
import { parseListParams } from '@/lib/apiParams';
import { recordAudit } from '@/lib/auditLog';

export async function GET(request) {
  try {
    const session = await requireAdmin();
    if (!session) return forbidden();

    const { page, limit, skip, query } = parseListParams(request, { limit: 25, filters: ['status'] });

    await dbConnect();

    const [withdrawals, total] = await Promise.all([
      Withdrawal.find(query)
        .populate('vendor', 'name email phone')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Withdrawal.countDocuments(query),
    ]);

    return NextResponse.json({
      withdrawals: withdrawals.map(w => ({
        id: w._id.toString(),
        vendorName: w.vendor?.name || 'Unknown',
        vendorId: w.vendor?._id?.toString() || null,
        vendorEmail: w.vendor?.email || '',
        amount: w.amount,
        commissionDeducted: w.commissionDeducted,
        netAmount: w.netAmount,
        status: w.status,
        month: w.month,
        year: w.year,
        requestedAt: w.requestedAt,
        processedAt: w.processedAt,
        adminNotes: w.adminNotes,
        vendorNotes: w.vendorNotes,
      })),
      total,
      page,
      totalPages: Math.ceil(total / limit),
    });
  } catch (error) {
    return apiError(error, 'GET /api/admin/withdrawals');
  }
}

export async function PATCH(request) {
  try {
    const session = await requireAdmin();
    if (!session) return forbidden();

    const { withdrawalId, status, adminNotes } = await request.json();
    if (!withdrawalId || !status) {
      return badRequest('withdrawalId and status are required');
    }
    if (!['PROCESSING', 'COMPLETED', 'REJECTED'].includes(status)) {
      return badRequest('Invalid status');
    }

    await dbConnect();

    const withdrawal = await Withdrawal.findById(withdrawalId);
    if (!withdrawal) return notFound('Not found');

    // Once a withdrawal is paid it cannot be undone here, and a request can be
    // rejected at any point before payment — otherwise one stuck in PROCESSING
    // could never be released and its amount stays deducted forever.
    if (withdrawal.status === 'COMPLETED') {
      return badRequest('A completed withdrawal can no longer change status.');
    }
    if (withdrawal.status === 'REJECTED') {
      return badRequest('This withdrawal was already rejected.');
    }

    withdrawal.status = status;
    if (adminNotes) withdrawal.adminNotes = adminNotes;
    if (status === 'COMPLETED' || status === 'REJECTED') {
      withdrawal.processedAt = new Date();
    }

    await withdrawal.save();

    // A decision here changes what the vendor is still owed.
    await recordAudit(session, {
      action: 'withdrawal.status',
      entity: 'Withdrawal',
      entityId: withdrawal._id.toString(),
      meta: { vendor: String(withdrawal.vendor), amount: withdrawal.netAmount, status: withdrawal.status },
    });

    return NextResponse.json({ id: withdrawal._id.toString(), status: withdrawal.status });
  } catch (error) {
    return apiError(error, 'PATCH /api/admin/withdrawals');
  }
}
