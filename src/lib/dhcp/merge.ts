import type {
  DashboardClient,
  DashboardSummary,
  DhcpDashboardData,
  PfSenseLease,
  PfSenseStaticMapping,
} from '@/src/types/dhcp';
import { deriveConnectivityState } from '@/src/lib/dhcp/status';

function normalizeMac(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }

  return value.trim().toLowerCase();
}

function compareNullableString(a: string | null, b: string | null): number {
  if (a === b) {
    return 0;
  }

  if (!a) {
    return 1;
  }

  if (!b) {
    return -1;
  }

  return a.localeCompare(b);
}

const typePriority: Record<DashboardClient['type'], number> = {
  static: 0,
  dynamic: 1,
};

export function mergeDhcpClients(leases: PfSenseLease[], staticMappings: PfSenseStaticMapping[]): DashboardClient[] {
  const staticByMac = new Map<string, PfSenseStaticMapping>();

  for (const mapping of staticMappings) {
    const key = normalizeMac(mapping.mac);
    if (key) {
      staticByMac.set(key, mapping);
    }
  }

  const clients: DashboardClient[] = leases.map((lease) => {
    const leaseMac = normalizeMac(lease.mac);
    const mapping = leaseMac ? (staticByMac.get(leaseMac) ?? null) : null;

    if (leaseMac && mapping) {
      staticByMac.delete(leaseMac);
    }

    const type = mapping ? 'static' : 'dynamic';
    return {
      type,
      ip: lease.ip ?? mapping?.ipaddr ?? null,
      mac: lease.mac,
      hostname: lease.hostname ?? mapping?.hostname ?? null,
      iface: lease.if,
      leaseStart: lease.starts,
      leaseEnd: lease.ends,
      activeStatus: lease.active_status,
      onlineStatus: lease.online_status,
      description: lease.description ?? mapping?.description ?? null,
    };
  });

  for (const mapping of staticByMac.values()) {
    clients.push({
      type: 'static',
      ip: mapping.ipaddr,
      mac: mapping.mac,
      hostname: mapping.hostname,
      iface: null,
      leaseStart: null,
      leaseEnd: null,
      activeStatus: null,
      onlineStatus: 'offline',
      description: mapping.description || null,
    });
  }

  return clients.sort((a, b) => {
    const typeOrder = typePriority[a.type] - typePriority[b.type];
    if (typeOrder !== 0) {
      return typeOrder;
    }

    const ipOrder = compareNullableString(a.ip, b.ip);
    if (ipOrder !== 0) {
      return ipOrder;
    }

    return compareNullableString(a.mac, b.mac);
  });
}

export function summarize(clients: DashboardClient[]): DashboardSummary {
  return {
    total: clients.length,
    active: clients.filter((item) => deriveConnectivityState(item.activeStatus, item.onlineStatus, item.type) === 'online').length,
    staticMappings: clients.filter((item) => item.type === 'static').length,
  };
}

export function makeDashboardData(leases: PfSenseLease[], staticMappings: PfSenseStaticMapping[]): DhcpDashboardData {
  const clients = mergeDhcpClients(leases, staticMappings);

  return {
    clients,
    summary: summarize(clients),
    generatedAt: new Date().toISOString(),
  };
}
