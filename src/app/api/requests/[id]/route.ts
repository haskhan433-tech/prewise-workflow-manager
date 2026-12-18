import { NextRequest, NextResponse } from 'next/server';
import { toErrorResponse } from '@/lib/errors';
import { readJsonBody } from '@/lib/http';
import { getRequestById, updateDraftRequest } from '@/lib/requestService';
import { resolveActorFromHeaders } from '@/lib/users';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const record = await getRequestById(id);
    return NextResponse.json({ request: record }, { status: 200 });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = resolveActorFromHeaders(request.headers);
    const { id } = await context.params;
    const body = await readJsonBody(request);
    const updated = await updateDraftRequest(id, actor, body);
    return NextResponse.json({ request: updated }, { status: 200 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
