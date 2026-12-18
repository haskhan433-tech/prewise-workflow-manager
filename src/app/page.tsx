import WorkflowConsole from '@/components/WorkflowConsole';
import { listRequests } from '@/lib/requestService';
import { DEMO_USERS } from '@/lib/users';
import { requestRepository } from '@/lib/repository';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const { requests, counts } = await listRequests({});

  return (
    <main>
      <WorkflowConsole
        initialUsers={DEMO_USERS}
        initialRequests={requests}
        initialCounts={counts}
        structuredExtractionEnabled={Boolean(process.env.GEMINI_API_KEY)}
        storageMode={requestRepository.isSupabaseConfigured ? 'Supabase / PostgreSQL' : 'In-memory demo'}
      />
    </main>
  );
}
