import { StorageUnavailableError } from './errors';
import { randomUUID } from 'node:crypto';
import { requestStore } from './store';
import type { WorkflowRequest } from './types';

type RequestRow = {
  id: string;
  title: string;
  description: string;
  status: WorkflowRequest['status'];
  created_by: string;
  created_by_name: string;
  created_at: string;
  updated_at: string;
  history: WorkflowRequest['history'];
};

const supabaseUrl = process.env.SUPABASE_URL?.replace(/\/$/, '');
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
// Keep the assessment demo usable without external infrastructure. Persistence
// is an explicit deployment choice so incomplete integrations cannot block it.
const isSupabaseConfigured = process.env.STORAGE_DRIVER === 'supabase' && Boolean(supabaseUrl && supabaseServiceKey);
let seedPromise: Promise<void> | undefined;

function toRow(request: WorkflowRequest): RequestRow {
  return {
    id: request.id,
    title: request.title,
    description: request.description,
    status: request.status,
    created_by: request.createdBy,
    created_by_name: request.createdByName,
    created_at: request.createdAt,
    updated_at: request.updatedAt,
    history: request.history,
  };
}

function fromRow(row: RequestRow): WorkflowRequest {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    status: row.status,
    createdBy: row.created_by,
    createdByName: row.created_by_name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    history: row.history,
  };
}

async function databaseRequest(path: string, init?: RequestInit): Promise<Response> {
  if (!supabaseUrl || !supabaseServiceKey) throw new StorageUnavailableError();
  try {
    const response = await fetch(`${supabaseUrl}/rest/v1/${path}`, {
      ...init,
      cache: 'no-store',
      headers: {
        apikey: supabaseServiceKey,
        Authorization: `Bearer ${supabaseServiceKey}`,
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    });
    if (!response.ok) {
      console.error('Request storage operation failed', { status: response.status });
    }
    return response;
  } catch {
    console.error('Request storage connection failed');
    throw new StorageUnavailableError();
  }
}

async function readRows(path: string): Promise<RequestRow[]> {
  const response = await databaseRequest(path);
  if (!response.ok) throw new StorageUnavailableError();
  return (await response.json()) as RequestRow[];
}

async function ensureSeeded(): Promise<void> {
  if (!isSupabaseConfigured) return;
  if (!seedPromise) {
    seedPromise = (async () => {
      const rows = await readRows('workflow_requests?select=id&limit=1');
      if (rows.length > 0) return;
      const seedRows = requestStore.getAll().map(toRow);
      const response = await databaseRequest('workflow_requests', {
        method: 'POST',
        headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
        body: JSON.stringify(seedRows),
      });
      if (!response.ok) throw new StorageUnavailableError();
    })().catch((error) => {
      seedPromise = undefined;
      throw error;
    });
  }
  await seedPromise;
}

function makeId(): string {
  return `REQ-${Date.now().toString(36)}-${randomUUID().slice(0, 8)}`;
}

export const requestRepository = {
  isSupabaseConfigured,
  nextId: makeId,

  async getAll(): Promise<WorkflowRequest[]> {
    if (!isSupabaseConfigured) return requestStore.getAll();
    await ensureSeeded();
    const rows = await readRows('workflow_requests?select=*&order=updated_at.desc');
    return rows.map(fromRow);
  },

  async getById(id: string): Promise<WorkflowRequest | undefined> {
    if (!isSupabaseConfigured) return requestStore.getById(id);
    await ensureSeeded();
    const query = new URLSearchParams({ select: '*', id: `eq.${id}`, limit: '1' });
    const rows = await readRows(`workflow_requests?${query.toString()}`);
    return rows[0] ? fromRow(rows[0]) : undefined;
  },

  async save(request: WorkflowRequest): Promise<WorkflowRequest> {
    if (!isSupabaseConfigured) return requestStore.save(request);
    await ensureSeeded();
    const response = await databaseRequest('workflow_requests?on_conflict=id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
      body: JSON.stringify(toRow(request)),
    });
    if (!response.ok) throw new StorageUnavailableError();
    const rows = (await response.json()) as RequestRow[];
    return fromRow(rows[0] ?? toRow(request));
  },
};
