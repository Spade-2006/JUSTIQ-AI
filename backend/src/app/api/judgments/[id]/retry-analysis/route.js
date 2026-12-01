import { connectDB } from '@/lib/db';
import Judgment from '@/models/Judgment';
import { requireAuth, checkResourceOwnership } from '@/middleware/auth';
import { successResponse, errorResponse, handleApiError } from '@/utils/apiResponse';
import { isValidObjectId, sanitizeDocument } from '@/utils/dbUtils';
import { runAnalysisPipeline } from '@/services/analysisService';

// POST /api/judgments/[id]/retry-analysis
// Retries AI analysis for a failed or interrupted judgment document.
export async function POST(request, { params })
{
  try
  {
    const authUser = await requireAuth(request);
    const { id } = await params;

    if (!isValidObjectId(id))
    {
      return errorResponse(`Invalid judgment identifier: ${id}`, 'INVALID_IDENTIFIER', 400);
    }

    await connectDB();

    const judgment = await Judgment.findById(id).exec();
    if (!judgment)
    {
      return errorResponse('Judgment not found', 'RESOURCE_NOT_FOUND', 404);
    }

    // Permission check
    const canRetry = checkResourceOwnership(authUser, judgment.uploadedBy, {
      allowAdmin: true,
      allowCourtOfficial: true,
    });
    if (!canRetry)
    {
      return errorResponse('Access denied. You do not have permission to retry analysis on this judgment.', 'FORBIDDEN', 403);
    }

    // Run analysis pipeline with forceRetry=true
    await runAnalysisPipeline(id, { forceRetry: true });

    const updated = await Judgment.findById(id)
      .populate('uploadedBy', 'fullName email role')
      .populate('relatedJudgments', 'judgmentTitle caseNumber court judgmentDate')
      .exec();

    return successResponse(
      sanitizeDocument(updated),
      'Analysis retried and completed successfully'
    );
  }
  catch (err)
  {
    return handleApiError(err);
  }
}
