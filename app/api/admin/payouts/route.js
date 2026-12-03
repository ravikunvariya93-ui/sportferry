import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/apiGuards';
import { apiError, forbidden, badRequest, notFound, conflict } from '@/lib/apiResponse';
import dbConnect from '@/lib/mongodb';
import Booking from '@/models/Booking';
import User from '@/models/User';
import Withdrawal from '@/models/Withdrawal';
import PayoutBatch from '@/models/PayoutBatch';
import { COMMISSION_PERCENT } from '@/lib/constants';
import { payablesFromAggregates, settledAmountForVendor } from '@/lib/payouts';
import { runBookingTransaction, lockVendorSettlement, BookingError } from '@/lib/bookingTransactions';
import { recordAudit } from '@/lib/auditLog';

/** Per-vendor pending payables from confirmed online bookings minus settled amounts. */
async function pendingPayables(session) {
  const withSession = (query) => (session ? query.session(session) : query);

  // Group in MongoDB: one row per owner instead of every booking in memory.
  // commissionAmount is snapshotted per booking, so summing it here keeps
  // history fixed when the platform rate changes.
  const bookings = await withSession(Booking.aggregate([
    { $match: { status: 'CONFIRMED', bookingType: 'ONLINE' } },
    { $lookup: { from: 'venues', localField: 'venue', foreignField: '_id', as: 'v' } },
    { $unwind: '$v' },
    { $group: {
      _id: '$v.owner',
      bookings: { $sum: 1 },
      gross: { $sum: { $ifNull: ['$totalAmount', 0] } },
      commission: { $sum: { $ifNull: [
        '$commissionAmount',
        { $multiply: [{ $ifNull: ['$totalAmount', 0] }, { $divide: [{ $ifNull: ['$commissionPercent', COMMISSION_PERCENT] }, 100] }] },
      ] } },
      venueName: { $first: '$v.name' },
    } },
    { $project: {
      _id: 0, vendorId: '$_id', bookings: 1, gross: 1, commission: 1, venueName: 1,
    } },
  ]));

  const [batches, withdrawals, users] = await Promise.all([
    withSession(PayoutBatch.find({}).select('vendor net settledAmount status')).lean(),
    withSession(Withdrawal.find({}).select('vendor netAmount status')).lean(),
    withSession(User.find({ role: 'VENDOR' }).select('name email bankDetails')).lean(),
  ]);

  const settledByVendor = {};
  const vendorIds = new Set([
    ...batches.map(b => b.vendor?.toString()),
    ...withdrawals.map(w => w.vendor?.toString()),
  ]);
  for (const vendorId of vendorIds) {
    if (!vendorId) continue;
    settledByVendor[vendorId] = settledAmountForVendor({
      batches: batches.filter(b => b.vendor?.toString() === vendorId),
      withdrawals: withdrawals.filter(w => w.vendor?.toString() === vendorId),
    });
  }

  const userMap = {};
  users.forEach(u => { userMap[u._id.toString()] = u; });

  const rows = payablesFromAggregates(bookings, settledByVendor).map(r => {
    const u = userMap[r.vendorId];
    const bank = u?.bankDetails || {};
    return {
      vendorId: r.vendorId,
      vendorName: u?.name || 'Unknown vendor',
      vendorEmail: u?.email || '',
      venueName: r.venueName,
      bookings: r.bookings,
      gross: r.gross,
      commission: r.commission,
      net: r.net,
      payable: r.payable,
      bank: {
        accountNumber: bank.accountNumber ? `****${String(bank.accountNumber).slice(-4)}` : '',
        bankName: bank.bankName || '',
      },
      status: r.payable > 0 ? 'PENDING' : 'COMPLETED',
    };
  }).filter(r => r.bookings > 0);

  return rows;
}

export async function GET(request) {
  try {
    const session = await requireAdmin();
    if (!session) return forbidden();

    const format = new URL(request.url).searchParams.get('format');
    await dbConnect();

    const [rows, batches] = await Promise.all([
      pendingPayables(),
      PayoutBatch.find({}).populate('vendor', 'name email').sort({ createdAt: -1 }).limit(100).lean(),
    ]);

    if (format === 'csv') {
      const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const lines = ['Vendor,Bank,Bank Account,Bookings,Gross,Commission,Payable,Status',
        ...rows.map(r => [r.vendorName, r.bank?.bankName, r.bank?.accountNumber, r.bookings, r.gross, r.commission, r.payable, r.status].map(cell).join(','))];
      return new NextResponse(lines.join('\n'), {
        status: 200,
        headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="settlement-report.csv"' },
      });
    }

    const pending = rows.filter(r => r.payable > 0);
    const kpis = {
      gross: rows.reduce((s, r) => s + r.gross, 0),
      commission: rows.reduce((s, r) => s + r.commission, 0),
      payable: rows.reduce((s, r) => s + r.payable, 0),
      pendingCount: pending.length,
      commissionPercent: COMMISSION_PERCENT,
    };

    return NextResponse.json({
      kpis,
      vendors: rows,
      batches: batches.map(b => ({
        id: b._id.toString(),
        vendorName: b.vendor?.name || 'Unknown',
        vendorId: b.vendor?._id?.toString() || null,
        bookingsCount: b.bookingsCount,
        gross: b.gross,
        commission: b.commission,
        net: b.net,
        settledAmount: b.settledAmount ?? b.net,
        status: b.status,
        method: b.method,
        reference: b.reference || '',
        periodStart: b.periodStart,
        periodEnd: b.periodEnd,
        processedAt: b.processedAt,
      })),
    });
  } catch (error) {
    return apiError(error, 'GET /api/admin/payouts');
  }
}

export async function POST(request) {
  try {
    const session = await requireAdmin();
    if (!session) return forbidden();

    const { vendorIds, method = 'AUTOMATED', reference = '' } = await request.json();
    if (!Array.isArray(vendorIds) || vendorIds.length === 0) {
      return badRequest('Select at least one vendor.');
    }
    if (method === 'MANUAL' && !String(reference).trim()) {
      return badRequest('A reference number is required for a manual transfer.');
    }

    await dbConnect();

    const vendorIdStrings = [...new Set(vendorIds.map(String))].sort();

    // The payable is read and the batch inserted inside one transaction, and
    // every vendor's settlement lock is touched first. Two admins settling the
    // same vendor at once therefore collide on that lock instead of both
    // reading the full outstanding balance and both inserting a batch.
    const created = await runBookingTransaction(async (tx) => {
      for (const vendorId of vendorIdStrings) {
        await lockVendorSettlement(vendorId, tx);
      }

      const rows = await pendingPayables(tx);
      const selected = rows.filter(r => vendorIdStrings.includes(r.vendorId) && r.payable > 0);
      if (!selected.length) return [];

      const now = new Date();
      const periodStart = new Date(now);
      periodStart.setDate(periodStart.getDate() - 30);

      const users = await User.find({ _id: { $in: selected.map(s => s.vendorId) } })
        .select('bankDetails')
        .session(tx)
        .lean();
      const bankMap = {};
      users.forEach(u => { bankMap[u._id.toString()] = u.bankDetails || {}; });

      const docs = selected.map(s => ({
        vendor: s.vendorId,
        periodStart,
        periodEnd: now,
        bookingsCount: s.bookings,
        gross: s.gross,
        commission: s.commission,
        net: s.net,
        // This batch settles the outstanding payable, which may be less than the
        // period net when earnings were already partly paid out.
        settledAmount: s.payable,
        bankAccountSnapshot: bankMap[s.vendorId] || {},
        // AUTOMATED records the settlement as in-flight (the bank transfer happens
        // out of band); MANUAL with a reference is marked paid immediately.
        status: method === 'MANUAL' ? 'COMPLETED' : 'PROCESSING',
        method,
        reference: String(reference).trim(),
        createdBy: session.user.id,
        processedAt: method === 'MANUAL' ? now : undefined,
      }));

      return PayoutBatch.insertMany(docs, { session: tx });
    });

    if (!created.length) return badRequest('Nothing payable for the selected vendors.');

    // One audit row per settlement: batches only *record* that money was paid,
    // so this log is the only independent trace of the decision.
    for (const batch of created) {
      await recordAudit(session, {
        action: 'payout.settle',
        entity: 'PayoutBatch',
        entityId: batch._id.toString(),
        meta: { vendor: String(batch.vendor), amount: batch.settledAmount, method, reference: batch.reference || '' },
      });
    }

    return NextResponse.json({
      created: created.length,
      total: created.reduce((sum, b) => sum + (b.settledAmount || 0), 0),
    }, { status: 201 });
  } catch (error) {
    if (error instanceof BookingError) {
      return NextResponse.json({ message: error.message }, { status: error.status });
    }
    return apiError(error, 'POST /api/admin/payouts');
  }
}

export async function PATCH(request) {
  try {
    const session = await requireAdmin();
    if (!session) return forbidden();

    const { batchId, status, reference } = await request.json();
    if (!batchId || !['COMPLETED', 'FAILED'].includes(status)) {
      return badRequest('batchId and a valid status are required.');
    }

    await dbConnect();
    const existing = await PayoutBatch.findById(batchId);
    if (!existing) return notFound('Payout not found.');

    // Settled money must not be re-opened: flipping a COMPLETED batch to FAILED
    // would drop it out of the settled total and make the vendor payable again,
    // so the same earnings could be paid twice. Only in-flight batches move on.
    if (existing.status !== 'PROCESSING') {
      return badRequest(`A ${existing.status} payout can no longer change status.`);
    }

    const update = { status };
    if (status === 'COMPLETED') update.processedAt = new Date();
    if (reference !== undefined) update.reference = String(reference).trim();

    // Conditional update so a concurrent change cannot slip past the check.
    const batch = await PayoutBatch.findOneAndUpdate(
      { _id: batchId, status: 'PROCESSING' },
      { $set: update },
      { new: true }
    );
    if (!batch) return conflict('This payout was already updated.');

    // Status changes reopen or close settled money — always trace them.
    await recordAudit(session, {
      action: 'payout.status',
      entity: 'PayoutBatch',
      entityId: batch._id.toString(),
      meta: { from: existing.status, to: batch.status, amount: batch.settledAmount ?? batch.net ?? 0 },
    });

    return NextResponse.json({ id: batch._id.toString(), status: batch.status });
  } catch (error) {
    return apiError(error, 'PATCH /api/admin/payouts');
  }
}
