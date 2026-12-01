import { connectDB } from '@/lib/db';
import Judgment from '@/models/Judgment';
import { requireAuth, checkResourceOwnership } from '@/middleware/auth';
import { successResponse, errorResponse, handleApiError } from '@/utils/apiResponse';
import { isValidObjectId } from '@/utils/dbUtils';

// GET /api/judgments/[id]/processing-status
// Pollable or queryable endpoint for frontend to inspect real-time processing status
// across extraction and AI analysis stages.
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
      .select(
        'caseNumber judgmentTitle uploadedBy documentMetadata extractionStatus extractionError extractedAt extractionDiagnostics aiAnalysisStatus analysisModel analyzedAt analysisError retryCount'
      )
      .exec();

    if (!judgment)
    {
      return errorResponse('Judgment not found', 'RESOURCE_NOT_FOUND', 404);
    }

    // Role and ownership authorization check
    const canAccess = checkResourceOwnership(authUser, judgment.uploadedBy, {
      allowAdmin: true,
      allowCourtOfficial: true,
    });
    if (!canAccess)
    {
      return errorResponse(
        'Access denied. You do not have permission to view processing status for this judgment.',
        'FORBIDDEN',
        403
      );
    }

    const payload = {
      id: judgment._id.toString(),
      caseNumber: judgment.caseNumber,
      judgmentTitle: judgment.judgmentTitle,
      hasDocument: Boolean(judgment.documentMetadata?.storageKey),
      fileName: judgment.documentMetadata?.originalFileName || judgment.documentMetadata?.fileName || '',
      fileSize: judgment.documentMetadata?.fileSizeFormatted || '',
      pageCount: judgment.documentMetadata?.pageCount || 0,
      extraction: {
        status: judgment.extractionStatus,
        error: judgment.extractionError || null,
        extractedAt: judgment.extractedAt,
        qualityScore: judgment.extractionDiagnostics?.qualityScore,
        qualityAssessment: judgment.extractionDiagnostics?.qualityAssessment || null,
        unextractablePages: judgment.extractionDiagnostics?.unextractablePages || [],
      },
      aiAnalysis: {
        status: judgment.aiAnalysisStatus,
        model: judgment.analysisModel || null,
        analyzedAt: judgment.analyzedAt,
        error: judgment.analysisError || null,
        retryCount: judgment.retryCount || 0,
      },
    };

    return successResponse(payload, 'Processing status retrieved successfully');
  }
  catch (err)
  {
    return handleApiError(err);
  }
}
