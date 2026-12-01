import { NextResponse } from 'next/server';
import { requireAuth } from '@/middleware/auth';
import { connectDB } from '@/lib/db';
import User from '@/models/User';
import { sanitizeDocument } from '@/utils/dbUtils';

// GET /api/auth/me
// Retrieves current authenticated user profile.
export async function GET(request)
{
  try
  {
    const user = await requireAuth(request);
    return NextResponse.json({
      success: true,
      user,
    });
  }
  catch (err)
  {
    return NextResponse.json(
      {
        success: false,
        error: err.message || 'Authentication required.',
        code: err.code || 'UNAUTHORIZED',
      },
      { status: err.status || 401 }
    );
  }
}

// PATCH /api/auth/me
// Updates current authenticated user profile details (fullName).
// Note: Role and accountStatus cannot be self-elevated.
export async function PATCH(request)
{
  try
  {
    const authUser = await requireAuth(request);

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

    const { fullName } = body;

    if (!fullName || typeof fullName !== 'string' || fullName.trim().length < 2)
    {
      return NextResponse.json(
        { success: false, error: 'Full name must be at least 2 characters.' },
        { status: 400 }
      );
    }

    await connectDB();
    const updated = await User.findByIdAndUpdate(
      authUser.id,
      { $set: { fullName: fullName.trim() } },
      { new: true, runValidators: true }
    ).exec();

    return NextResponse.json({
      success: true,
      message: 'Profile updated successfully.',
      user: sanitizeDocument(updated),
    });
  }
  catch (err)
  {
    console.error('Update profile error:', err);
    return NextResponse.json(
      {
        success: false,
        error: err.message || 'Failed to update profile.',
      },
      { status: err.status || 500 }
    );
  }
}
