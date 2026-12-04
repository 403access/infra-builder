import { X } from 'lucide-react';
import { cn } from '@infra-builder/ui';
import { useToastStore } from '../stores/toast';

export function Toaster() {
  const toasts = useToastStore((state) => state.toasts);
  const dismiss = useToastStore((state) => state.dismiss);

  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed bottom-5 right-5 z-[100] flex w-[360px] flex-col gap-2">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="status"
          className={cn(
            'pointer-events-auto flex items-start gap-3 rounded-lg border bg-card p-3 shadow-2xl animate-slide-up',
            toast.variant === 'success' && 'border-success/40',
            toast.variant === 'error' && 'border-danger/50',
            toast.variant === 'default' && 'border-border',
          )}
        >
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">{toast.title}</p>
            {toast.description ? <p className="mt-0.5 text-xs text-muted-foreground">{toast.description}</p> : null}
          </div>
          <button
            onClick={() => dismiss(toast.id)}
            className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
            aria-label="Dismiss notification"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
