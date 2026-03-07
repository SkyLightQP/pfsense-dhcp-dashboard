import type { Edge, Node } from '@xyflow/react';
import type { ClientNodeData, DashboardClient, RouterNodeData } from '@/src/types/dhcp';

export const ROUTER_NODE_ID = 'router';

/**
 * Converts a flat list of DashboardClient records into React Flow nodes and
 * edges, ready to be laid out with Dagre. The router is always the root node
 * (id = ROUTER_NODE_ID); every client is a leaf connected to it.
 */
export function buildTopologyElements(
  clients: DashboardClient[],
  routerLabel = 'pfSense Router',
): { nodes: Node<RouterNodeData | ClientNodeData>[]; edges: Edge[] } {
  const routerNode: Node<RouterNodeData> = {
    id: ROUTER_NODE_ID,
    type: 'router',
    position: { x: 0, y: 0 }, // overwritten by Dagre
    data: { label: routerLabel },
  };

  const clientNodes: Node<ClientNodeData>[] = clients.map((client) => {
    const id = `client-${client.mac ?? client.ip ?? Math.random().toString(36).slice(2)}`;

    return {
      id,
      type: client.type === 'static' ? 'staticClient' : 'dhcpClient',
      position: { x: 0, y: 0 }, // overwritten by Dagre
      data: {
        clientType: client.type,
        ip: client.ip,
        mac: client.mac,
        hostname: client.hostname,
        onlineStatus: client.onlineStatus,
        activeStatus: client.activeStatus,
        description: client.description,
        iface: client.iface,
      },
    };
  });

  const edges: Edge[] = clientNodes.map((node) => {
    const isStatic = node.type === 'staticClient';
    return {
      id: `edge-${node.id}`,
      source: ROUTER_NODE_ID,
      target: node.id,
      type: 'smoothstep',
      animated: false,
      style: isStatic
        ? { strokeWidth: 2, stroke: 'var(--warning)' }
        : { strokeWidth: 1.5, stroke: 'var(--muted-foreground)' },
    };
  });

  return { nodes: [routerNode, ...clientNodes], edges };
}
