import { connectDB } from '@/lib/db';
import Case from '@/models/Case';
import User from '@/models/User';
import Judgment from '@/models/Judgment';
import Hearing from '@/models/Hearing';
import { requireAuth, checkResourceOwnership } from '@/middleware/auth';
import { successResponse, errorResponse, handleApiError } from '@/utils/apiResponse';
import { isValidObjectId, sanitizeDocument } from '@/utils/dbUtils';
import { CASE_TYPES, CASE_STATUSES } from '@/utils/constants';

// GET /api/cases/[id]
// Retrieves details for a specific case, including assigned lawyer,
// related judgments, and chronological hearing history.
export async function GET(request, { params })
{
  try
  {
    await requireAuth(request);
    const { id } = await params;

    if (!isValidObjectId(id))
    {
      return errorResponse(`Invalid case identifier format: ${id}`, 'INVALID_IDENTIFIER', 400);
    }

    await connectDB();

    const [caseDoc, hearings] = await Promise.all([
      Case.findById(id)
        .populate('assignedLawyer', 'fullName email role')
        .populate('relatedJudgments', 'judgmentTitle caseNumber court judgmentDate')
        .exec(),
      Hearing.find({ caseReference: id })
        .sort({ hearingDate: -1 })
        .exec(),
    ]);

    if (!caseDoc)
    {
      return errorResponse('Case not found', 'RESOURCE_NOT_FOUND', 404);
    }

    const sanitizedCase = sanitizeDocument(caseDoc);
    sanitizedCase.hearings = hearings.map(sanitizeDocument);

    return successResponse(sanitizedCase, 'Case details retrieved successfully');
  }
  catch (err)
  {
    return handleApiError(err);
  }
}

// PATCH /api/cases/[id]
// Updates case details, status, assigned lawyer, or linked judgments.
// Protected against mass assignment and unauthorized reassignments.
export async function PATCH(request, { params })
{
  try
  {
    const authUser = await requireAuth(request);
    const { id } = await params;

    if (!isValidObjectId(id))
    {
      return errorResponse(`Invalid case identifier format: ${id}`, 'INVALID_IDENTIFIER', 400);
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

    // Explicitly reject modifications to protected fields
    const protectedFields = ['_id', 'id', 'createdBy', 'createdAt', 'updatedAt'];
    for (const field of protectedFields)
    {
      if (body[field] !== undefined)
      {
        return errorResponse(`Modification of protected field '${field}' is not permitted.`, 'FORBIDDEN_FIELD', 400);
      }
    }

    await connectDB();

    const existingCase = await Case.findById(id).exec();
    if (!existingCase)
    {
      return errorResponse('Case not found', 'RESOURCE_NOT_FOUND', 404);
    }

    // Role and ownership check
    if (authUser.role === 'Lawyer')
    {
      if (existingCase.assignedLawyer)
      {
        if (!checkResourceOwnership(authUser, existingCase.assignedLawyer, { allowAdmin: true, allowCourtOfficial: true }))
        {
          return errorResponse('Access denied. You can only modify cases assigned to your chambers.', 'FORBIDDEN', 403);
        }
      }
      else
      {
        // Unassigned case: Lawyer may only modify if claiming the case for themselves
        if (String(body.assignedLawyer) !== String(authUser.id))
        {
          return errorResponse('Access denied. Unassigned cases can only be modified by claiming them or by Court Officials.', 'FORBIDDEN', 403);
        }
      }
    }

    // If changing caseNumber, ensure uniqueness
    if (body.caseNumber && body.caseNumber.trim().toUpperCase() !== existingCase.caseNumber)
    {
      const normalizedNum = body.caseNumber.trim().toUpperCase();
      const duplicate = await Case.findOne({
        caseNumber: normalizedNum,
        _id: { $ne: id },
      }).exec();
      if (duplicate)
      {
        return errorResponse(`Case number ${normalizedNum} is already in use.`, 'DUPLICATE_RESOURCE', 409);
      }
      existingCase.caseNumber = normalizedNum;
    }

    // Validate caseType if updating
    if (body.caseType !== undefined)
    {
      const trimmedCaseType = String(body.caseType).trim();
      if (!CASE_TYPES.includes(trimmedCaseType))
      {
        return errorResponse(`'${trimmedCaseType}' is not a valid case type. Allowed: ${CASE_TYPES.join(', ')}`, 'VALIDATION_ERROR', 400);
      }
      existingCase.caseType = trimmedCaseType;
    }

    // Validate caseStatus if updating
    if (body.caseStatus !== undefined)
    {
      const trimmedStatus = String(body.caseStatus).trim();
      if (!CASE_STATUSES.includes(trimmedStatus))
      {
        return errorResponse(`'${trimmedStatus}' is not a valid case status. Allowed: ${CASE_STATUSES.join(', ')}`, 'VALIDATION_ERROR', 400);
      }
      existingCase.caseStatus = trimmedStatus;
    }

    // Verify assigned lawyer if updating
    if (body.assignedLawyer !== undefined)
    {
      if (authUser.role === 'Lawyer' && String(body.assignedLawyer) !== String(authUser.id))
      {
        return errorResponse('Lawyers cannot reassign cases to other practitioners.', 'FORBIDDEN', 403);
      }
      if (body.assignedLawyer === null || body.assignedLawyer === '')
      {
        existingCase.assignedLawyer = null;
      }
      else
      {
        if (!isValidObjectId(body.assignedLawyer))
        {
          return errorResponse(`Invalid assigned lawyer ID: ${body.assignedLawyer}`, 'INVALID_IDENTIFIER', 400);
        }
        const lawyerDoc = await User.findById(body.assignedLawyer).exec();
        if (!lawyerDoc)
        {
          return errorResponse('Assigned lawyer not found.', 'INVALID_REFERENCE', 400);
        }
        if (lawyerDoc.role !== 'Lawyer')
        {
          return errorResponse(`User ${lawyerDoc.fullName} does not hold the Lawyer role.`, 'INVALID_ROLE', 400);
        }
        if (lawyerDoc.accountStatus === 'Suspended')
        {
          return errorResponse('Cannot assign case to a suspended practitioner.', 'ACCOUNT_SUSPENDED', 400);
        }
        existingCase.assignedLawyer = body.assignedLawyer;
      }
    }

    // Verify related judgments if updating
    if (body.relatedJudgments !== undefined)
    {
      if (!Array.isArray(body.relatedJudgments))
      {
        return errorResponse('relatedJudgments must be an array of IDs', 'VALIDATION_ERROR', 400);
      }
      const uniqueJudgments = [...new Set(body.relatedJudgments)];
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
      existingCase.relatedJudgments = uniqueJudgments;
    }

    // Update other allowed fields
    const safeFields = ['caseTitle', 'court', 'plaintiff', 'defendant', 'description'];
    for (const field of safeFields)
    {
      if (body[field] !== undefined)
      {
        existingCase[field] = typeof body[field] === 'string' ? body[field].trim() : body[field];
      }
    }

    await existingCase.save();

    const updated = await Case.findById(id)
      .populate('assignedLawyer', 'fullName email role')
      .populate('relatedJudgments', 'judgmentTitle caseNumber court judgmentDate')
      .exec();

    return successResponse(sanitizeDocument(updated), 'Case updated successfully');
  }
  catch (err)
  {
    return handleApiError(err);
  }
}

// DELETE /api/cases/[id]
// Deletes a case record and cleans up associated hearing schedules.
// Restricted to Court Officials, Admins, or the assigned Lawyer.
export async function DELETE(request, { params })
{
  try
  {
    const authUser = await requireAuth(request);
    const { id } = await params;

    if (!isValidObjectId(id))
    {
      return errorResponse(`Invalid case identifier format: ${id}`, 'INVALID_IDENTIFIER', 400);
    }

    await connectDB();

    const caseDoc = await Case.findById(id).exec();
    if (!caseDoc)
    {
      return errorResponse('Case not found', 'RESOURCE_NOT_FOUND', 404);
    }

    const canDelete = checkResourceOwnership(authUser, caseDoc.assignedLawyer, {
      allowAdmin: true,
      allowCourtOfficial: true,
    });

    if (!canDelete)
    {
      return errorResponse('Access denied. You do not have permission to delete this case.', 'FORBIDDEN', 403);
    }

    // Delete associated hearings to preserve referential integrity
    await Hearing.deleteMany({ caseReference: id }).exec();
    await Case.findByIdAndDelete(id).exec();

    return successResponse({ id }, 'Case and associated hearings deleted successfully');
  }
  catch (err)
  {
    return handleApiError(err);
  }
}
