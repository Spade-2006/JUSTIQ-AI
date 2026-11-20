import { NextResponse } from 'next/server';
import { getAuthCookieOptions } from '@/utils/authUtils';

/**
 * POST /api/auth/logout
 * Securely clears the HTTP-only JWT authentication cookie using matching
 * domain, path, SameSite, and security attributes with Max-Age=0.
 */
export async function POST() {
  const response = NextResponse.json(
    {
      success: true,
      message: 'Signed out successfully.',
    },
    { status: 200 }
  );

  // Clear HTTP-only authentication cookie using matching options with Max-Age=0
  const cookieOptions = getAuthCookieOptions(true);
  response.cookies.set(cookieOptions.name, '', {
    ...cookieOptions,
    maxAge: 0,
    expires: new Date(0),
  });

  return response;
}
