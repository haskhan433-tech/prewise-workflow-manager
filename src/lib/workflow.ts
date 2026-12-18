import { ForbiddenError, InvalidTransitionError } from './errors';
import { RequestStatus, Role } from './types';

interface TransitionRule {
  allowedRoles: readonly Role[];
  description: string;
}

/**
 * Declarative state machine table enforcing workflow progression and role access control.
 */
const TRANSITION_TABLE: Record<
  RequestStatus,
  Partial<Record<RequestStatus, TransitionRule>>
> = {
  Draft: {
    Submitted: {
      allowedRoles: ['Creator'],
      description: 'Submit draft request for review',
    },
    Cancelled: {
      allowedRoles: ['Creator'],
      description: 'Cancel draft request before submission',
    },
  },
  Submitted: {
    Approved: {
      allowedRoles: ['Reviewer'],
      description: 'Approve submitted request',
    },
    Rejected: {
      allowedRoles: ['Reviewer'],
      description: 'Reject submitted request',
    },
    Cancelled: {
      allowedRoles: ['Creator'],
      description: 'Withdraw and cancel request before approval',
    },
  },
  Approved: {},
  Rejected: {},
  Cancelled: {},
};

export interface TransitionValidationInput {
  currentStatus: RequestStatus;
  targetStatus: RequestStatus;
  actorRole: Role;
}

/**
 * Centralized status transition validator invoked by the backend before mutating state.
 * Throws InvalidTransitionError (409) for invalid state moves and ForbiddenError (403)
 * when the actor's role is unauthorized for a valid state transition.
 */
export function validateStatusTransition({
  currentStatus,
  targetStatus,
  actorRole,
}: TransitionValidationInput): void {
  if (currentStatus === targetStatus) {
    throw new InvalidTransitionError(
      `Request is already in "${currentStatus}" status.`,
      { currentStatus, targetStatus, allowedNextStatuses: getAllowedTargets(currentStatus) }
    );
  }

  if (currentStatus === 'Approved' && targetStatus === 'Cancelled') {
    throw new InvalidTransitionError(
      'Approved requests cannot be cancelled; cancellation is permitted only before approval.',
      { currentStatus, targetStatus, allowedNextStatuses: [] }
    );
  }

  const rule = TRANSITION_TABLE[currentStatus]?.[targetStatus];
  if (!rule) {
    throw new InvalidTransitionError(
      `Invalid status transition from "${currentStatus}" to "${targetStatus}".`,
      {
        currentStatus,
        targetStatus,
        allowedNextStatuses: getAllowedTargets(currentStatus),
      }
    );
  }

  if (!rule.allowedRoles.includes(actorRole)) {
    throw new ForbiddenError(
      `Role "${actorRole}" is not permitted to transition a request from "${currentStatus}" to "${targetStatus}". Required role: ${rule.allowedRoles.join(' or ')}.`,
      {
        currentStatus,
        targetStatus,
        actorRole,
        requiredRoles: rule.allowedRoles,
      }
    );
  }
}

/**
 * Returns every valid target status from a given current status regardless of role.
 */
export function getAllowedTargets(currentStatus: RequestStatus): RequestStatus[] {
  return Object.keys(TRANSITION_TABLE[currentStatus] || {}) as RequestStatus[];
}

/**
 * Returns only the target statuses permitted for both the current status and actor role.
 */
export function getPermittedActionsForRole(
  currentStatus: RequestStatus,
  actorRole: Role
): Array<{ targetStatus: RequestStatus; description: string }> {
  const edges = TRANSITION_TABLE[currentStatus] || {};
  const result: Array<{ targetStatus: RequestStatus; description: string }> = [];

  for (const [status, rule] of Object.entries(edges) as Array<
    [RequestStatus, TransitionRule]
  >) {
    if (rule.allowedRoles.includes(actorRole)) {
      result.push({ targetStatus: status, description: rule.description });
    }
  }
  return result;
}
