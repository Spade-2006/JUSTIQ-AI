import { connectDB } from '@/lib/db';
import Judgment from '@/models/Judgment';
import Case from '@/models/Case';
import { requireAuth, checkResourceOwnership } from '@/middleware/auth';
import { successResponse, errorResponse, handleApiError } from '@/utils/apiResponse';
import { isValidObjectId, sanitizeDocument } from '@/utils/dbUtils';
import { deleteDocument } from '@/services/storageService';
import { JUDGMENT_CASE_TYPES } from '@/utils/constants';

// GET /api/judgments/[id]
// Retrieves full details of a specific judgment.
export async function GET(request, { params })
{
  try
  {
    await requireAuth(request);
    const { id } = await params;

    if (!isValidObjectId(id))
    {
      return errorResponse(`Invalid judgment identifier format: ${id}`, 'INVALID_IDENTIFIER', 400);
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

    return successResponse(sanitizeDocument(judgment), 'Judgment details retrieved successfully');
  }
  catch (err)
  {
    return handleApiError(err);
  }
}

// PATCH /api/judgments/[id]
// Updates judgment metadata.
// Only the uploader, Court Officials, or Admins can modify.
// Protected fields like uploadedBy, aiAnalysisStatus, extractionStatus, and _id cannot be changed.
export async function PATCH(request, { params })
{
  try
  {
    const authUser = await requireAuth(request);
    const { id } = await params;

    if (!isValidObjectId(id))
    {
      return errorResponse(`Invalid judgment identifier format: ${id}`, 'INVALID_IDENTIFIER', 400);
    }

    let body;
    try
    {
      body = await request.json();
    }
    catch
    {
      return errorResponse('Invalid JSON request body', 'INVALID_JSON', 400);
    }

    // Explicitly reject modifications to protected and internal processing fields
    const protectedFields = [
      '_id',
      'id',
      'uploadedBy',
      'createdBy',
      'aiAnalysisStatus',
      'extractionStatus',
      'extractedText',
      'extractedPages',
      'analysisResult',
      'documentMetadata',
    ];
    for (const field of protectedFields)
    {
      if (body[field] !== undefined)
      {
        return errorResponse(`Modification of protected field '${field}' is not permitted.`, 'FORBIDDEN_FIELD', 400);
      }
    }

    await connectDB();

    const judgment = await Judgment.findById(id).exec();
    if (!judgment)
    {
      return errorResponse('Judgment not found', 'RESOURCE_NOT_FOUND', 404);
    }

    // Ownership check (Court Official and Admin can edit court documents)
    const canEdit = checkResourceOwnership(authUser, judgment.uploadedBy, {
      allowAdmin: true,
      allowCourtOfficial: true,
    });

    if (!canEdit)
    {
      return errorResponse('Access denied. You do not have permission to modify this judgment.', 'FORBIDDEN', 403);
    }

    // Validate caseType if updating
    if (body.caseType !== undefined)
    {
      const trimmedCaseType = String(body.caseType).trim();
      if (!JUDGMENT_CASE_TYPES.includes(trimmedCaseType))
      {
        return errorResponse(
          `'${trimmedCaseType}' is not a valid case type. Allowed: ${JUDGMENT_CASE_TYPES.join(', ')}`,
          'VALIDATION_ERROR',
          400
        );
      }
      judgment.caseType = trimmedCaseType;
    }

    // Whitelist updatable fields to prevent mass assignment
    const updatableFields = [
      'judgmentTitle',
      'caseNumber',
      'court',
      'judge',
      'summary',
      'legalPoints',
      'citations',
      'statutes',
    ];

    for (const field of updatableFields)
    {
      if (body[field] !== undefined)
      {
        judgment[field] = typeof body[field] === 'string' ? body[field].trim() : body[field];
      }
    }

    if (body.judgmentDate !== undefined)
    {
      const parsed = new Date(body.judgmentDate);
      if (isNaN(parsed.getTime()))
      {
        return errorResponse('Invalid judgment date format', 'VALIDATION_ERROR', 400);
      }
      judgment.judgmentDate = parsed;
    }

    // Handle nested partiesInvolved
    if (body.partiesInvolved && typeof body.partiesInvolved === 'object')
    {
      if (body.partiesInvolved.petitioner)
      {
        judgment.partiesInvolved.petitioner = body.partiesInvolved.petitioner.trim();
      }
      if (body.partiesInvolved.respondent)
      {
        judgment.partiesInvolved.respondent = body.partiesInvolved.respondent.trim();
      }
      if (body.partiesInvolved.advocatePetitioner !== undefined)
      {
        judgment.partiesInvolved.advocatePetitioner = body.partiesInvolved.advocatePetitioner.trim();
      }
      if (body.partiesInvolved.advocateRespondent !== undefined)
      {
        judgment.partiesInvolved.advocateRespondent = body.partiesInvolved.advocateRespondent.trim();
      }
    }

    // Handle relatedJudgments references
    if (body.relatedJudgments !== undefined)
    {
      if (!Array.isArray(body.relatedJudgments))
      {
        return errorResponse('relatedJudgments must be an array of IDs', 'VALIDATION_ERROR', 400);
      }
      const uniqueRelated = [...new Set(body.relatedJudgments)];
      for (const relId of uniqueRelated)
      {
        if (!isValidObjectId(relId))
        {
          return errorResponse(`Invalid related judgment ID: ${relId}`, 'INVALID_IDENTIFIER', 400);
        }
      }
      const existing = await Judgment.find({ _id: { $in: uniqueRelated } }).select('_id').exec();
      if (existing.length !== uniqueRelated.length)
      {
        return errorResponse('One or more referenced related judgments do not exist.', 'INVALID_REFERENCE', 400);
      }
      judgment.relatedJudgments = uniqueRelated;
    }

    await judgment.save();

    const updated = await Judgment.findById(id)
      .populate('uploadedBy', 'fullName email role')
      .populate('relatedJudgments', 'judgmentTitle caseNumber court judgmentDate')
      .exec();

    return successResponse(sanitizeDocument(updated), 'Judgment updated successfully');
  }
  catch (err)
  {
    return handleApiError(err);
  }
}

// DELETE /api/judgments/[id]
// Deletes a judgment record and cleans up file storage and relationship references.
// Only the uploader, Court Officials, or Admins can delete.
export async function DELETE(request, { params })
{
  try
  {
    const authUser = await requireAuth(request);
    const { id } = await params;

    if (!isValidObjectId(id))
    {
      return errorResponse(`Invalid judgment identifier format: ${id}`, 'INVALID_IDENTIFIER', 400);
    }

    await connectDB();

    const judgment = await Judgment.findById(id).exec();
    if (!judgment)
    {
      return errorResponse('Judgment not found', 'RESOURCE_NOT_FOUND', 404);
    }

    const canDelete = checkResourceOwnership(authUser, judgment.uploadedBy, {
      allowAdmin: true,
      allowCourtOfficial: true,
    });

    if (!canDelete)
    {
      return errorResponse('Access denied. You do not have permission to delete this judgment.', 'FORBIDDEN', 403);
    }

    // Clean up associated stored document from disk if one exists
    if (judgment.documentMetadata?.storageKey)
    {
      try
      {
        await deleteDocument(judgment.documentMetadata.storageKey);
      }
      catch (fileErr)
      {
        console.warn(`[judgments:delete] Could not delete stored file ${judgment.documentMetadata.storageKey}:`, fileErr.message);
      }
    }

    // Clean up orphaned references in other Judgments and Cases
    await Promise.all([
      Judgment.updateMany({ relatedJudgments: id }, { $pull: { relatedJudgments: id } }).exec(),
      Case.updateMany({ relatedJudgments: id }, { $pull: { relatedJudgments: id } }).exec(),
      Judgment.findByIdAndDelete(id).exec(),
    ]);

    return successResponse({ id }, 'Judgment deleted successfully');
  }
  catch (err)
  {
    return handleApiError(err);
  }
}
