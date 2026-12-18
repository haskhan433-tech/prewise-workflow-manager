export const ROLES = ['Creator', 'Reviewer'] as const;
export type Role = (typeof ROLES)[number];

export const REQUEST_STATUSES = [
  'Draft',
  'Submitted',
  'Approved',
  'Rejected',
  'Cancelled',
] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export interface User {
  id: string;
  name: string;
  role: Role;
  title: string;
}

export interface StatusHistoryEntry {
  from: RequestStatus | null;
  to: RequestStatus;
  changedBy: string;
  actorName: string;
  actorRole: Role;
  note?: string;
  timestamp: string;
}

export interface WorkflowRequest {
  id: string;
  title: string;
  description: string;
  status: RequestStatus;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
  history: StatusHistoryEntry[];
}
