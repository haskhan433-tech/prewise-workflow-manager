import { WorkflowRequest } from './types';

function buildSeedRequests(): WorkflowRequest[] {
  return [
    {
      id: 'REQ-1001',
      title: 'Provision read-only analytics replica',
      description:
        'Requesting a dedicated read-only reporting replica for weekly product funnel metrics without impacting production latency.',
      status: 'Submitted',
      createdBy: 'creator-1',
      createdByName: 'Alex Rivera',
      createdAt: '2026-12-18T09:15:00.000Z',
      updatedAt: '2026-12-18T09:40:00.000Z',
      history: [
        {
          from: null,
          to: 'Draft',
          changedBy: 'creator-1',
          actorName: 'Alex Rivera',
          actorRole: 'Creator',
          note: 'Initial draft created',
          timestamp: '2026-12-18T09:15:00.000Z',
        },
        {
          from: 'Draft',
          to: 'Submitted',
          changedBy: 'creator-1',
          actorName: 'Alex Rivera',
          actorRole: 'Creator',
          note: 'Ready for engineering review',
          timestamp: '2026-12-18T09:40:00.000Z',
        },
      ],
    },
    {
      id: 'REQ-1002',
      title: 'Add webhook retry dead-letter alert',
      description:
        'Configure automated Slack alert whenever outbound billing webhooks fail more than three consecutive exponential backoff retries.',
      status: 'Draft',
      createdBy: 'creator-2',
      createdByName: 'Priya Nair',
      createdAt: '2026-12-18T11:05:00.000Z',
      updatedAt: '2026-12-18T11:05:00.000Z',
      history: [
        {
          from: null,
          to: 'Draft',
          changedBy: 'creator-2',
          actorName: 'Priya Nair',
          actorRole: 'Creator',
          note: 'Draft prepared for review team',
          timestamp: '2026-12-18T11:05:00.000Z',
        },
      ],
    },
    {
      id: 'REQ-1003',
      title: 'Rotate staging API signing keys',
      description:
        'Scheduled 90-day key rotation across staging webhook verification services with dual-key overlap for zero downtime.',
      status: 'Approved',
      createdBy: 'creator-1',
      createdByName: 'Alex Rivera',
      createdAt: '2026-12-18T07:30:00.000Z',
      updatedAt: '2026-12-18T08:10:00.000Z',
      history: [
        {
          from: null,
          to: 'Draft',
          changedBy: 'creator-1',
          actorName: 'Alex Rivera',
          actorRole: 'Creator',
          timestamp: '2026-12-18T07:30:00.000Z',
        },
        {
          from: 'Draft',
          to: 'Submitted',
          changedBy: 'creator-1',
          actorName: 'Alex Rivera',
          actorRole: 'Creator',
          timestamp: '2026-12-18T07:45:00.000Z',
        },
        {
          from: 'Submitted',
          to: 'Approved',
          changedBy: 'reviewer-1',
          actorName: 'Jordan Lee',
          actorRole: 'Reviewer',
          note: 'Approved after verifying overlap window',
          timestamp: '2026-12-18T08:10:00.000Z',
        },
      ],
    },
    {
      id: 'REQ-1004',
      title: 'Enable unauthenticated public export endpoint',
      description:
        'Temporary endpoint exposing CSV summaries without session cookies for partner download.',
      status: 'Rejected',
      createdBy: 'creator-2',
      createdByName: 'Priya Nair',
      createdAt: '2026-12-18T06:50:00.000Z',
      updatedAt: '2026-12-18T07:20:00.000Z',
      history: [
        {
          from: null,
          to: 'Draft',
          changedBy: 'creator-2',
          actorName: 'Priya Nair',
          actorRole: 'Creator',
          timestamp: '2026-12-18T06:50:00.000Z',
        },
        {
          from: 'Draft',
          to: 'Submitted',
          changedBy: 'creator-2',
          actorName: 'Priya Nair',
          actorRole: 'Creator',
          timestamp: '2026-12-18T07:00:00.000Z',
        },
        {
          from: 'Submitted',
          to: 'Rejected',
          changedBy: 'reviewer-1',
          actorName: 'Jordan Lee',
          actorRole: 'Reviewer',
          note: 'Rejected: must use signed expiring URLs or authenticated RBAC tokens.',
          timestamp: '2026-12-18T07:20:00.000Z',
        },
      ],
    },
  ];
}

interface StoreContainer {
  requests: Map<string, WorkflowRequest>;
  sequence: number;
}

const globalForStore = globalThis as unknown as {
  __prewiseRequestStore?: StoreContainer;
};

function createInitialContainer(): StoreContainer {
  const map = new Map<string, WorkflowRequest>();
  for (const item of buildSeedRequests()) {
    map.set(item.id, structuredClone(item));
  }
  return { requests: map, sequence: 1004 };
}

function getContainer(): StoreContainer {
  if (!globalForStore.__prewiseRequestStore) {
    globalForStore.__prewiseRequestStore = createInitialContainer();
  }
  return globalForStore.__prewiseRequestStore;
}

export const requestStore = {
  getAll(): WorkflowRequest[] {
    return Array.from(getContainer().requests.values())
      .map((r) => structuredClone(r))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  },

  getById(id: string): WorkflowRequest | undefined {
    const found = getContainer().requests.get(id);
    return found ? structuredClone(found) : undefined;
  },

  nextId(): string {
    const c = getContainer();
    c.sequence += 1;
    return `REQ-${c.sequence}`;
  },

  save(record: WorkflowRequest): WorkflowRequest {
    const copy = structuredClone(record);
    getContainer().requests.set(copy.id, copy);
    return structuredClone(copy);
  },

  resetForTests(seed = true): void {
    if (seed) {
      globalForStore.__prewiseRequestStore = createInitialContainer();
    } else {
      globalForStore.__prewiseRequestStore = { requests: new Map(), sequence: 1000 };
    }
  },
};
