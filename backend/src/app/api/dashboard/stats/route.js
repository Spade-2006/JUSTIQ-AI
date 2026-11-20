import { connectDB } from '@/lib/db';
import Judgment from '@/models/Judgment';
import Case from '@/models/Case';
import Hearing from '@/models/Hearing';
import { requireAuth } from '@/middleware/auth';
import { successResponse, handleApiError } from '@/utils/apiResponse';
import { sanitizeDocument } from '@/utils/dbUtils';

/**
 * GET /api/dashboard/stats
 * Computes live, actual database-derived statistics for the District Court portal:
 * - Total judgments count
 * - Total cases count
 * - Active cases count
 * - Upcoming hearings count
 * - Completed hearings count
 * - Recently uploaded judgments (latest 5)
 * - Upcoming hearing schedule (next 5)
 */
export async function GET(request) {
  try {
    await requireAuth(request);
    await connectDB();

    const [
      totalJudgments,
      totalCases,
      activeCases,
      upcomingHearings,
      completedHearings,
      recentJudgments,
      upcomingSchedule,
    ] = await Promise.all([
      Judgment.countDocuments(),
      Case.countDocuments(),
      Case.countDocuments({ caseStatus: 'Active' }),
      Hearing.countDocuments({ status: 'Upcoming' }),
      Hearing.countDocuments({ status: 'Completed' }),
      Judgment.find()
        .sort({ createdAt: -1 })
        .limit(5)
        .select('judgmentTitle caseNumber court judgmentDate aiAnalysisStatus createdAt uploadedBy')
        .populate('uploadedBy', 'fullName email')
        .exec(),
      Hearing.find({ status: 'Upcoming' })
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
        totalCases,
        activeCases,
        upcomingHearings,
        completedHearings,
      },
      recentJudgments: recentJudgments.map(sanitizeDocument),
      upcomingSchedule: upcomingSchedule.map(sanitizeDocument),
    };

    return successResponse(stats, 'Dashboard statistics retrieved successfully');
  } catch (err) {
    return handleApiError(err);
  }
}
