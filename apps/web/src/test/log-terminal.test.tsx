import { beforeEach, describe, expect, test } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LogTerminal } from '../components/operations/LogTerminal';
import { useOpsStore } from '../stores/ops';

describe('LogTerminal', () => {
  beforeEach(() => {
    useOpsStore.setState({ logs: {}, paused: {}, health: {}, healthHistory: {}, connection: {} });
  });

  test('renders streamed lines and filters by service', async () => {
    useOpsStore.getState().appendLog('i1', {
      id: 'l1',
      timestamp: new Date().toISOString(),
      service: 'api',
      level: 'info',
      message: 'request completed',
    });
    useOpsStore.getState().appendLog('i1', {
      id: 'l2',
      timestamp: new Date().toISOString(),
      service: 'postgres',
      level: 'warn',
      message: 'slow query',
    });
    render(<LogTerminal instanceId="i1" services={['api', 'postgres']} />);

    expect(screen.getByText(/request completed/)).toBeInTheDocument();
    expect(screen.getByText(/slow query/)).toBeInTheDocument();

    await userEvent.selectOptions(screen.getByLabelText('Filter by service'), 'postgres');
    expect(screen.queryByText(/request completed/)).not.toBeInTheDocument();
    expect(screen.getByText(/slow query/)).toBeInTheDocument();
  });

  test('pause toggles the streaming badge', async () => {
    render(<LogTerminal instanceId="i1" services={['api']} />);
    expect(screen.getByText('streaming')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Pause logs' }));
    expect(screen.getByText('paused')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Resume logs' }));
    expect(screen.getByText('streaming')).toBeInTheDocument();
  });
});
