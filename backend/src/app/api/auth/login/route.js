import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import User from '@/models/User';
import { comparePassword, signToken, getAuthCookieOptions } from '@/utils/authUtils';
import { sanitizeDocument } from '@/utils/dbUtils';
import { checkRateLimit, getClientIp } from '@/utils/rateLimiter';

export async function POST(request)
{
  // 1. Rate limiting (max 5 login attempts per minute per IP to prevent brute forcing)
  const clientIp = getClientIp(request);
  const isLocal = clientIp === '127.0.0.1' || clientIp === '::1' || clientIp === 'localhost';
  const maxAttempts = (process.env.NODE_ENV === 'production' && !isLocal) ? 5 : 200;
  const rateLimit = checkRateLimit(`login:${clientIp}`, maxAttempts, 60 * 1000);
  if (!rateLimit.allowed)
  {
    return NextResponse.json(
      {
        success: false,
        error: 'Too many sign-in attempts. Please wait 1 minute before trying again.',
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

    // 2. Validate input
    if (!email || !password)
    {
      return NextResponse.json(
        { success: false, error: 'Email and password are required.' },
        { status: 400 }
      );
    }

    const cleanEmail = String(email).trim().toLowerCase();

    // 3. Connect DB
    await connectDB();

    // 4. Find user including passwordHash
    const user = await User.findOne({ email: cleanEmail }).select('+passwordHash').exec();

    // Generic error message to prevent user enumeration
    if (!user)
    {
      return NextResponse.json(
        { success: false, error: 'Invalid email address or password.' },
        { status: 401 }
      );
    }

    // 5. Account status checks
    if (user.accountStatus === 'Suspended')
    {
      return NextResponse.json(
        {
          success: false,
          error: 'Your chambers account has been suspended. Please contact your bar registry administrator.',
          code: 'ACCOUNT_SUSPENDED',
        },
        { status: 403 }
      );
    }

    if (user.accountStatus === 'Pending')
    {
      return NextResponse.json(
        {
          success: false,
          error: 'Your account is pending verification. Please verify your credentials.',
          code: 'ACCOUNT_PENDING',
        },
        { status: 403 }
      );
    }

    // 6. Verify password
    const isMatch = await comparePassword(password, user.passwordHash);
    if (!isMatch)
    {
      return NextResponse.json(
        { success: false, error: 'Invalid email address or password.' },
        { status: 401 }
      );
    }

    // 7. Generate JWT
    const token = signToken({
      userId: user._id.toString(),
      email: user.email,
      role: user.role,
    });

    const sanitizedUser = sanitizeDocument(user);

    // 8. Create Response and set secure HTTP-only cookie
    const response = NextResponse.json(
      {
        success: true,
        message: 'Signed in successfully.',
        user: sanitizedUser,
        token, // Also returned in body for client token flexibility
      },
      { status: 200 }
    );

    const cookieOptions = getAuthCookieOptions(false);
    response.cookies.set(cookieOptions.name, token, cookieOptions);

    return response;
  }
  catch (err)
  {
    console.error('Login error:', err);
    return NextResponse.json(
      {
        success: false,
        error: 'An internal error occurred while signing in. Please try again.',
      },
      { status: 500 }
    );
  }
}
