import { NextRequest, NextResponse } from 'next/server';
import { toErrorResponse } from '@/lib/errors';
import { readJsonBody } from '@/lib/http';
import { createDraftRequest, listRequests } from '@/lib/requestService';
import { resolveActorFromHeaders } from '@/lib/users';

export async function GET(request: NextRequest) {
  try {
    const search = request.nextUrl.searchParams;
    const data = await listRequests({
      status: search.get('status') ?? undefined,
      createdBy: search.get('createdBy') ?? undefined,
    });
    return NextResponse.json(data, { status: 200 });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const actor = resolveActorFromHeaders(request.headers);
    const body = await readJsonBody(request);
    const created = await createDraftRequest(actor, body);
    return NextResponse.json({ request: created }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
