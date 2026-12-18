import { UnauthorizedError } from './errors';
import { Role, User } from './types';

export const DEMO_USERS: readonly User[] = [
  {
    id: 'creator-1',
    name: 'Alex Rivera',
    role: 'Creator',
    title: 'Operations Coordinator',
  },
  {
    id: 'creator-2',
    name: 'Priya Nair',
    role: 'Creator',
    title: 'Product Specialist',
  },
  {
    id: 'reviewer-1',
    name: 'Jordan Lee',
    role: 'Reviewer',
    title: 'Engineering Manager',
  },
];

const USER_MAP = new Map<string, User>(DEMO_USERS.map((u) => [u.id, u]));

export function findUserById(userId: string): User | undefined {
  return USER_MAP.get(userId);
}

/**
 * Resolves the acting user from HTTP headers against the server user directory.
 * Never allows a caller to escalate privileges by sending a mismatched role header.
 */
export function resolveActorFromHeaders(headers: Headers): User {
  const userId = headers.get('x-user-id')?.trim();
  if (!userId) {
    throw new UnauthorizedError(
      'Authentication header "x-user-id" is required (for example: "creator-1" or "reviewer-1").'
    );
  }

  const user = USER_MAP.get(userId);
  if (!user) {
    throw new UnauthorizedError(`Unknown user id "${userId}".`);
  }

  const claimedRole = headers.get('x-user-role')?.trim() as Role | undefined;
  if (claimedRole && claimedRole !== user.role) {
    throw new UnauthorizedError(
      `Role mismatch for user "${user.id}": expected "${user.role}".`
    );
  }

  return user;
}
