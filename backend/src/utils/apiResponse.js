import { NextResponse } from 'next/server';

// Standard success response generator
export function successResponse(data = {}, message = 'Operation completed successfully', status = 200, meta = null)
{
  const payload = { success: true, data, message };
  if (meta && typeof meta === 'object')
  {
    Object.assign(payload, meta);
  }
  return NextResponse.json(payload, { status });
}

// Standard paginated response generator
export function paginatedResponse(items = [], pagination = {}, message = 'Data retrieved successfully')
{
  return NextResponse.json(
    {
      success: true,
      data: items,
      message,
      currentPage: pagination.page || 1,
      totalPages: pagination.totalPages || 0,
      totalRecords: pagination.total || 0,
      hasNext: Boolean(pagination.hasNext),
      hasPrev: Boolean(pagination.hasPrev),
    },
    { status: 200 }
  );
}

// Standard error response generator
export function errorResponse(message, code = 'BAD_REQUEST', status = 400)
{
  return NextResponse.json(
    {
      success: false,
      error: { code, message },
    },
    { status }
  );
}

// Centralized catch-all error handler for route handlers
export function handleApiError(err, defaultMessage = 'An unexpected server error occurred')
{
  if (err?.digest === 'NEXT_PRERENDER_INTERRUPTED')
  {
    throw err;
  }
  console.error('API Error:', err);

  if (err.status && err.code)
  {
    return errorResponse(err.message, err.code, err.status);
  }

  if (err.name === 'CastError')
  {
    return errorResponse(`Invalid format for ${err.path || 'identifier'}: ${err.value}`, 'INVALID_IDENTIFIER', 400);
  }

  if (err.name === 'ValidationError')
  {
    const messages = Object.values(err.errors || {}).map((e) => e.message);
    return errorResponse(messages.join(', ') || 'Validation failed', 'VALIDATION_ERROR', 400);
  }

  if (err.code === 11000)
  {
    const field = Object.keys(err.keyValue || {})[0] || 'field';
    return errorResponse(`Duplicate value entered for ${field}. It must be unique.`, 'DUPLICATE_RESOURCE', 409);
  }

  const status = err.statusCode || err.status || 500;
  const message = err.message || defaultMessage;
  const code = err.code && typeof err.code === 'string' ? err.code : 'INTERNAL_SERVER_ERROR';

  return errorResponse(message, code, status);
}

const apiResponse = { successResponse, paginatedResponse, errorResponse, handleApiError };
export default apiResponse;
