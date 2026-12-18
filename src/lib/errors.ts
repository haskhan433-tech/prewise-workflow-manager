import { NextResponse } from 'next/server';

export class AppError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export class ValidationError extends AppError {
  constructor(message: string, details?: unknown) {
    super(400, 'VALIDATION_ERROR', message, details);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Missing or invalid user identity header (x-user-id).') {
    super(401, 'UNAUTHORIZED', message);
  }
}

export class ForbiddenError extends AppError {
  constructor(message: string, details?: unknown) {
    super(403, 'FORBIDDEN', message, details);
  }
}

export class NotFoundError extends AppError {
  constructor(message: string) {
    super(404, 'NOT_FOUND', message);
  }
}

export class InvalidTransitionError extends AppError {
  constructor(message: string, details?: unknown) {
    super(409, 'INVALID_TRANSITION', message, details);
  }
}

export class StorageUnavailableError extends AppError {
  constructor() {
    super(
      503,
      'STORAGE_UNAVAILABLE',
      'The request store is temporarily unavailable. Please retry shortly.'
    );
  }
}

export class FeatureUnavailableError extends AppError {
  constructor(message: string) {
    super(503, 'FEATURE_UNAVAILABLE', message);
  }
}

export class UpstreamServiceError extends AppError {
  constructor(message: string) {
    super(502, 'UPSTREAM_SERVICE_ERROR', message);
  }
}

/**
 * Maps domain and validation errors cleanly to structured JSON HTTP responses.
 */
export function toErrorResponse(err: unknown): NextResponse {
  if (err instanceof AppError) {
    return NextResponse.json(
      {
        error: {
          code: err.code,
          message: err.message,
          ...(err.details !== undefined ? { details: err.details } : {}),
        },
      },
      { status: err.status }
    );
  }

  return NextResponse.json(
    {
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected server error occurred.',
      },
    },
    { status: 500 }
  );
}
