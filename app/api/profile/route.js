import { auth } from '@/lib/auth';
import { apiError, unauthorized, badRequest, notFound } from '@/lib/apiResponse';
import dbConnect from '@/lib/mongodb';
import User from '@/models/User';
import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { isValidPhone, NAME_MAX } from '@/lib/validation';
import { normalizePhone } from '@/lib/phone';

export async function PATCH(request) {
  const session = await auth();
  if (!session) {
    return unauthorized('Unauthorized');
  }

  await dbConnect();

  try {
    const body = await request.json();
    const { name, phone, city } = body;

    // Build update object — only include fields that are provided
    const update = {};
    if (name !== undefined) update.name = String(name).trim().slice(0, NAME_MAX);
    if (phone !== undefined) update.phone = normalizePhone(String(phone).trim());
    if (city !== undefined) update.city = String(city).trim().slice(0, 80);

    if (Object.keys(update).length === 0) {
      return badRequest('No fields to update.');
    }

    if (update.name !== undefined && update.name.length === 0) {
      return badRequest('Name cannot be empty.');
    }
    // The same field is validated during vendor onboarding — keep one rule.
    if (update.phone !== undefined && !isValidPhone(update.phone)) {
      return badRequest('Enter a valid mobile number for the selected country.');
    }

    const updatedUser = await User.findByIdAndUpdate(
      session.user.id,
      { $set: update },
      { new: true, runValidators: true }
    ).lean();

    if (!updatedUser) {
      return notFound('User not found.');
    }

    return NextResponse.json({
      message: 'Profile updated successfully.',
      user: {
        name: updatedUser.name,
        phone: updatedUser.phone || '',
        city: updatedUser.city || '',
      },
    });
  } catch (error) {
    console.error('Profile update error:', error);
    return NextResponse.json({ message: 'Failed to update profile.' }, { status: 500 });
  }
}

export async function DELETE(request) {
  const session = await auth();
  if (!session) {
    return unauthorized('Unauthorized');
  }

  try {
    const body = await request.json().catch(() => ({}));

    await dbConnect();
    const user = await User.findById(session.user.id);
    if (!user) {
      return notFound('User not found.');
    }

    // Confirm identity when the account has a password.
    if (user.password) {
      const ok = body.password && await bcrypt.compare(body.password, user.password);
      if (!ok) {
        return badRequest('Password is incorrect.');
      }
    }

    const Venue = (await import('@/models/Venue')).default;
    const Booking = (await import('@/models/Booking')).default;

    const ownedVenues = await Venue.countDocuments({ owner: user._id });
    if (ownedVenues > 0) {
      return badRequest(`You still own ${ownedVenues} venue(s). Delete them before deleting your account.`);
    }

    await Booking.deleteMany({ user: user._id });
    await User.findByIdAndDelete(user._id);

    return NextResponse.json({ message: 'Account deleted.' });
  } catch (error) {
    return apiError(error, 'DELETE /api/profile', { message: 'Failed to delete account.' });
  }
}
