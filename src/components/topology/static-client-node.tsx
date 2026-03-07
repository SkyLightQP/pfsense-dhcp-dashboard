import { memo } from 'react';
import { Handle, Position } from '@xyflow/react';
import { Lock, Wifi, WifiOff } from 'lucide-react';
import type { ClientNodeData } from '@/src/types/dhcp';

type Props = {
  data: ClientNodeData;
};

function isOnline(status: string | null): boolean {
  return status?.toLowerCase() === 'active';
}

/**
 * Leaf node for a static DHCP mapping.
 * Visually distinguished from dynamic clients by:
 * - Amber/warning colour scheme (not colour alone — also Lock icon + dashed border)
 * - Lock icon badge (shape/icon differentiation for WCAG SC 1.4.1)
 */
function StaticClientNodeComponent({ data }: Props) {
  const online = isOnline(data.activeStatus);
  const label = data.hostname ?? data.ip ?? data.mac ?? 'Unknown';
  const ariaLabel = [
    `Static client: ${label}`,
    data.ip ? `IP ${data.ip}` : null,
    online ? 'online' : 'offline',
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <div
      className="relative min-w-[150px] rounded-lg border-2 border-dashed border-warning bg-warning/10 px-3 py-2 shadow-sm"
      role="img"
      aria-label={ariaLabel}
    >
      {/* Static badge */}
      <span className="absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full bg-warning shadow-sm">
        <Lock className="h-3 w-3 text-white" aria-hidden="true" />
      </span>

      <Handle type="target" position={Position.Top} className="!bg-warning" />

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

export const StaticClientNode = memo(StaticClientNodeComponent);
StaticClientNode.displayName = 'StaticClientNode';
