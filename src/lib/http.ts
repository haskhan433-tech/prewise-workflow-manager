import { NextRequest } from 'next/server';
import { ValidationError } from './errors';

/**
 * Parses a JSON HTTP request body and raises ValidationError (400) on malformed syntax.
 */
export async function readJsonBody(request: NextRequest): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new ValidationError('Request body must be valid JSON.');
  }
}
