import { beforeEach, describe, expect, test } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentDefinition } from '@infra-builder/core';
import { Inspector } from '../components/builder/Inspector';
import { useBuilderStore } from '../stores/builder';

const definition: ComponentDefinition = {
  type: 'test.service',
  title: 'Test Service',
  category: 'app',
  description: 'A test service',
  icon: 'Box',
  properties: [
    { key: 'image', label: 'Image', type: 'text', default: 'nginx:1.27', required: true, group: 'Runtime' },
    { key: 'port', label: 'Port', type: 'port', default: 80, group: 'Networking' },
    { key: 'healthcheck', label: 'Health check', type: 'text', default: '', group: 'Reliability' },
  ],
};

describe('Inspector', () => {
  beforeEach(() => {
    useBuilderStore.getState().reset();
  });

  test('renders an empty state without selection', () => {
    render(<Inspector definitions={new Map([[definition.type, definition]])} diagnostics={[]} />);
    expect(screen.getByText('Nothing selected')).toBeInTheDocument();
  });

  test('edits node label and properties through the store', async () => {
    useBuilderStore.getState().load('p1', { nodes: [], edges: [] });
    const id = useBuilderStore.getState().addNode(definition, { x: 0, y: 0 });
    render(<Inspector definitions={new Map([[definition.type, definition]])} diagnostics={[]} />);

    const label = screen.getByLabelText('Name');
    await userEvent.clear(label);
    await userEvent.type(label, 'checkout-api');
    expect(useBuilderStore.getState().nodes[0]?.data.label).toBe('checkout-api');

    const image = screen.getByLabelText('Image');
    await userEvent.clear(image);
    await userEvent.type(image, 'ghcr.io/acme/checkout:1.0.0');
    expect(useBuilderStore.getState().nodes[0]?.data.properties.image).toBe('ghcr.io/acme/checkout:1.0.0');

    await userEvent.click(screen.getByRole('button', { name: /remove component/i }));
    expect(useBuilderStore.getState().nodes.find((node) => node.id === id)).toBeUndefined();
  });

  test('shows node diagnostics', () => {
    useBuilderStore.getState().load('p1', { nodes: [], edges: [] });
    useBuilderStore.getState().addNode(definition, { x: 0, y: 0 });
    render(
      <Inspector
        definitions={new Map([[definition.type, definition]])}
        diagnostics={[
          {
            severity: 'warning',
            code: 'test.finding',
            message: 'Health check is missing.',
            nodeId: useBuilderStore.getState().nodes[0]!.id,
            remediation: 'Add one.',
          },
        ]}
      />,
    );
    expect(screen.getByText('Health check is missing.')).toBeInTheDocument();
    expect(screen.getByText('Add one.')).toBeInTheDocument();
  });
});
