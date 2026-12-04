import { describe, expect, test } from 'vitest';
import { formatBytes, formatDuration, formatRelative, readinessLabel } from '../lib/format';

describe('format helpers', () => {
  test('formats bytes', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(1024)).toBe('1.0 KB');
    expect(formatBytes(1_288_490_188)).toBe('1.2 GB');
  });

  test('formats durations', () => {
    expect(formatDuration(250)).toBe('250 ms');
    expect(formatDuration(2400)).toBe('2.4 s');
    expect(formatDuration(125_000)).toBe('2m 5s');
  });

  test('labels readiness', () => {
    expect(readinessLabel(100)).toBe('Production ready');
    expect(readinessLabel(75)).toBe('Needs attention');
    expect(readinessLabel(50)).toBe('At risk');
    expect(readinessLabel(10)).toBe('Not ready');
  });

  test('formats relative dates', () => {
    const now = new Date().toISOString();
    expect(formatRelative(now)).toContain('now');
    expect(formatRelative(new Date(Date.now() - 3_600_000).toISOString())).toBe('1h ago');
  });
});
