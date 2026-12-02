import { connectDB } from '@/lib/db';
import Judgment from '@/models/Judgment';
import Case from '@/models/Case';
import Hearing from '@/models/Hearing';
import { requireAuth } from '@/middleware/auth';
import { successResponse, handleApiError } from '@/utils/apiResponse';
import { sanitizeDocument } from '@/utils/dbUtils';

// GET /api/dashboard/stats
// Computes live, actual database-derived statistics scoped to the authenticated user
// (Lawyers see their own docket/uploads; Admins and Court Officials see court-wide stats).
export async function GET(request)
{
  try
  {
    const authUser = await requireAuth(request);
    await connectDB();

    const isPrivileged = authUser.role === 'Admin' || authUser.role === 'Court Official';
    const judgmentFilter = isPrivileged ? {} : { uploadedBy: authUser.id };
    const caseFilter = isPrivileged ? {} : { assignedLawyer: authUser.id };

    let hearingScopeFilter = {};
    if (!isPrivileged)
    {
      const userCaseIds = await Case.find(caseFilter).distinct('_id').exec();
      hearingScopeFilter = { caseReference: { $in: userCaseIds } };
    }

    const [
      totalJudgments,
      completedSummaries,
      totalCases,
      activeCases,
      upcomingHearings,
      completedHearings,
      recentJudgments,
      upcomingSchedule,
    ] = await Promise.all([
      Judgment.countDocuments(judgmentFilter),
      Judgment.countDocuments({ ...judgmentFilter, aiAnalysisStatus: 'Completed' }),
      Case.countDocuments(caseFilter),
      Case.countDocuments({ ...caseFilter, caseStatus: 'Active' }),
      Hearing.countDocuments({ ...hearingScopeFilter, status: 'Upcoming' }),
      Hearing.countDocuments({ ...hearingScopeFilter, status: 'Completed' }),
      Judgment.find(judgmentFilter)
        .sort({ createdAt: -1 })
        .limit(5)
        .select('judgmentTitle caseNumber court judgmentDate aiAnalysisStatus createdAt uploadedBy')
        .populate('uploadedBy', 'fullName email')
        .exec(),
      Hearing.find({ ...hearingScopeFilter, status: 'Upcoming' })
        .sort({ hearingDate: 1 })
        .limit(5)
        .populate({
          path: 'caseReference',
          select: 'caseNumber caseTitle court caseType',
        })
        .exec(),
    ]);

    const stats = {
      summary: {
        totalJudgments,
        completedSummaries,
        totalCases,
        activeCases,
        upcomingHearings,
        completedHearings,
      },
      recentJudgments: recentJudgments.map(sanitizeDocument),
      upcomingSchedule: upcomingSchedule.map(sanitizeDocument),
    };

    return successResponse(stats, 'Dashboard statistics retrieved successfully');
  }
  catch (err)
  {
    return handleApiError(err);
  }
}
