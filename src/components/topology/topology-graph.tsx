'use client';

import { memo } from 'react';
import type { DashboardClient } from '@/src/types/dhcp';
import { DhcpTopology } from '@/src/components/dashboard/dhcp-topology';

type TopologyGraphProps = {
  clients: DashboardClient[];
};

function TopologyGraphComponent({ clients }: TopologyGraphProps) {
  return <DhcpTopology clients={clients} />;
}

export const TopologyGraph = memo(TopologyGraphComponent);
TopologyGraph.displayName = 'TopologyGraph';
