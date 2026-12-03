import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/apiGuards';
import { claimBooking } from '@/lib/bookingClaims';
import { apiError, forbidden, badRequest } from '@/lib/apiResponse';
import dbConnect from '@/lib/mongodb';
import Booking from '@/models/Booking';
import { executeRefund } from '@/lib/refunds';
import { refundFieldsAfterAttempt } from '@/lib/refundQueue';
import { bookingRef } from '@/lib/bookingRef';
import { recordAudit } from '@/lib/auditLog';

/**
 * Map a booking's refundStatus onto the refund-queue status. `NONE` means no
 * refund was ever recorded (offline walk-in / no-refund tier) — that is not
 * money owed, so it must not inflate the pending queue.
 */
function refundQueueStatus(refundStatus) {
  if (refundStatus === 'COMPLETED') return 'COMPLETED';
  if (refundStatus === 'FAILED') return 'FAILED';
  if (refundStatus === 'PENDING') return 'PENDING';
  return 'NONE';
}

export async function GET(request) {
  try {
    const session = await requireAdmin();
    if (!session) return forbidden();

    const format = new URL(request.url).searchParams.get('format');
    await dbConnect();

    // Only cancellations that actually owe money belong in a refund queue.
    // Offline walk-ins and no-refund-tier cancellations have refundAmount 0 and
    // used to sit here as "PENDING" forever, so the pending total never reached 0.
    const bookings = await Booking.find({
      status: 'CANCELLED',
      refundAmount: { $gt: 0 },
    })
      .populate('venue', 'name')
      .populate('user', 'name')
      .sort({ cancelledAt: -1 })
      .limit(300)
      .lean();

    const rows = bookings.map(b => ({
      id: b._id.toString(),
      ref: bookingRef(b._id),
      userName: b.user?.name || b.offlineCustomerName || 'Walk-in',
      venueName: b.venue?.name || 'N/A',
      turf: b.turf || 1,
      classification: b.classification || 'SOLO',
      bookingType: b.bookingType,
      amount: b.totalAmount || 0,
      refundAmount: b.refundAmount || 0,
      method: b.paymentId ? 'Razorpay' : '—',
      reason: b.cancellationReason || b.cancelledBy || '',
      refundStatus: b.refundStatus || 'NONE',
      status: refundQueueStatus(b.refundStatus),
      paymentId: b.paymentId || '',
      refundError: b.refundError || '',
      refundAttempts: b.refundAttempts || 0,
      refundNextAttemptAt: b.refundNextAttemptAt || null,
    }));

    if (format === 'csv') {
      const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const lines = ['Booking ID,Player,Venue,Turf,Type,Amount,Refund Amount,Method,Reason,Status,Error,Attempts,Next Attempt',
        ...rows.map(r => [r.ref, r.userName, r.venueName, r.turf, r.classification, r.amount, r.refundAmount, r.method, r.reason, r.status, r.refundError, r.refundAttempts, r.refundNextAttemptAt || ''].map(cell).join(','))];
      return new NextResponse(lines.join('\n'), {
        status: 200,
        headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="refund-report.csv"' },
      });
    }

    const kpis = {
      refundable: rows.filter(r => r.status === 'PENDING').reduce((s, r) => s + r.refundAmount, 0),
      cancelledBookings: rows.length,
      processed: rows.filter(r => r.status === 'COMPLETED').reduce((s, r) => s + r.refundAmount, 0),
      pendingCount: rows.filter(r => r.status === 'PENDING').length,
      failedAmount: rows.filter(r => r.status === 'FAILED').reduce((s, r) => s + r.refundAmount, 0),
      failedCount: rows.filter(r => r.status === 'FAILED').length,
    };
    const counts = {
      ALL: rows.length,
      PENDING: kpis.pendingCount,
      COMPLETED: rows.filter(r => r.status === 'COMPLETED').length,
      FAILED: rows.filter(r => r.status === 'FAILED').length,
    };

    return NextResponse.json({ refunds: rows, kpis, counts });
  } catch (error) {
    return apiError(error, 'GET /api/admin/refunds');
  }
}

export async function POST(request) {
  try {
    const session = await requireAdmin();
    if (!session) return forbidden();

    const { bookingIds } = await request.json();
    if (!Array.isArray(bookingIds) || bookingIds.length === 0) {
      return badRequest('Select at least one booking.');
    }

    await dbConnect();
    let completed = 0;
    let failed = 0;
    let skipped = 0;

    for (const id of bookingIds) {
      if (!/^[a-f\d]{24}$/i.test(String(id))) { skipped += 1; continue; }

      // Claim the booking atomically so two admins (or a retry) can never refund
      // the same payment twice.
      const claimed = await claimBooking(
        {
          _id: id,
          status: 'CANCELLED',
          bookingType: 'ONLINE',
          paymentId: { $ne: null },
          refundAmount: { $gt: 0 },
          refundStatus: { $ne: 'COMPLETED' },
        },
        { refundStatus: 'PENDING' }
      );
      if (!claimed) { skipped += 1; continue; }

      const result = await executeRefund(claimed, claimed.refundAmount);
      await Booking.updateOne(
        { _id: id },
        { $set: refundFieldsAfterAttempt(result, claimed.refundAttempts || 0) }
      );

      if (result.status === 'COMPLETED') completed += 1;
      else if (result.status === 'FAILED') failed += 1;
      else skipped += 1;

      // Money left the merchant — keep an independent record of who did it.
      await recordAudit(session, {
        action: 'refund.execute',
        entity: 'Booking',
        entityId: id,
        meta: { amount: claimed.refundAmount, status: result.status, refundId: result.refundId || null },
      });
    }

    return NextResponse.json({ completed, failed, skipped });
  } catch (error) {
    return apiError(error, 'POST /api/admin/refunds');
  }
}
