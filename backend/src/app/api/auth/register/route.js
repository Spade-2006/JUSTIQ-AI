import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import User from '@/models/User';
import { hashPassword, signToken, getAuthCookieOptions } from '@/utils/authUtils';
import { sanitizeDocument } from '@/utils/dbUtils';
import { checkRateLimit, getClientIp } from '@/utils/rateLimiter';

export async function POST(request)
{
  // 1. Rate limiting (higher limit in development/test to support test suites)
  const clientIp = getClientIp(request);
  const isLocal = clientIp === '127.0.0.1' || clientIp === '::1' || clientIp === 'localhost';
  const maxAttempts = (process.env.NODE_ENV === 'production' && !isLocal) ? 10 : 200;
  const rateLimit = checkRateLimit(`reg:${clientIp}`, maxAttempts, 15 * 60 * 1000);
  if (!rateLimit.allowed)
  {
    return NextResponse.json(
      {
        success: false,
        error: 'Too many registration attempts. Please try again later.',
        code: 'RATE_LIMIT_EXCEEDED',
      },
      { status: 429 }
    );
  }

  try
  {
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

    const { email, password } = body;
    const fullName = body.fullName || body.name;

    // 2. Input validation
    if (!fullName || typeof fullName !== 'string' || fullName.trim().length < 2)
    {
      return NextResponse.json(
        { success: false, error: 'Full name is required (minimum 2 characters).' },
        { status: 400 }
      );
    }

    if (!email || typeof email !== 'string')
    {
      return NextResponse.json(
        { success: false, error: 'Valid email address is required.' },
        { status: 400 }
      );
    }

    const cleanEmail = email.trim().toLowerCase();
    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    if (!emailRegex.test(cleanEmail))
    {
      return NextResponse.json(
        { success: false, error: 'Invalid email address format.' },
        { status: 400 }
      );
    }

    if (!password || typeof password !== 'string' || password.length < 6)
    {
      return NextResponse.json(
        { success: false, error: 'Password is required and must be at least 6 characters long.' },
        { status: 400 }
      );
    }

    // 3. Connect DB
    await connectDB();

    // 4. Duplicate email check
    const existingUser = await User.findOne({ email: cleanEmail }).exec();
    if (existingUser)
    {
      return NextResponse.json(
        {
          success: false,
          error: 'An account with this email address already exists. Please sign in instead.',
          code: 'ACCOUNT_EXISTS',
        },
        { status: 409 }
      );
    }

    // 5. Hash password with bcrypt
    const passwordHash = await hashPassword(password);

    // 6. Security: Always enforce default 'Lawyer' role on public registration
    // Users cannot assign themselves 'Admin' or 'Court Official' via the public API
    const user = await User.create({
      fullName: fullName.trim(),
      email: cleanEmail,
      passwordHash,
      role: 'Lawyer',
      accountStatus: 'Active',
    });

    const sanitizedUser = sanitizeDocument(user);

    // 7. Generate JWT token and set HTTP-only cookie for immediate session activation
    const token = signToken({
      userId: user._id.toString(),
      email: user.email,
      role: user.role,
    });

    const response = NextResponse.json(
      {
        success: true,
        message: 'Account registered successfully. You can now sign in.',
        user: sanitizedUser,
        token,
      },
      { status: 201 }
    );

    const cookieOptions = getAuthCookieOptions(false);
    response.cookies.set(cookieOptions.name, token, cookieOptions);

    return response;
  }
  catch (err)
  {
    console.error('Registration error:', err);
    return NextResponse.json(
      {
        success: false,
        error: 'An internal error occurred during registration. Please try again.',
      },
      { status: 500 }
    );
  }
}
