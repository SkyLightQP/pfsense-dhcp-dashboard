import type { DashboardClientType } from '@/src/types/dhcp';

export type ConnectivityState = 'online' | 'offline' | 'unknown';

function normalize(value: string | null): string {
  return value?.trim().toLowerCase() ?? '';
}

function hasWord(value: string, word: string): boolean {
  return new RegExp(`\\b${word}\\b`).test(value);
}

export function deriveConnectivityState(
  activeStatus: string | null,
  onlineStatus: string | null,
  clientType?: DashboardClientType,
): ConnectivityState {
  const online = normalize(onlineStatus);
  const active = normalize(activeStatus);

  if (hasWord(online, 'online') || hasWord(online, 'up')) {
    return 'online';
  }

  if (hasWord(online, 'offline') || hasWord(online, 'down')) {
    return 'offline';
  }

  if (hasWord(active, 'active') || hasWord(active, 'up')) {
    return 'online';
  }

  if (hasWord(active, 'inactive') || hasWord(active, 'expired') || hasWord(active, 'down')) {
    return 'offline';
  }

  if (clientType === 'static') {
    return 'offline';
  }

  return 'unknown';
}
