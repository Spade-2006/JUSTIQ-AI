import { connectDB } from '../lib/db.js';
import User from '../models/User.js';
import { verifyToken, AUTH_COOKIE_NAME } from '../utils/authUtils.js';
import { sanitizeDocument } from '../utils/dbUtils.js';

// Extract the authenticated user from the HTTP-only cookie or Authorization header
export async function getCurrentUser(request)
{
  let token = null;

  try
  {
    const { cookies } = await import('next/headers');
    const cookieStore = await cookies();
    const authCookie = cookieStore.get(AUTH_COOKIE_NAME);
    if (authCookie?.value)
    {
      token = authCookie.value;
    }
  }
  catch {}

  if (!token && request?.headers)
  {
    const cookieHeader = request.headers.get('cookie') || request.headers.get('Cookie');
    if (cookieHeader)
    {
      const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${AUTH_COOKIE_NAME}=([^;]+)`));
      if (match)
      {
        token = decodeURIComponent(match[1].trim());
      }
    }
  }

  if (!token && request?.headers)
  {
    const authHeader = request.headers.get('authorization') || request.headers.get('Authorization');
    if (authHeader && authHeader.startsWith('Bearer '))
    {
      token = authHeader.substring(7).trim();
    }
  }

  if (!token)
  {
    return null;
  }

  const decoded = verifyToken(token);
  if (!decoded || !decoded.userId)
  {
    return null;
  }

  await connectDB();
  const user = await User.findById(decoded.userId).exec();

  if (!user || user.accountStatus !== 'Active')
  {
    return null;
  }

  return sanitizeDocument(user);
}

// Guard utility requiring an active authenticated user
export async function requireAuth(request)
{
  const user = await getCurrentUser(request);
  if (!user)
  {
    const error = new Error('Authentication required. Please sign in to access this resource.');
    error.status = 401;
    error.code = 'UNAUTHORIZED';
    throw error;
  }
  return user;
}

// Role-Based Access Control (RBAC) guard utility
export async function requireRole(allowedRoles, request)
{
  const user = await requireAuth(request);
  const roles = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];

  if (!roles.includes(user.role))
  {
    const error = new Error(`Access denied. Role '${user.role}' is not authorized. Required: ${roles.join(', ')}`);
    error.status = 403;
    error.code = 'FORBIDDEN';
    throw error;
  }

  return user;
}

// Enforce resource ownership checks to ensure users can only modify their own resources
export function checkResourceOwnership(user, resourceOwnerId, options = {})
{
  const { allowAdmin = true, allowCourtOfficial = false } = options;
  if (!user)
  {
    return false;
  }

  if (allowAdmin && user.role === 'Admin')
  {
    return true;
  }
  if (allowCourtOfficial && user.role === 'Court Official')
  {
    return true;
  }

  if (!resourceOwnerId)
  {
    return false;
  }

  const ownerIdStr = resourceOwnerId.toString ? resourceOwnerId.toString() : String(resourceOwnerId);
  const userIdStr = (user.id || user._id).toString();

  return userIdStr === ownerIdStr;
}

const authMiddleware = {
  getCurrentUser,
  requireAuth,
  requireRole,
  checkResourceOwnership,
};

export default authMiddleware;
