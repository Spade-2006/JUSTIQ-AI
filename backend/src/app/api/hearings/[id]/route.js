import { connectDB } from '@/lib/db';
import Hearing from '@/models/Hearing';
import Case from '@/models/Case';
import { requireAuth, checkResourceOwnership } from '@/middleware/auth';
import { successResponse, errorResponse, handleApiError } from '@/utils/apiResponse';
import { isValidObjectId, sanitizeDocument } from '@/utils/dbUtils';
import { HEARING_TYPES, HEARING_STATUSES } from '@/utils/constants';

// GET /api/hearings/[id]
// Retrieves details of a specific hearing, populated with case information.
export async function GET(request, { params })
{
  try
  {
    await requireAuth(request);
    const { id } = await params;

    if (!isValidObjectId(id))
    {
      return errorResponse(`Invalid hearing identifier format: ${id}`, 'INVALID_IDENTIFIER', 400);
    }

    await connectDB();

    const hearing = await Hearing.findById(id)
      .populate({
        path: 'caseReference',
        select: 'caseNumber caseTitle court caseType plaintiff defendant assignedLawyer caseStatus',
        populate: {
          path: 'assignedLawyer',
          select: 'fullName email',
        },
      })
      .exec();

    if (!hearing)
    {
      return errorResponse('Hearing not found', 'RESOURCE_NOT_FOUND', 404);
    }

    return successResponse(sanitizeDocument(hearing), 'Hearing details retrieved successfully');
  }
  catch (err)
  {
    return handleApiError(err);
  }
}

// PATCH /api/hearings/[id]
// Updates hearing details: reschedule date, update status, courtroom, presidingJudge, or notes.
// Enforces resource ownership: only the assigned lawyer, Court Officials, or Admins can modify.
export async function PATCH(request, { params })
{
  try
  {
    const authUser = await requireAuth(request);
    const { id } = await params;

    if (!isValidObjectId(id))
    {
      return errorResponse(`Invalid hearing identifier format: ${id}`, 'INVALID_IDENTIFIER', 400);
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

    const hearing = await Hearing.findById(id).exec();
    if (!hearing)
    {
      return errorResponse('Hearing not found', 'RESOURCE_NOT_FOUND', 404);
    }

    // Ownership check: only assigned lawyer, Court Official, or Admin can modify
    if (hearing.caseReference)
    {
      const referencedCase = await Case.findById(hearing.caseReference).exec();
      if (referencedCase)
      {
        if (referencedCase.assignedLawyer)
        {
          const canModify = checkResourceOwnership(authUser, referencedCase.assignedLawyer, {
            allowAdmin: true,
            allowCourtOfficial: true,
          });
          if (!canModify)
          {
            return errorResponse('Access denied. You do not have permission to modify hearings for this case.', 'FORBIDDEN', 403);
          }
        }
        else if (authUser.role === 'Lawyer')
        {
          return errorResponse('Access denied. Lawyers cannot modify hearings on unassigned cases.', 'FORBIDDEN', 403);
        }
      }
    }

    // If updating caseReference, verify the new case exists and ownership holds
    if (body.caseReference !== undefined)
    {
      if (!isValidObjectId(body.caseReference))
      {
        return errorResponse(`Invalid caseReference ID: ${body.caseReference}`, 'INVALID_IDENTIFIER', 400);
      }
      const newCase = await Case.findById(body.caseReference).exec();
      if (!newCase)
      {
        return errorResponse(`Referenced case ${body.caseReference} does not exist.`, 'INVALID_REFERENCE', 400);
      }
      if (authUser.role === 'Lawyer' && String(newCase.assignedLawyer) !== String(authUser.id))
      {
        return errorResponse('Cannot move hearing to a case not assigned to your chambers.', 'FORBIDDEN', 403);
      }
      hearing.caseReference = body.caseReference;
    }

    // Validate hearingDate if updating
    if (body.hearingDate !== undefined)
    {
      const parsed = new Date(body.hearingDate);
      if (isNaN(parsed.getTime()))
      {
        return errorResponse('Invalid hearingDate format', 'VALIDATION_ERROR', 400);
      }
      hearing.hearingDate = parsed;
    }

    // Validate status if updating
    if (body.status !== undefined)
    {
      const trimmedStatus = String(body.status).trim();
      if (!HEARING_STATUSES.includes(trimmedStatus))
      {
        return errorResponse(`'${trimmedStatus}' is not a valid hearing status. Allowed: ${HEARING_STATUSES.join(', ')}`, 'VALIDATION_ERROR', 400);
      }
      hearing.status = trimmedStatus;
    }

    // Validate hearingType if updating
    if (body.hearingType !== undefined)
    {
      const trimmedType = String(body.hearingType).trim();
      if (!HEARING_TYPES.includes(trimmedType))
      {
        return errorResponse(`'${trimmedType}' is not a valid hearing type. Allowed: ${HEARING_TYPES.join(', ')}`, 'VALIDATION_ERROR', 400);
      }
      hearing.hearingType = trimmedType;
    }

    // Update other updatable fields
    const safeFields = ['hearingTime', 'courtroom', 'presidingJudge', 'notes'];
    for (const field of safeFields)
    {
      if (body[field] !== undefined)
      {
        hearing[field] = typeof body[field] === 'string' ? body[field].trim() : body[field];
      }
    }

    await hearing.save();

    const updated = await Hearing.findById(id)
      .populate('caseReference', 'caseNumber caseTitle court plaintiff defendant assignedLawyer')
      .exec();

    return successResponse(sanitizeDocument(updated), 'Hearing updated successfully');
  }
  catch (err)
  {
    return handleApiError(err);
  }
}

// DELETE /api/hearings/[id]
// Deletes or cancels a hearing record.
// Enforces resource ownership: only the assigned lawyer, Court Officials, or Admins can delete.
export async function DELETE(request, { params })
{
  try
  {
    const authUser = await requireAuth(request);
    const { id } = await params;

    if (!isValidObjectId(id))
    {
      return errorResponse(`Invalid hearing identifier format: ${id}`, 'INVALID_IDENTIFIER', 400);
    }

    await connectDB();

    const hearing = await Hearing.findById(id).exec();
    if (!hearing)
    {
      return errorResponse('Hearing not found', 'RESOURCE_NOT_FOUND', 404);
    }

    // Ownership check: only assigned lawyer, Court Official, or Admin can delete
    if (hearing.caseReference)
    {
      const referencedCase = await Case.findById(hearing.caseReference).exec();
      if (referencedCase)
      {
        if (referencedCase.assignedLawyer)
        {
          const canDelete = checkResourceOwnership(authUser, referencedCase.assignedLawyer, {
            allowAdmin: true,
            allowCourtOfficial: true,
          });
          if (!canDelete)
          {
            return errorResponse('Access denied. You do not have permission to delete hearings for this case.', 'FORBIDDEN', 403);
          }
        }
        else if (authUser.role === 'Lawyer')
        {
          return errorResponse('Access denied. Lawyers cannot delete hearings on unassigned cases.', 'FORBIDDEN', 403);
        }
      }
    }

    await Hearing.findByIdAndDelete(id).exec();

    return successResponse({ id }, 'Hearing deleted successfully');
  }
  catch (err)
  {
    return handleApiError(err);
  }
}
