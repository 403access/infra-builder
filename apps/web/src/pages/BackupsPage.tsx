import { Archive } from 'lucide-react';
import { EmptyState } from '@infra-builder/ui';
import { PageHeader } from '../components/PageHeader';

export function BackupsPage() {
  return (
    <div className="flex h-full flex-col overflow-y-auto panel-scroll">
      <PageHeader
        title="Backups"
        description="rsync and restic policies, run history and restore readiness."
      />
      <div className="mx-auto w-full max-w-5xl px-6 py-6">
        <EmptyState
          icon={<Archive className="h-8 w-8" />}
          title="Backup console is being assembled"
          description="Provider configuration, run history and restore guidance arrive in phase 4."
        />
      </div>
    </div>
  );
}
