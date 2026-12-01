import { connectDB } from '@/lib/db';
import Judgment from '@/models/Judgment';
import { requireAuth, checkResourceOwnership } from '@/middleware/auth';
import { successResponse, errorResponse, handleApiError } from '@/utils/apiResponse';
import { isValidObjectId, sanitizeDocument } from '@/utils/dbUtils';
import { runAnalysisPipeline } from '@/services/analysisService';

// POST /api/judgments/[id]/analyze
// Initiates or re-runs AI analysis on an uploaded judgment document.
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
    const canAnalyze = checkResourceOwnership(authUser, judgment.uploadedBy, {
      allowAdmin: true,
      allowCourtOfficial: true,
    });
    if (!canAnalyze)
    {
      return errorResponse('Access denied. You do not have permission to trigger analysis on this judgment.', 'FORBIDDEN', 403);
    }

    // Run the complete AI analysis pipeline
    const updatedJudgment = await runAnalysisPipeline(id);

    const populated = await Judgment.findById(id)
      .populate('uploadedBy', 'fullName email role')
      .populate('relatedJudgments', 'judgmentTitle caseNumber court judgmentDate')
      .exec();

    return successResponse(
      sanitizeDocument(populated),
      'Judgment AI analysis completed successfully'
    );
  }
  catch (err)
  {
    return handleApiError(err);
  }
}
