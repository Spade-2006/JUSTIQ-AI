import { connectDB } from '../lib/db.js';
import User from '../models/User.js';
import { verifyToken, AUTH_COOKIE_NAME } from '../utils/authUtils.js';
import { sanitizeDocument } from '../utils/dbUtils.js';

/**
 * Extract the authenticated user from the HTTP-only cookie or Authorization header.
 * 
 * @param {Request} [request] - Optional Next.js Request object (falls back to next/headers cookies)
 * @returns {Promise<Object|null>} - Authenticated user document (sanitized) or null
 */
export async function getCurrentUser(request) {
  let token = null;

  // 1. Check HTTP-only cookie via Next.js cookies store if available
  try {
    const { cookies } = await import('next/headers');
    const cookieStore = await cookies();
    const authCookie = cookieStore.get(AUTH_COOKIE_NAME);
    if (authCookie?.value) {
      token = authCookie.value;
    }
  } catch {
    // In standalone test environments or non-server-action contexts, fallback to request headers
  }

  // 2. Check Cookie header directly on the request if present
  if (!token && request?.headers) {
    const cookieHeader = request.headers.get('cookie') || request.headers.get('Cookie');
    if (cookieHeader) {
      const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${AUTH_COOKIE_NAME}=([^;]+)`));
      if (match) {
        token = decodeURIComponent(match[1].trim());
      }
    }
  }

  // 3. Check Bearer token in Authorization header
  if (!token && request?.headers) {
    const authHeader = request.headers.get('authorization') || request.headers.get('Authorization');
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.substring(7).trim();
    }
  }

  if (!token) {
    return null;
  }

  // Verify JWT signature and expiration
  const decoded = verifyToken(token);
  if (!decoded || !decoded.userId) {
    return null;
  }

  // Fetch live user state from database to ensure account wasn't suspended or deleted
  await connectDB();
  const user = await User.findById(decoded.userId).exec();

  if (!user || user.accountStatus !== 'Active') {
    return null;
  }

  return sanitizeDocument(user);
}

/**
 * Guard utility requiring an active authenticated user.
 * Throws structured auth error if not authenticated or suspended.
 * 
 * @param {Request} [request]
 * @returns {Promise<Object>} - Sanitized active user document
 */
export async function requireAuth(request) {
  const user = await getCurrentUser(request);

  if (!user) {
    const error = new Error('Authentication required. Please sign in to access this resource.');
    error.status = 401;
    error.code = 'UNAUTHORIZED';
    throw error;
  }

  return user;
}

/**
 * Role-Based Access Control (RBAC) guard utility.
 * 
 * @param {Array<string>|string} allowedRoles - Single role or array of allowed roles
 * @param {Request} [request]
 * @returns {Promise<Object>} - Sanitized active user document with verified role
 */
export async function requireRole(allowedRoles, request) {
  const user = await requireAuth(request);
  const roles = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];

  if (!roles.includes(user.role)) {
    const error = new Error(
      `Access denied. Role '${user.role}' is not authorized. Required: ${roles.join(', ')}`
    );
    error.status = 403;
    error.code = 'FORBIDDEN';
    throw error;
  }

  return user;
}

/**
 * Enforce resource ownership checks to ensure users can only modify their own resources,
 * while allowing privileged administrative roles (Admin or Court Official) if configured.
 * 
 * @param {Object} user - Authenticated user
 * @param {string|Object} resourceOwnerId - ID of user who owns the resource
 * @param {Object} [options]
 * @param {boolean} [options.allowAdmin=true] - Whether Admin role bypasses ownership check
 * @param {boolean} [options.allowCourtOfficial=false] - Whether Court Official role bypasses check
 * @returns {boolean}
 */
export function checkResourceOwnership(user, resourceOwnerId, options = {}) {
  const { allowAdmin = true, allowCourtOfficial = false } = options;

  if (!user) return false;

  // Direct role bypasses for administrative roles (even if resourceOwnerId is unassigned/null)
  if (allowAdmin && user.role === 'Admin') return true;
  if (allowCourtOfficial && user.role === 'Court Official') return true;

  if (!resourceOwnerId) return false;

  const ownerIdStr = resourceOwnerId.toString ? resourceOwnerId.toString() : String(resourceOwnerId);
  const userIdStr = (user.id || user._id).toString();

  // Direct owner match
  if (userIdStr === ownerIdStr) return true;

  return false;
}

const authMiddleware = {
  getCurrentUser,
  requireAuth,
  requireRole,
  checkResourceOwnership,
};

export default authMiddleware;
