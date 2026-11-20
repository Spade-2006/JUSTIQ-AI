import { connectDB } from '@/lib/db';
import User from '@/models/User';
import { requireRole } from '@/middleware/auth';
import { successResponse, handleApiError } from '@/utils/apiResponse';
import { sanitizeDocument } from '@/utils/dbUtils';

/**
 * GET /api/admin/users
 * Administrative endpoint to list users and oversee account status and roles.
 * Protected strictly by requireRole('Admin').
 * Denies access (HTTP 403) to Lawyers and Court Officials.
 */
export async function GET(request) {
  try {
    await requireRole('Admin', request);
    await connectDB();

    const users = await User.find()
      .select('fullName email role accountStatus createdAt updatedAt')
      .sort({ createdAt: -1 })
      .exec();

    return successResponse(
      users.map(sanitizeDocument),
      'User registry retrieved successfully'
    );
  } catch (err) {
    return handleApiError(err);
  }
}
