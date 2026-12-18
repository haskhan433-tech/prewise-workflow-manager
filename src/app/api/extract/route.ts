import { NextRequest, NextResponse } from 'next/server';
import { toErrorResponse, ValidationError } from '@/lib/errors';
import { extractRequestFromNotes, extractionInputSchema } from '@/lib/extraction';
import { readJsonBody } from '@/lib/http';

type RateBucket = { count: number; resetAt: number };
const globalRateLimit = globalThis as typeof globalThis & {
  __prewiseExtractRateLimit?: Map<string, RateBucket>;
};
const buckets = globalRateLimit.__prewiseExtractRateLimit ?? new Map<string, RateBucket>();
globalRateLimit.__prewiseExtractRateLimit = buckets;

function isRateLimited(request: NextRequest): boolean {
  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  const ip = request.headers.get('x-real-ip')?.trim() || forwarded || 'unknown';
  const now = Date.now();
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
  const current = buckets.get(ip);
  if (!current || current.resetAt <= now) {
    buckets.set(ip, { count: 1, resetAt: now + 60_000 });
    return false;
  }
  current.count += 1;
  return current.count > 12;
}

export async function POST(request: NextRequest) {
  if (isRateLimited(request)) {
    return NextResponse.json(
      { error: { code: 'RATE_LIMITED', message: 'Please wait a minute before trying AI extraction again.' } },
      { status: 429, headers: { 'Retry-After': '60' } }
    );
  }
  try {
    const body = await readJsonBody(request);
    const input = extractionInputSchema.safeParse(body);
    if (!input.success) {
      throw new ValidationError('Input payload failed validation.', input.error.flatten());
    }
    const extracted = await extractRequestFromNotes(input.data.text);
    return NextResponse.json({ extracted }, { status: 200 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
