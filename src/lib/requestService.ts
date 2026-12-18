import { ForbiddenError, NotFoundError, ValidationError } from './errors';
import {
  createRequestSchema,
  listRequestsQuerySchema,
  transitionRequestSchema,
  updateDraftSchema,
} from './schemas';
import { requestRepository } from './repository';
import { RequestStatus, User, WorkflowRequest } from './types';
import { validateStatusTransition } from './workflow';

function parseZodOrThrow<T>(
  schema: { safeParse: (data: unknown) => { success: boolean; data?: T; error?: { flatten: () => unknown } } },
  payload: unknown
): T {
  const result = schema.safeParse(payload);
  if (!result.success) {
    throw new ValidationError('Input payload failed validation.', result.error?.flatten());
  }
  return result.data as T;
}

/**
 * Lists workflow requests with optional status and creator filters plus per-status summary counts.
 */
export async function listRequests(rawQuery: Record<string, string | undefined>) {
  const query = parseZodOrThrow(listRequestsQuerySchema, {
    status: rawQuery.status || undefined,
    createdBy: rawQuery.createdBy || undefined,
  });

  const all = await requestRepository.getAll();
  const counts: Record<RequestStatus, number> = {
    Draft: 0,
    Submitted: 0,
    Approved: 0,
    Rejected: 0,
    Cancelled: 0,
  };

  for (const req of all) {
    counts[req.status] += 1;
  }

  const filtered = all.filter((req) => {
    if (query.status && req.status !== query.status) return false;
    if (query.createdBy && req.createdBy !== query.createdBy) return false;
    return true;
  });

  return { requests: filtered, counts, total: all.length };
}

/**
 * Retrieves a single workflow request or throws NotFoundError (404).
 */
export async function getRequestById(id: string): Promise<WorkflowRequest> {
  const found = await requestRepository.getById(id);
  if (!found) {
    throw new NotFoundError(`Request "${id}" was not found.`);
  }
  return found;
}

/**
 * Creates a new request in Draft status. Enforces Creator-only access and Zod payload validation.
 */
export async function createDraftRequest(actor: User, rawBody: unknown): Promise<WorkflowRequest> {
  if (actor.role !== 'Creator') {
    throw new ForbiddenError(
      `Only users with role "Creator" can create draft requests (received "${actor.role}").`
    );
  }

  const input = parseZodOrThrow(createRequestSchema, rawBody);
  const now = new Date().toISOString();
  const record: WorkflowRequest = {
    id: requestRepository.nextId(),
    title: input.title,
    description: input.description,
    status: 'Draft',
    createdBy: actor.id,
    createdByName: actor.name,
    createdAt: now,
    updatedAt: now,
    history: [
      {
        from: null,
        to: 'Draft',
        changedBy: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        note: 'Created as Draft',
        timestamp: now,
      },
    ],
  };

  return requestRepository.save(record);
}

/**
 * Updates title or description of an existing Draft request. Only Creator role is permitted.
 */
export async function updateDraftRequest(
  id: string,
  actor: User,
  rawBody: unknown
): Promise<WorkflowRequest> {
  if (actor.role !== 'Creator') {
    throw new ForbiddenError('Only a Creator can edit draft request fields.');
  }

  const existing = await getRequestById(id);
  if (existing.createdBy !== actor.id) {
    throw new ForbiddenError('Creators can edit only their own draft requests.');
  }
  if (existing.status !== 'Draft') {
    throw new ForbiddenError(
      `Only requests in "Draft" status can be edited (current status: "${existing.status}").`
    );
  }

  const input = parseZodOrThrow(updateDraftSchema, rawBody);
  const updated: WorkflowRequest = {
    ...existing,
    title: input.title ?? existing.title,
    description: input.description ?? existing.description,
    updatedAt: new Date().toISOString(),
  };

  return requestRepository.save(updated);
}

/**
 * Transitions a request to a new workflow status via centralized role + state machine validation.
 */
export async function transitionRequestStatus(
  id: string,
  actor: User,
  rawBody: unknown
): Promise<WorkflowRequest> {
  const input = parseZodOrThrow(transitionRequestSchema, rawBody);
  const existing = await getRequestById(id);
  if (input.targetStatus === 'Cancelled' && actor.role === 'Creator' && existing.createdBy !== actor.id) {
    throw new ForbiddenError('Creators can cancel only their own requests.');
  }

  validateStatusTransition({
    currentStatus: existing.status,
    targetStatus: input.targetStatus,
    actorRole: actor.role,
  });

  const now = new Date().toISOString();
  const updated: WorkflowRequest = {
    ...existing,
    status: input.targetStatus,
    updatedAt: now,
    history: [
      ...existing.history,
      {
        from: existing.status,
        to: input.targetStatus,
        changedBy: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        ...(input.note ? { note: input.note } : {}),
        timestamp: now,
      },
    ],
  };

  return requestRepository.save(updated);
}
