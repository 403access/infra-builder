import { ShieldCheck } from 'lucide-react';
import { EmptyState } from '@infra-builder/ui';
import { PageHeader } from '../components/PageHeader';

export function AuditsPage() {
  return (
    <div className="flex h-full flex-col overflow-y-auto panel-scroll">
      <PageHeader
        title="Audits"
        description="Score your topology and running systems against security, reliability and backup rules."
      />
      <div className="mx-auto w-full max-w-5xl px-6 py-6">
        <EmptyState
          icon={<ShieldCheck className="h-8 w-8" />}
          title="Audit engine is being assembled"
          description="Findings, scores and system evidence arrive in phase 4."
        />
      </div>
    </div>
  );
}
