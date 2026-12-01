import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';

export const AUTH_COOKIE_NAME = 'justiq_auth_token';

// Validates and retrieves the JWT signing secret
export function getJwtSecret()
{
  const secret = process.env.JWT_SECRET;
  const isProd = process.env.NODE_ENV === 'production';

  if (isProd)
  {
    if (!secret || secret.length < 32 || secret.includes('fallback') || secret.includes('secret_key'))
    {
      throw new Error(
        'FATAL_SECURITY_CONFIG: Production deployment requires a custom JWT_SECRET of at least 32 characters.'
      );
    }
  }

  return secret || 'justiq_district_court_jwt_fallback_secret_key_32chars';
}

// Hash a plain text password with bcrypt
export async function hashPassword(password)
{
  if (!password || typeof password !== 'string')
  {
    throw new Error('Password must be a non-empty string');
  }
  const salt = await bcrypt.genSalt(12);
  return bcrypt.hash(password, salt);
}

// Compare plain text password against stored hash with constant-time comparison
export async function comparePassword(password, hash)
{
  if (!password || !hash)
  {
    return false;
  }
  return bcrypt.compare(password, hash);
}

// Sign a JWT token containing user identity and role (pinned to HS256)
export function signToken(payload)
{
  const secret = getJwtSecret();
  const expiresIn = process.env.JWT_EXPIRES_IN || '7d';

  return jwt.sign(
    {
      userId: payload.userId || payload.id || payload._id,
      email: payload.email,
      role: payload.role,
    },
    secret,
    {
      algorithm: 'HS256',
      expiresIn,
    }
  );
}

// Verify and decode a JWT token (restricting strictly to HS256)
export function verifyToken(token)
{
  if (!token || typeof token !== 'string')
  {
    return null;
  }
  const secret = getJwtSecret();

  try
  {
    return jwt.verify(token, secret, { algorithms: ['HS256'] });
  }
  catch
  {
    return null;
  }
}

// Cookie options for the HTTP-only authentication cookie
export function getAuthCookieOptions(clear = false)
{
  const isProd = process.env.NODE_ENV === 'production';
  return {
    name: AUTH_COOKIE_NAME,
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: '/',
    maxAge: clear ? 0 : 7 * 24 * 60 * 60,
    expires: clear ? new Date(0) : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
  };
}

const authUtils = {
  AUTH_COOKIE_NAME,
  getJwtSecret,
  hashPassword,
  comparePassword,
  signToken,
  verifyToken,
  getAuthCookieOptions,
};

export default authUtils;
