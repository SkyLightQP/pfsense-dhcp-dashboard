import { memo } from 'react';
import { Handle, Position } from '@xyflow/react';
import { Router } from 'lucide-react';
import type { RouterNodeData } from '@/src/types/dhcp';

type Props = {
  data: RouterNodeData;
};

/**
 * Root node representing the pfSense router.
 * Only has a source handle (bottom) — it connects down to client nodes.
 */
function RouterNodeComponent({ data }: Props) {
  return (
    <div
      className="flex min-w-[160px] flex-col items-center gap-1.5 rounded-lg border-2 border-primary bg-primary/10 px-4 py-3 shadow-md"
      role="img"
      aria-label={`pfSense Router: ${data.label}`}
    >
      <Router className="h-6 w-6 text-primary" aria-hidden="true" />
      <span className="text-xs font-semibold text-primary">{data.label}</span>
      <Handle type="source" position={Position.Bottom} className="!bg-primary" />
    </div>
  );
}

export const RouterNode = memo(RouterNodeComponent);
RouterNode.displayName = 'RouterNode';
