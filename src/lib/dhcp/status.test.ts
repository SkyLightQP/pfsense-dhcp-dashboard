import { describe, expect, it } from 'vitest';
import { deriveConnectivityState } from '@/src/lib/dhcp/status';

describe('deriveConnectivityState', () => {
  it('prefers online_status when online', () => {
    expect(deriveConnectivityState('inactive', 'online', 'dynamic')).toBe('online');
  });

  it('prefers online_status when offline', () => {
    expect(deriveConnectivityState('active', 'offline', 'dynamic')).toBe('offline');
  });

  it('falls back to active_status when online_status is missing', () => {
    expect(deriveConnectivityState('active', null, 'dynamic')).toBe('online');
    expect(deriveConnectivityState('expired', null, 'dynamic')).toBe('offline');
  });

  it('parses tokenized status values safely', () => {
    expect(deriveConnectivityState('active(now)', null, 'dynamic')).toBe('online');
    expect(deriveConnectivityState(null, 'offline/v4', 'dynamic')).toBe('offline');
  });

  it('prioritizes offline signal when mixed online and offline tokens exist', () => {
    expect(deriveConnectivityState(null, 'up/down', 'dynamic')).toBe('offline');
    expect(deriveConnectivityState('active expired', null, 'dynamic')).toBe('offline');
  });

  it('defaults static clients without status to offline', () => {
    expect(deriveConnectivityState(null, null, 'static')).toBe('offline');
  });

  it('returns unknown for dynamic clients without status', () => {
    expect(deriveConnectivityState(null, null, 'dynamic')).toBe('unknown');
  });
});
