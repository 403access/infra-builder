import { Server } from 'lucide-react';
import { EmptyState } from '@infra-builder/ui';
import { PageHeader } from '../components/PageHeader';

export function InstancesPage() {
  return (
    <div className="flex h-full flex-col overflow-y-auto panel-scroll">
      <PageHeader
        title="Instances"
        description="Operate running systems: health, logs and administrative actions."
      />
      <div className="mx-auto w-full max-w-5xl px-6 py-6">
        <EmptyState
          icon={<Server className="h-8 w-8" />}
          title="Operations console is being assembled"
          description="Instance health, realtime logs and guarded actions are delivered in phase 3."
        />
      </div>
    </div>
  );
}
