import { connectDB } from '@/lib/db';
import Judgment from '@/models/Judgment';
import { requireAuth, checkResourceOwnership } from '@/middleware/auth';
import { successResponse, errorResponse, handleApiError } from '@/utils/apiResponse';
import { isValidObjectId, sanitizeDocument } from '@/utils/dbUtils';

// GET /api/judgments/[id]/analysis
// Retrieves the comprehensive structured AI analysis result for a judgment.
// Enforces resource ownership: only the uploader, Court Officials, or Admins can access.
export async function GET(request, { params })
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

    const judgment = await Judgment.findById(id)
      .populate('uploadedBy', 'fullName email role')
      .populate('relatedJudgments', 'judgmentTitle caseNumber court judgmentDate')
      .exec();

    if (!judgment)
    {
      return errorResponse('Judgment not found', 'RESOURCE_NOT_FOUND', 404);
    }

    // Resource ownership authorization check: only uploader, Court Official, or Admin
    const canAccess = checkResourceOwnership(authUser, judgment.uploadedBy, {
      allowAdmin: true,
      allowCourtOfficial: true,
    });
    if (!canAccess)
    {
      return errorResponse(
        'Access denied. You do not have permission to view AI analysis for this judgment.',
        'FORBIDDEN',
        403
      );
    }

    if (!judgment.analysisResult && judgment.aiAnalysisStatus !== 'Completed')
    {
      return successResponse(
        {
          id: judgment._id.toString(),
          caseNumber: judgment.caseNumber,
          judgmentTitle: judgment.judgmentTitle,
          aiAnalysisStatus: judgment.aiAnalysisStatus,
          analysisError: judgment.analysisError,
          analysisResult: null,
        },
        'Analysis has not been generated for this judgment yet.'
      );
    }

    const responsePayload = {
      id: judgment._id.toString(),
      caseNumber: judgment.caseNumber,
      judgmentTitle: judgment.judgmentTitle,
      court: judgment.court,
      judge: judgment.judge,
      judgmentDate: judgment.judgmentDate,
      aiAnalysisStatus: judgment.aiAnalysisStatus,
      analysisModel: judgment.analysisModel,
      analyzedAt: judgment.analyzedAt,
      analysisVersion: judgment.analysisVersion,
      analysisError: judgment.analysisError || null,
      retryCount: judgment.retryCount || 0,
      analysisResult: judgment.analysisResult,
      relatedJudgments: judgment.relatedJudgments.map(sanitizeDocument),
    };

    return successResponse(responsePayload, 'AI Analysis retrieved successfully');
  }
  catch (err)
  {
    return handleApiError(err);
  }
}
