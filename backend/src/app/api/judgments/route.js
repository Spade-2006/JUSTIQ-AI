import { connectDB } from '@/lib/db';
import Judgment from '@/models/Judgment';
import { requireAuth } from '@/middleware/auth';
import { successResponse, paginatedResponse, errorResponse, handleApiError } from '@/utils/apiResponse';
import { isValidObjectId, sanitizeDocument } from '@/utils/dbUtils';
import { JUDGMENT_CASE_TYPES, AI_ANALYSIS_STATUSES } from '@/utils/constants';

// GET /api/judgments
// Lists judgments with search, filters, pagination, and sorting.
// Query parameters:
// - search: text search across title, case number, court, or parties
// - court: exact court filter
// - caseType: exact case type filter
// - aiAnalysisStatus: filter by AI status (Pending, Processing, Completed, Failed, OCR_Required)
// - uploadedBy: filter by uploader user ID
// - startDate / endDate: judgment date range
// - sortBy: field to sort by (default: judgmentDate or createdAt)
// - order: 'asc' or 'desc' (default: 'desc')
// - page: page number (default 1)
// - limit: items per page (default 20, max 100)
export async function GET(request)
{
  try
  {
    const authUser = await requireAuth(request);
    await connectDB();

    const { searchParams } = new URL(request.url);

    const search = searchParams.get('search')?.trim();
    const court = searchParams.get('court')?.trim();
    const caseType = searchParams.get('caseType')?.trim();
    const aiAnalysisStatus = searchParams.get('aiAnalysisStatus')?.trim();
    const uploadedBy = searchParams.get('uploadedBy')?.trim();
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');
    const sortBy = searchParams.get('sortBy') || 'judgmentDate';
    const order = searchParams.get('order')?.toLowerCase() === 'asc' ? 1 : -1;
    const page = Math.max(1, parseInt(searchParams.get('page'), 10) || 1);
    const limit = Math.max(1, Math.min(100, parseInt(searchParams.get('limit'), 10) || 20));

    // Construct filter query (Lawyers see their own uploaded judgments; Admin/Court Official see all)
    const filter = {};
    if (authUser.role === 'Lawyer')
    {
      filter.uploadedBy = authUser.id;
    }

    if (search)
    {
      const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [
        { judgmentTitle: regex },
        { caseNumber: regex },
        { court: regex },
        { 'partiesInvolved.petitioner': regex },
        { 'partiesInvolved.respondent': regex },
        { summary: regex },
      ];
    }

    if (court)
    {
      filter.court = court;
    }

    if (caseType)
    {
      filter.caseType = caseType;
    }

    if (aiAnalysisStatus)
    {
      filter.aiAnalysisStatus = aiAnalysisStatus;
    }

    if (uploadedBy)
    {
      if (!isValidObjectId(uploadedBy))
      {
        return errorResponse(`Invalid uploader identifier format: ${uploadedBy}`, 'INVALID_IDENTIFIER', 400);
      }
      filter.uploadedBy = uploadedBy;
    }

    if (startDate || endDate)
    {
      filter.judgmentDate = {};
      if (startDate)
      {
        const start = new Date(startDate);
        if (isNaN(start.getTime()))
        {
          return errorResponse(`Invalid startDate format: ${startDate}`, 'VALIDATION_ERROR', 400);
        }
        filter.judgmentDate.$gte = start;
      }
      if (endDate)
      {
        const end = new Date(endDate);
        if (isNaN(end.getTime()))
        {
          return errorResponse(`Invalid endDate format: ${endDate}`, 'VALIDATION_ERROR', 400);
        }
        filter.judgmentDate.$lte = end;
      }
      if (Object.keys(filter.judgmentDate).length === 0)
      {
        delete filter.judgmentDate;
      }
    }

    // Determine safe sort options
    const allowedSortFields = ['judgmentDate', 'createdAt', 'judgmentTitle', 'caseNumber'];
    const sortField = allowedSortFields.includes(sortBy) ? sortBy : 'judgmentDate';
    const sortOptions = { [sortField]: order };

    const skip = (page - 1) * limit;

    const [judgments, total] = await Promise.all([
      Judgment.find(filter)
        .sort(sortOptions)
        .skip(skip)
        .limit(limit)
        .populate('uploadedBy', 'fullName email role')
        .populate('relatedJudgments', 'judgmentTitle caseNumber court judgmentDate')
        .exec(),
      Judgment.countDocuments(filter),
    ]);

    const sanitized = judgments.map(sanitizeDocument);

    return paginatedResponse(
      sanitized,
      {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
        hasNext: page * limit < total,
        hasPrev: page > 1,
      },
      'Judgments retrieved successfully'
    );
  }
  catch (err)
  {
    return handleApiError(err);
  }
}

// POST /api/judgments
// Creates a new judgment record.
// Allowed for authenticated users (Lawyer, Court Official, Admin).
export async function POST(request)
{
  try
  {
    const authUser = await requireAuth(request);

    let body;
    try
    {
      body = await request.json();
    }
    catch
    {
      return errorResponse('Invalid JSON request body', 'INVALID_JSON', 400);
    }

    // Prevent mass assignment of protected fields on creation
    if (body._id !== undefined || body.id !== undefined)
    {
      return errorResponse("Modification of protected field 'id' is not permitted.", 'FORBIDDEN_FIELD', 400);
    }
    if (body.uploadedBy !== undefined && String(body.uploadedBy) !== String(authUser.id))
    {
      return errorResponse("Cannot set 'uploadedBy' to another user.", 'FORBIDDEN_FIELD', 400);
    }
    if (body.aiAnalysisStatus !== undefined && body.aiAnalysisStatus !== 'Pending')
    {
      return errorResponse("Initial AI analysis status must be 'Pending'.", 'FORBIDDEN_FIELD', 400);
    }
    if (body.extractionStatus !== undefined && body.extractionStatus !== 'None')
    {
      return errorResponse("Initial extraction status must be 'None'.", 'FORBIDDEN_FIELD', 400);
    }

    const {
      judgmentTitle,
      caseNumber,
      court,
      judge,
      judgmentDate,
      caseType,
      partiesInvolved,
      documentMetadata,
      summary,
      legalPoints,
      citations,
      statutes,
      relatedJudgments,
    } = body;

    // Required fields validation
    if (!judgmentTitle || typeof judgmentTitle !== 'string' || !judgmentTitle.trim())
    {
      return errorResponse('Judgment title is required.', 'VALIDATION_ERROR', 400);
    }
    if (!caseNumber || typeof caseNumber !== 'string' || !caseNumber.trim())
    {
      return errorResponse('Case number is required.', 'VALIDATION_ERROR', 400);
    }
    if (!court || typeof court !== 'string' || !court.trim())
    {
      return errorResponse('Court division is required.', 'VALIDATION_ERROR', 400);
    }
    if (!judgmentDate)
    {
      return errorResponse('Judgment date is required.', 'VALIDATION_ERROR', 400);
    }
    const parsedDate = new Date(judgmentDate);
    if (isNaN(parsedDate.getTime()))
    {
      return errorResponse('Invalid judgment date format.', 'VALIDATION_ERROR', 400);
    }

    if (!partiesInvolved || typeof partiesInvolved !== 'object')
    {
      return errorResponse('Parties involved object is required.', 'VALIDATION_ERROR', 400);
    }
    if (!partiesInvolved.petitioner?.trim() || !partiesInvolved.respondent?.trim())
    {
      return errorResponse('Both petitioner and respondent parties are required.', 'VALIDATION_ERROR', 400);
    }

    // Validate caseType if provided
    const finalCaseType = caseType?.trim() || 'Commercial Suit';
    if (!JUDGMENT_CASE_TYPES.includes(finalCaseType))
    {
      return errorResponse(
        `'${finalCaseType}' is not a valid case type. Allowed: ${JUDGMENT_CASE_TYPES.join(', ')}`,
        'VALIDATION_ERROR',
        400
      );
    }

    await connectDB();

    // Validate related judgments IDs if provided
    let verifiedRelatedJudgments = [];
    if (Array.isArray(relatedJudgments) && relatedJudgments.length > 0)
    {
      const uniqueRelated = [...new Set(relatedJudgments)];
      for (const relId of uniqueRelated)
      {
        if (!isValidObjectId(relId))
        {
          return errorResponse(`Invalid related judgment ID format: ${relId}`, 'INVALID_IDENTIFIER', 400);
        }
      }
      const existingRelated = await Judgment.find({ _id: { $in: uniqueRelated } }).select('_id').exec();
      if (existingRelated.length !== uniqueRelated.length)
      {
        return errorResponse('One or more referenced related judgments do not exist.', 'INVALID_REFERENCE', 400);
      }
      verifiedRelatedJudgments = uniqueRelated;
    }

    // Create judgment with protected uploadedBy set strictly to authUser
    const newJudgment = await Judgment.create({
      judgmentTitle: judgmentTitle.trim(),
      caseNumber: caseNumber.trim(),
      court: court.trim(),
      judge: judge?.trim() || 'Presiding District Judge',
      judgmentDate: parsedDate,
      caseType: finalCaseType,
      partiesInvolved: {
        petitioner: partiesInvolved.petitioner.trim(),
        respondent: partiesInvolved.respondent.trim(),
        advocatePetitioner: partiesInvolved.advocatePetitioner?.trim() || '',
        advocateRespondent: partiesInvolved.advocateRespondent?.trim() || '',
      },
      documentMetadata: {
        fileName: documentMetadata?.fileName || '',
        fileSize: documentMetadata?.fileSize || 0,
        fileSizeFormatted: documentMetadata?.fileSizeFormatted || '',
        mimeType: documentMetadata?.mimeType || 'application/pdf',
        pageCount: documentMetadata?.pageCount || 0,
        sha256Checksum: documentMetadata?.sha256Checksum || '',
        storageKey: documentMetadata?.storageKey || '',
      },
      summary: summary?.trim() || '',
      legalPoints: Array.isArray(legalPoints) ? legalPoints.map((s) => String(s).trim()) : [],
      citations: Array.isArray(citations) ? citations.map((s) => String(s).trim()) : [],
      statutes: Array.isArray(statutes) ? statutes.map((s) => String(s).trim()) : [],
      relatedJudgments: verifiedRelatedJudgments,
      uploadedBy: authUser.id,
      aiAnalysisStatus: 'Pending',
    });

    const populated = await Judgment.findById(newJudgment._id)
      .populate('uploadedBy', 'fullName email role')
      .populate('relatedJudgments', 'judgmentTitle caseNumber court judgmentDate')
      .exec();

    return successResponse(sanitizeDocument(populated), 'Judgment created successfully', 201);
  }
  catch (err)
  {
    return handleApiError(err);
  }
}
