import { Server } from 'lucide-react';
import { EmptyState } from '@infra-builder/ui';
import { PageHeader } from '../components/PageHeader';

export function InstanceDetailPage() {
  return (
    <div className="flex h-full flex-col overflow-y-auto panel-scroll">
      <PageHeader title="Instance" description="Health, containers, logs and system information." />
      <div className="mx-auto w-full max-w-5xl px-6 py-6">
        <EmptyState
          icon={<Server className="h-8 w-8" />}
          title="Instance detail is being assembled"
          description="Realtime health, log streaming and administrative actions arrive in phase 3."
        />
      </div>
    </div>
  );
}
