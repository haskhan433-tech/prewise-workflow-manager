import { NextRequest, NextResponse } from 'next/server';
import { toErrorResponse } from '@/lib/errors';
import { readJsonBody } from '@/lib/http';
import { transitionRequestStatus } from '@/lib/requestService';
import { resolveActorFromHeaders } from '@/lib/users';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = resolveActorFromHeaders(request.headers);
    const { id } = await context.params;
    const body = await readJsonBody(request);
    const updated = await transitionRequestStatus(id, actor, body);
    return NextResponse.json({ request: updated }, { status: 200 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
