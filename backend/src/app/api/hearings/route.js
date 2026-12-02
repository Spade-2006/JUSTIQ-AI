import { connectDB } from '@/lib/db';
import Hearing from '@/models/Hearing';
import Case from '@/models/Case';
import { requireAuth, checkResourceOwnership } from '@/middleware/auth';
import { successResponse, paginatedResponse, errorResponse, handleApiError } from '@/utils/apiResponse';
import { isValidObjectId, sanitizeDocument } from '@/utils/dbUtils';
import { HEARING_TYPES, HEARING_STATUSES } from '@/utils/constants';

// GET /api/hearings
// Retrieves hearing schedules with filtering by date, status, courtroom, court, and caseReference.
// Sorts upcoming hearings chronologically.
export async function GET(request)
{
  try
  {
    const authUser = await requireAuth(request);
    await connectDB();

    const { searchParams } = new URL(request.url);

    const caseId = searchParams.get('caseId')?.trim();
    const status = searchParams.get('status')?.trim();
    const courtroom = searchParams.get('courtroom')?.trim();
    const hearingType = searchParams.get('hearingType')?.trim();
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');
    const sortBy = searchParams.get('sortBy') || 'hearingDate';
    const order = searchParams.get('order')?.toLowerCase() === 'desc' ? -1 : 1; // Default ascending for schedule
    const page = Math.max(1, parseInt(searchParams.get('page'), 10) || 1);
    const limit = Math.max(1, Math.min(100, parseInt(searchParams.get('limit'), 10) || 20));

    const filter = {};
    if (authUser.role === 'Lawyer')
    {
      const userCaseIds = await Case.find({ assignedLawyer: authUser.id }).distinct('_id').exec();
      filter.caseReference = { $in: userCaseIds };
    }

    if (caseId)
    {
      if (!isValidObjectId(caseId))
      {
        return errorResponse(`Invalid case ID format: ${caseId}`, 'INVALID_IDENTIFIER', 400);
      }
      filter.caseReference = caseId;
    }

    if (status)
    {
      if (!HEARING_STATUSES.includes(status))
      {
        return errorResponse(`'${status}' is not a valid hearing status. Allowed: ${HEARING_STATUSES.join(', ')}`, 'VALIDATION_ERROR', 400);
      }
      filter.status = status;
    }

    if (courtroom)
    {
      filter.courtroom = courtroom;
    }

    if (hearingType)
    {
      if (!HEARING_TYPES.includes(hearingType))
      {
        return errorResponse(`'${hearingType}' is not a valid hearing type. Allowed: ${HEARING_TYPES.join(', ')}`, 'VALIDATION_ERROR', 400);
      }
      filter.hearingType = hearingType;
    }

    if (startDate || endDate)
    {
      filter.hearingDate = {};
      if (startDate)
      {
        const start = new Date(startDate);
        if (isNaN(start.getTime()))
        {
          return errorResponse(`Invalid startDate format: ${startDate}`, 'VALIDATION_ERROR', 400);
        }
        filter.hearingDate.$gte = start;
      }
      if (endDate)
      {
        const end = new Date(endDate);
        if (isNaN(end.getTime()))
        {
          return errorResponse(`Invalid endDate format: ${endDate}`, 'VALIDATION_ERROR', 400);
        }
        filter.hearingDate.$lte = end;
      }
      if (Object.keys(filter.hearingDate).length === 0)
      {
        delete filter.hearingDate;
      }
    }

    const allowedSort = ['hearingDate', 'createdAt', 'status'];
    const sortField = allowedSort.includes(sortBy) ? sortBy : 'hearingDate';
    const sortOptions = { [sortField]: order };

    const skip = (page - 1) * limit;

    const [hearings, total] = await Promise.all([
      Hearing.find(filter)
        .sort(sortOptions)
        .skip(skip)
        .limit(limit)
        .populate({
          path: 'caseReference',
          select: 'caseNumber caseTitle court caseType plaintiff defendant assignedLawyer caseStatus',
          populate: {
            path: 'assignedLawyer',
            select: 'fullName email',
          },
        })
        .exec(),
      Hearing.countDocuments(filter),
    ]);

    return paginatedResponse(
      hearings.map(sanitizeDocument),
      {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
        hasNext: page * limit < total,
        hasPrev: page > 1,
      },
      'Hearings retrieved successfully'
    );
  }
  catch (err)
  {
    return handleApiError(err);
  }
}

// POST /api/hearings
// Schedules a new hearing.
// Validates existence of the referenced Case and enforces lawyer ownership.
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
      caseReference,
      hearingDate,
      hearingTime,
      courtroom,
      presidingJudge,
      hearingType,
      status,
      notes,
    } = body;

    // Field validations
    if (!caseReference)
    {
      return errorResponse('caseReference is required.', 'VALIDATION_ERROR', 400);
    }
    if (!isValidObjectId(caseReference))
    {
      return errorResponse(`Invalid caseReference ID format: ${caseReference}`, 'INVALID_IDENTIFIER', 400);
    }
    if (!hearingDate)
    {
      return errorResponse('hearingDate is required.', 'VALIDATION_ERROR', 400);
    }
    const parsedDate = new Date(hearingDate);
    if (isNaN(parsedDate.getTime()))
    {
      return errorResponse('Invalid hearingDate format.', 'VALIDATION_ERROR', 400);
    }

    // Validate enums if provided
    const finalHearingType = hearingType?.trim() || 'Final Arguments';
    if (!HEARING_TYPES.includes(finalHearingType))
    {
      return errorResponse(`'${finalHearingType}' is not a valid hearing type. Allowed: ${HEARING_TYPES.join(', ')}`, 'VALIDATION_ERROR', 400);
    }

    const finalStatus = status?.trim() || 'Upcoming';
    if (!HEARING_STATUSES.includes(finalStatus))
    {
      return errorResponse(`'${finalStatus}' is not a valid hearing status. Allowed: ${HEARING_STATUSES.join(', ')}`, 'VALIDATION_ERROR', 400);
    }

    await connectDB();

    // Verify referenced case exists
    const referencedCase = await Case.findById(caseReference).exec();
    if (!referencedCase)
    {
      return errorResponse(`Referenced case ${caseReference} does not exist.`, 'INVALID_REFERENCE', 400);
    }

    // Ownership check: if assigned, only assigned lawyer, Court Official, or Admin can schedule
    if (referencedCase.assignedLawyer)
    {
      const canSchedule = checkResourceOwnership(authUser, referencedCase.assignedLawyer, {
        allowAdmin: true,
        allowCourtOfficial: true,
      });
      if (!canSchedule)
      {
        return errorResponse('Access denied. You do not have permission to schedule hearings for this case.', 'FORBIDDEN', 403);
      }
    }
    else if (authUser.role === 'Lawyer')
    {
      return errorResponse('Access denied. Lawyers can only schedule hearings for cases assigned to their chambers.', 'FORBIDDEN', 403);
    }

    const newHearing = await Hearing.create({
      caseReference,
      hearingDate: parsedDate,
      hearingTime: hearingTime?.trim() || '10:30 AM',
      courtroom: courtroom?.trim() || 'Court Hall 4',
      presidingJudge: presidingJudge?.trim() || 'Presiding District Judge',
      hearingType: finalHearingType,
      status: finalStatus,
      notes: notes?.trim() || '',
    });

    const populated = await Hearing.findById(newHearing._id)
      .populate('caseReference', 'caseNumber caseTitle court plaintiff defendant assignedLawyer')
      .exec();

    return successResponse(sanitizeDocument(populated), 'Hearing scheduled successfully', 201);
  }
  catch (err)
  {
    return handleApiError(err);
  }
}
