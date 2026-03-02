import 'server-only';

import { makeDashboardData } from '@/src/lib/dhcp/merge';
import { fetchDhcpLeases, fetchStaticMappings } from '@/src/lib/server/pfsense-client';
import type { DhcpDashboardData } from '@/src/types/dhcp';

export async function getDhcpDashboardData(): Promise<DhcpDashboardData> {
  const [leases, staticMappings] = await Promise.all([fetchDhcpLeases(), fetchStaticMappings()]);
  return makeDashboardData(leases, staticMappings);
}
