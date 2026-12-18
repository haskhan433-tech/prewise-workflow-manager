import { NextResponse } from 'next/server';
import { requestRepository } from '@/lib/repository';

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: 'prewise-workflow-manager',
    storage: requestRepository.isSupabaseConfigured ? 'supabase-postgres' : 'memory-demo',
    structuredExtraction: Boolean(process.env.GEMINI_API_KEY),
    timestamp: new Date().toISOString(),
  });
}
