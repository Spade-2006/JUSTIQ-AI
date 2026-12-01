import { NextResponse } from 'next/server';
import { requireAuth } from '@/middleware/auth';
import { connectDB } from '@/lib/db';
import User from '@/models/User';
import { comparePassword, hashPassword } from '@/utils/authUtils';
import { checkRateLimit, getClientIp } from '@/utils/rateLimiter';

// PATCH /api/auth/change-password
// Allows an authenticated user to change their account password.
// Enforces verification of the current password, validates new password strength,
// and applies rate-limiting to prevent brute force attacks on current password.
export async function PATCH(request)
{
  try
  {
    const authUser = await requireAuth(request);

    // Rate limiting: max 5 password change attempts per 15 minutes per user/IP
    const clientIp = getClientIp(request);
    const maxAttempts = process.env.NODE_ENV === 'production' ? 5 : 50;
    const rateLimit = checkRateLimit(`pwd:${clientIp}:${authUser.id}`, maxAttempts, 15 * 60 * 1000);
    if (!rateLimit.allowed)
    {
      return NextResponse.json(
        {
          success: false,
          error: 'Too many password change attempts. Please wait before trying again.',
          code: 'RATE_LIMIT_EXCEEDED',
          retryAfter: rateLimit.retryAfterSeconds,
        },
        {
          status: 429,
          headers: { 'Retry-After': String(rateLimit.retryAfterSeconds) },
        }
      );
    }

    let body;
    try
    {
      body = await request.json();
    }
    catch
    {
      return NextResponse.json(
        { success: false, error: 'Invalid request body. Expected JSON.' },
        { status: 400 }
      );
    }

    const { currentPassword, newPassword } = body;

    // Input validation
    if (!currentPassword || typeof currentPassword !== 'string')
    {
      return NextResponse.json(
        { success: false, error: 'Current password is required.' },
        { status: 400 }
      );
    }

    if (!newPassword || typeof newPassword !== 'string' || newPassword.length < 6)
    {
      return NextResponse.json(
        { success: false, error: 'New password must be at least 6 characters long.' },
        { status: 400 }
      );
    }

    if (currentPassword === newPassword)
    {
      return NextResponse.json(
        { success: false, error: 'New password cannot be the same as the current password.' },
        { status: 400 }
      );
    }

    await connectDB();

    // Fetch user with passwordHash included explicitly
    const user = await User.findById(authUser.id).select('+passwordHash').exec();
    if (!user)
    {
      return NextResponse.json(
        { success: false, error: 'User record not found.' },
        { status: 404 }
      );
    }

    // Verify current password
    const isMatch = await comparePassword(currentPassword, user.passwordHash);
    if (!isMatch)
    {
      return NextResponse.json(
        { success: false, error: 'Current password does not match.' },
        { status: 401 }
      );
    }

    // Hash new password and save
    const newPasswordHash = await hashPassword(newPassword);
    user.passwordHash = newPasswordHash;
    await user.save();

    return NextResponse.json({
      success: true,
      message: 'Password changed successfully.',
    });
  }
  catch (err)
  {
    console.error('Change password error:', err);
    return NextResponse.json(
      {
        success: false,
        error: err.message || 'Failed to change password.',
        code: err.code || 'INTERNAL_ERROR',
      },
      { status: err.status || 500 }
    );
  }
}
