import { connectDB } from '@/lib/db';
import Case from '@/models/Case';
import User from '@/models/User';
import Judgment from '@/models/Judgment';
import { requireAuth } from '@/middleware/auth';
import { successResponse, paginatedResponse, errorResponse, handleApiError } from '@/utils/apiResponse';
import { isValidObjectId, sanitizeDocument } from '@/utils/dbUtils';
import { CASE_TYPES, CASE_STATUSES } from '@/utils/constants';

// GET /api/cases
// Retrieves cases with search, filtering, sorting, and pagination.
// Query params:
// - search: searches caseNumber, caseTitle, plaintiff, defendant
// - court: exact court filter
// - caseType: exact case type filter
// - status: case status (Active, Pending, Adjourned, Disposed, Closed)
// - assignedLawyer: filter by assigned lawyer ObjectId
// - sortBy: caseTitle, caseNumber, createdAt, caseStatus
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
    const status = searchParams.get('status')?.trim();
    const assignedLawyer = searchParams.get('assignedLawyer')?.trim();
    const sortBy = searchParams.get('sortBy') || 'createdAt';
    const order = searchParams.get('order')?.toLowerCase() === 'asc' ? 1 : -1;
    const page = Math.max(1, parseInt(searchParams.get('page'), 10) || 1);
    const limit = Math.max(1, Math.min(100, parseInt(searchParams.get('limit'), 10) || 20));

    const filter = {};
    if (authUser.role === 'Lawyer')
    {
      filter.assignedLawyer = authUser.id;
    }

    if (search)
    {
      const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [
        { caseNumber: regex },
        { caseTitle: regex },
        { plaintiff: regex },
        { defendant: regex },
        { description: regex },
      ];
    }

    if (court)
    {
      filter.court = court;
    }

    if (caseType)
    {
      if (!CASE_TYPES.includes(caseType))
      {
        return errorResponse(`'${caseType}' is not a valid case type. Allowed: ${CASE_TYPES.join(', ')}`, 'VALIDATION_ERROR', 400);
      }
      filter.caseType = caseType;
    }

    if (status)
    {
      if (!CASE_STATUSES.includes(status))
      {
        return errorResponse(`'${status}' is not a valid case status. Allowed: ${CASE_STATUSES.join(', ')}`, 'VALIDATION_ERROR', 400);
      }
      filter.caseStatus = status;
    }

    if (assignedLawyer)
    {
      if (!isValidObjectId(assignedLawyer))
      {
        return errorResponse(`Invalid lawyer ID filter: ${assignedLawyer}`, 'INVALID_IDENTIFIER', 400);
      }
      filter.assignedLawyer = assignedLawyer;
    }

    const allowedSort = ['createdAt', 'caseNumber', 'caseTitle', 'caseStatus'];
    const sortField = allowedSort.includes(sortBy) ? sortBy : 'createdAt';
    const sortOptions = { [sortField]: order };

    const skip = (page - 1) * limit;

    const [cases, total] = await Promise.all([
      Case.find(filter)
        .sort(sortOptions)
        .skip(skip)
        .limit(limit)
        .populate('assignedLawyer', 'fullName email role')
        .populate('relatedJudgments', 'judgmentTitle caseNumber court judgmentDate')
        .exec(),
      Case.countDocuments(filter),
    ]);

    return paginatedResponse(
      cases.map(sanitizeDocument),
      {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
        hasNext: page * limit < total,
        hasPrev: page > 1,
      },
      'Cases retrieved successfully'
    );
  }
  catch (err)
  {
    return handleApiError(err);
  }
}

// POST /api/cases
// Creates a new case record.
// Validates unique caseNumber, assignedLawyer existence, and related judgments existence.
// Prevents unauthorized assignment of cases to other lawyers.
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

    const {
      caseNumber,
      caseTitle,
      caseType,
      court,
      plaintiff,
      defendant,
      assignedLawyer,
      relatedJudgments,
      caseStatus,
      description,
    } = body;

    // Field validations
    if (!caseNumber || typeof caseNumber !== 'string' || !caseNumber.trim())
    {
      return errorResponse('Case number is required.', 'VALIDATION_ERROR', 400);
    }
    if (!caseTitle || typeof caseTitle !== 'string' || !caseTitle.trim())
    {
      return errorResponse('Case title is required.', 'VALIDATION_ERROR', 400);
    }
    if (!court || typeof court !== 'string' || !court.trim())
    {
      return errorResponse('Court jurisdiction is required.', 'VALIDATION_ERROR', 400);
    }
    if (!plaintiff || typeof plaintiff !== 'string' || !plaintiff.trim())
    {
      return errorResponse('Plaintiff party name is required.', 'VALIDATION_ERROR', 400);
    }
    if (!defendant || typeof defendant !== 'string' || !defendant.trim())
    {
      return errorResponse('Defendant party name is required.', 'VALIDATION_ERROR', 400);
    }

    // Validate enums
    const finalCaseType = caseType?.trim() || 'Commercial Suit';
    if (!CASE_TYPES.includes(finalCaseType))
    {
      return errorResponse(`'${finalCaseType}' is not a valid case type. Allowed: ${CASE_TYPES.join(', ')}`, 'VALIDATION_ERROR', 400);
    }

    const finalCaseStatus = caseStatus?.trim() || 'Active';
    if (!CASE_STATUSES.includes(finalCaseStatus))
    {
      return errorResponse(`'${finalCaseStatus}' is not a valid case status. Allowed: ${CASE_STATUSES.join(', ')}`, 'VALIDATION_ERROR', 400);
    }

    await connectDB();

    // Check unique caseNumber
    const normalizedCaseNumber = caseNumber.trim().toUpperCase();
    const existingCase = await Case.findOne({ caseNumber: normalizedCaseNumber }).exec();
    if (existingCase)
    {
      return errorResponse(`Case with number ${normalizedCaseNumber} already exists.`, 'DUPLICATE_RESOURCE', 409);
    }

    // Verify assigned lawyer if provided
    let verifiedLawyer = null;
    if (assignedLawyer)
    {
      if (!isValidObjectId(assignedLawyer))
      {
        return errorResponse(`Invalid assigned lawyer ID: ${assignedLawyer}`, 'INVALID_IDENTIFIER', 400);
      }
      const lawyerDoc = await User.findById(assignedLawyer).exec();
      if (!lawyerDoc)
      {
        return errorResponse(`Assigned lawyer with ID ${assignedLawyer} not found.`, 'INVALID_REFERENCE', 400);
      }
      if (lawyerDoc.role !== 'Lawyer')
      {
        return errorResponse(`User ${lawyerDoc.fullName} does not hold the Lawyer role.`, 'INVALID_ROLE', 400);
      }
      if (lawyerDoc.accountStatus === 'Suspended')
      {
        return errorResponse('Cannot assign case to a suspended practitioner.', 'ACCOUNT_SUSPENDED', 400);
      }

      // Role check: Lawyers cannot assign cases to other lawyers
      if (authUser.role === 'Lawyer' && assignedLawyer.toString() !== authUser.id.toString())
      {
        return errorResponse('Lawyers cannot assign cases to other practitioners.', 'FORBIDDEN', 403);
      }
      verifiedLawyer = assignedLawyer;
    }
    else if (authUser.role === 'Lawyer')
    {
      verifiedLawyer = authUser.id;
    }

    // Verify related judgments if provided
    let verifiedJudgments = [];
    if (Array.isArray(relatedJudgments) && relatedJudgments.length > 0)
    {
      const uniqueJudgments = [...new Set(relatedJudgments)];
      for (const jId of uniqueJudgments)
      {
        if (!isValidObjectId(jId))
        {
          return errorResponse(`Invalid related judgment ID: ${jId}`, 'INVALID_IDENTIFIER', 400);
        }
      }
      const foundJudgments = await Judgment.find({ _id: { $in: uniqueJudgments } }).select('_id').exec();
      if (foundJudgments.length !== uniqueJudgments.length)
      {
        return errorResponse('One or more referenced related judgments do not exist.', 'INVALID_REFERENCE', 400);
      }
      verifiedJudgments = uniqueJudgments;
    }

    const newCase = await Case.create({
      caseNumber: normalizedCaseNumber,
      caseTitle: caseTitle.trim(),
      caseType: finalCaseType,
      court: court.trim(),
      plaintiff: plaintiff.trim(),
      defendant: defendant.trim(),
      assignedLawyer: verifiedLawyer,
      relatedJudgments: verifiedJudgments,
      caseStatus: finalCaseStatus,
      description: description?.trim() || '',
    });

    const populated = await Case.findById(newCase._id)
      .populate('assignedLawyer', 'fullName email role')
      .populate('relatedJudgments', 'judgmentTitle caseNumber court judgmentDate')
      .exec();

    return successResponse(sanitizeDocument(populated), 'Case created successfully', 201);
  }
  catch (err)
  {
    return handleApiError(err);
  }
}
