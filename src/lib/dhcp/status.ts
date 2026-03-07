import type { DashboardClientType } from '@/src/types/dhcp';

export type ConnectivityState = 'online' | 'offline' | 'unknown';

const ONLINE_KEYWORDS = ['online', 'up'] as const;
const OFFLINE_KEYWORDS = ['offline', 'down'] as const;
const ACTIVE_KEYWORDS = ['active', 'up'] as const;
const INACTIVE_KEYWORDS = ['inactive', 'expired', 'down'] as const;

function normalize(value: string | null): string {
  return value?.trim().toLowerCase() ?? '';
}

function toTokenSet(value: string | null): Set<string> {
  const normalized = normalize(value);
  if (!normalized) {
    return new Set();
  }

  return new Set(normalized.split(/[^a-z0-9]+/).filter(Boolean));
}

function hasAnyKeyword(tokens: Set<string>, keywords: readonly string[]): boolean {
  return keywords.some((keyword) => tokens.has(keyword));
}

export function deriveConnectivityState(
  activeStatus: string | null,
  onlineStatus: string | null,
  clientType?: DashboardClientType,
): ConnectivityState {
  const onlineTokens = toTokenSet(onlineStatus);
  const activeTokens = toTokenSet(activeStatus);

  if (hasAnyKeyword(onlineTokens, OFFLINE_KEYWORDS)) {
    return 'offline';
  }

  if (hasAnyKeyword(onlineTokens, ONLINE_KEYWORDS)) {
    return 'online';
  }

  if (hasAnyKeyword(activeTokens, INACTIVE_KEYWORDS)) {
    return 'offline';
  }

  if (hasAnyKeyword(activeTokens, ACTIVE_KEYWORDS)) {
    return 'online';
  }

  if (clientType === 'static' && onlineTokens.size === 0 && activeTokens.size === 0) {
    return 'offline';
  }

  return 'unknown';
}
