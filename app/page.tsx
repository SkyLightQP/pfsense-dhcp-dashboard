import { DhcpDashboard } from '@/src/components/dashboard/dhcp-dashboard';
import { getDhcpDashboardData } from '@/src/lib/server/dhcp-service';
import type { DhcpDashboardData } from '@/src/types/dhcp';

export const dynamic = 'force-dynamic';

function emptyDashboardData(): DhcpDashboardData {
  return {
    clients: [],
    summary: {
      total: 0,
      active: 0,
      online: 0,
      staticMappings: 0,
    },
    generatedAt: new Date().toISOString(),
  };
}

export default async function HomePage() {
  try {
    const data = await getDhcpDashboardData();
    return <DhcpDashboard initialData={data} initialError={null} />;
  } catch (error) {
    console.error('SSR DHCP dashboard load failed', {
      message: error instanceof Error ? error.message : String(error),
      error: error instanceof Error ? { name: error.name, stack: error.stack } : String(error),
    });

    return (
      <DhcpDashboard
        initialData={emptyDashboardData()}
        initialError={error instanceof Error ? error.message : 'Unknown server error'}
      />
    );
  }
}
