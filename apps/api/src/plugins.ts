import type { InfraPlugin } from '@infra-builder/core';
import dockerComposePlugin from '@infra-builder/plugin-docker-compose';

/**
 * Built-in plugin catalogue. Each plugin lives in its own workspace package so
 * it can be developed, tested and enabled independently.
 */
export function loadPlugins(): InfraPlugin[] {
  return [dockerComposePlugin];
}
