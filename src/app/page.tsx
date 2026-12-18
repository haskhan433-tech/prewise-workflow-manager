import WorkflowConsole from '@/components/WorkflowConsole';
import { listRequests } from '@/lib/requestService';
import { DEMO_USERS } from '@/lib/users';

export const dynamic = 'force-dynamic';

export default function HomePage() {
  const { requests, counts } = listRequests({});

  return (
    <main>
      <WorkflowConsole
        initialUsers={DEMO_USERS}
        initialRequests={requests}
        initialCounts={counts}
      />
    </main>
  );
}
