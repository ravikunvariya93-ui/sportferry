import mongoose from 'mongoose';
import { COMMISSION_PERCENT } from '../lib/constants';

const BookingSchema = new mongoose.Schema({
  venue: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Venue',
    required: true,
  },
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: false, // Optional for OFFLINE bookings
  },
  bookingType: {
    type: String,
    enum: ['ONLINE', 'OFFLINE'],
    default: 'ONLINE',
  },
  offlineCustomerName: {
    type: String,
  },
  offlineCustomerPhone: {
    type: String,
  },
  date: {
    type: Date,
    required: true,
  },
  startTime: {
    type: String, // e.g., "18:00"
    required: true,
  },
  endTime: {
    type: String, // e.g., "19:00"
    required: true,
  },
  totalAmount: {
    type: Number,
    required: false, // Optional for OFFLINE blocks
    default: 0,
  },
  status: {
    type: String,
    enum: ['PENDING', 'CONFIRMED', 'CANCELLED', 'PAYMENT_PENDING'],
    default: 'PENDING',
  },
  sport: {
    type: String,
    required: [true, 'Please specify the sport for this booking.'],
  },
  classification: {
    type: String,
    enum: ['SOLO', 'TEAM', 'GROUP'],
    default: 'SOLO',
  },
  playersCount: {
    type: Number,
    default: 1,
    min: 1,
  },
  // Optional, one entry per player. Index i matches the participant seat i.
  playerNames: {
    type: [String],
    default: [],
  },
  teamSide: {
    type: Number,
    enum: [1, 2],
    default: 1,
  },
  turf: {
    type: Number,
    default: 1,
    min: 1,
  },
  paymentId: {
    type: String,
  },
  razorpayOrderId: {
    type: String,
  },
  razorpaySignature: {
    type: String,
  },
  // ── Commission Fields ─────────────────────────────────────────────────
  // Snapshot of the platform rate at booking time. New bookings use the
  // shared constant; older documents keep their own recorded rate.
  commissionPercent: {
    type: Number,
    default: COMMISSION_PERCENT,
  },
  commissionAmount: {
    type: Number,
    default: 0,
  },
  // ── Multi-slot Booking Group ──────────────────────────────────────────
  groupId: {
    type: String, // UUID linking bookings made in a single multi-slot purchase
  },
  // ── Cancellation Policy Fields ───────────────────────────────────────
  cancelledBy: {
    type: String,
    enum: ['PLAYER', 'VENDOR', 'ADMIN'],
  },
  cancelledAt: {
    type: Date,
  },
  cancellationReason: {
    type: String,
    maxlength: 500,
  },
  refundPercent: {
    type: Number,
    default: 0,
    min: 0,
    max: 100,
  },
  refundAmount: {
    type: Number,
    default: 0,
    min: 0,
  },
  // Whether the refund actually left the merchant. `refundAmount` is only the
  // intended amount — money moves when Razorpay confirms it.
  refundStatus: {
    type: String,
    enum: ['NONE', 'PENDING', 'COMPLETED', 'FAILED'],
    default: 'NONE',
  },
  refundId: {
    type: String,
  },
  // Gateway error from the last attempt — never infer this from the status.
  refundError: {
    type: String,
    maxlength: 500,
  },
  // Automatic retry schedule for a failed refund.
  refundAttempts: {
    type: Number,
    default: 0,
    min: 0,
  },
  refundLastAttemptAt: {
    type: Date,
  },
  refundNextAttemptAt: {
    type: Date,
  },
  // ── Venue check-in (scanned at the gate) ──────────────────────────────
  checkedInAt: {
    type: Date,
  },
}, {
  timestamps: true,
});

BookingSchema.index({ venue: 1, date: 1, startTime: 1, endTime: 1, turf: 1 });
BookingSchema.index({ user: 1, date: -1 });
BookingSchema.index({ status: 1, date: 1 });
BookingSchema.index({ status: 1, createdAt: 1 }); // expired-hold cleanup
BookingSchema.index({ paymentId: 1 }); // Razorpay refund webhook lookup
BookingSchema.index({ refundStatus: 1, refundNextAttemptAt: 1 }); // refund retry queue
BookingSchema.index({ razorpayOrderId: 1 });
BookingSchema.index({ groupId: 1 });

export default (mongoose.models && mongoose.models.Booking) || mongoose.model('Booking', BookingSchema);
