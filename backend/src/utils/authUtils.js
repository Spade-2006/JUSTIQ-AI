import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';

export const AUTH_COOKIE_NAME = 'justiq_auth_token';

/**
 * Validates and retrieves the JWT signing secret.
 * Enforces production security requirements (min 32 chars, no fallback).
 * 
 * @returns {string} Secure JWT secret
 */
export function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  const isProd = process.env.NODE_ENV === 'production';

  if (isProd) {
    if (!secret || secret.length < 32 || secret.includes('fallback') || secret.includes('secret_key')) {
      throw new Error(
        'FATAL_SECURITY_CONFIG: Production deployment requires a custom, high-entropy JWT_SECRET of at least 32 characters.'
      );
    }
  }

  return secret || 'justiq_district_court_jwt_fallback_secret_key_32chars';
}

/**
 * Hash a plain text password with bcrypt.
 * @param {string} password
 * @returns {Promise<string>}
 */
export async function hashPassword(password) {
  if (!password || typeof password !== 'string') {
    throw new Error('Password must be a non-empty string');
  }
  const salt = await bcrypt.genSalt(12);
  return bcrypt.hash(password, salt);
}

/**
 * Compare plain text password against stored hash.
 * Constant-time comparison via bcrypt to prevent timing attacks.
 * 
 * @param {string} password
 * @param {string} hash
 * @returns {Promise<boolean>}
 */
export async function comparePassword(password, hash) {
  if (!password || !hash) return false;
  return bcrypt.compare(password, hash);
}

/**
 * Sign a JWT token containing user identity and role.
 * Explicitly pins algorithm to HS256 to prevent algorithm confusion attacks.
 * 
 * @param {Object} payload
 * @param {string} payload.userId
 * @param {string} payload.email
 * @param {string} payload.role
 * @returns {string} Signed JWT
 */
export function signToken(payload) {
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

/**
 * Verify and decode a JWT token.
 * Explicitly restricts accepted algorithms strictly to ['HS256'] to prevent
 * algorithm downgrade or 'none' algorithm bypass attacks.
 * 
 * @param {string} token
 * @returns {Object|null} Decoded payload or null if invalid/expired
 */
export function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  const secret = getJwtSecret();

  try {
    return jwt.verify(token, secret, {
      algorithms: ['HS256'],
    });
  } catch {
    return null;
  }
}

/**
 * Cookie options for the HTTP-only authentication cookie.
 * 
 * @param {boolean} [clear=false] - Whether to configure cookie for immediate expiration
 * @returns {Object} Cookie options conforming to Next.js cookie specification
 */
export function getAuthCookieOptions(clear = false) {
  const isProd = process.env.NODE_ENV === 'production';
  return {
    name: AUTH_COOKIE_NAME,
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: '/',
    maxAge: clear ? 0 : 7 * 24 * 60 * 60, // 7 days in seconds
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
