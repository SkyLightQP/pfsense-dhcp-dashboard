import { memo } from 'react';
import { Handle, Position } from '@xyflow/react';
import { Wifi, WifiOff } from 'lucide-react';
import type { ClientNodeData } from '@/src/types/dhcp';

type Props = {
  data: ClientNodeData;
};

function isOnline(status: string | null): boolean {
  return status?.toLowerCase() === 'active';
}

/**
 * Leaf node for a dynamic DHCP lease.
 * Solid border, no icon badge — visually lighter than the static node.
 */
function DhcpClientNodeComponent({ data }: Props) {
  const online = isOnline(data.activeStatus);
  const label = data.hostname ?? data.ip ?? data.mac ?? 'Unknown';
  const ariaLabel = [
    `DHCP client: ${label}`,
    data.ip ? `IP ${data.ip}` : null,
    online ? 'online' : 'offline',
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <div
      className="min-w-[150px] rounded-lg border border-border bg-card px-3 py-2 shadow-sm"
      role="img"
      aria-label={ariaLabel}
    >
      <Handle type="target" position={Position.Top} className="!bg-border" />

      <div className="flex items-center gap-1.5">
        {online ? (
          <Wifi className="h-3.5 w-3.5 shrink-0 text-success" aria-hidden="true" />
        ) : (
          <WifiOff className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        )}
        <span className="truncate text-xs font-medium">{label}</span>
      </div>

      {data.ip && data.ip !== label && (
        <p className="mt-0.5 truncate font-mono text-[10px] text-muted-foreground">{data.ip}</p>
      )}

      {data.iface && (
        <p className="mt-0.5 truncate text-[10px] text-muted-foreground">if: {data.iface}</p>
      )}
    </div>
  );
}

export const DhcpClientNode = memo(DhcpClientNodeComponent);
DhcpClientNode.displayName = 'DhcpClientNode';
