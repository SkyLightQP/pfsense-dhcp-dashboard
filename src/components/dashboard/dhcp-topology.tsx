'use client';

import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  applyNodeChanges,
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  type NodeChange,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import { Wifi, WifiOff } from 'lucide-react';
import '@xyflow/react/dist/style.css';
import type { DashboardClient } from '@/src/types/dhcp';
import { deriveConnectivityState } from '@/src/lib/dhcp/status';
import { cn } from '@/src/lib/utils';

type TopologyKind = 'root' | 'static' | 'dynamic';
type HandleSide = 'top' | 'right' | 'bottom' | 'left';

type TopologyNodeData = {
  kind: TopologyKind;
  title: string;
  subtitle: string | null;
  onlineStatus: string | null;
  activeStatus: string | null;
};

type TopologyNode = Node<TopologyNodeData, 'topologyCard'>;

type PositionedNode = {
  x: number;
  y: number;
  radius: number;
};

type Rect = {
  left: number;
  right: number;
  top: number;
  bottom: number;
};

type Point = {
  x: number;
  y: number;
};

type PinnedPositionMap = Record<string, Point>;

const ROOT_NODE_ID = 'pfsense-root';
const HANDLE_SIDES: HandleSide[] = ['top', 'right', 'bottom', 'left'];
const HANDLE_POSITION_BY_SIDE: Record<HandleSide, Position> = {
  top: Position.Top,
  right: Position.Right,
  bottom: Position.Bottom,
  left: Position.Left,
};

const FIRST_RING_RADIUS = 320;
const RING_GAP = 220;
const MIN_NODE_SPACING = 220;
const CARD_WIDTH = 170;
const CARD_HEIGHT = 64;
const CARD_MARGIN = 10;
const ANGLE_NUDGE_STEP = (3 * Math.PI) / 180;
const MAX_ANGLE_NUDGE_STEPS = 42;
const RADIAL_PUSH_STEP = 24;
const MAX_RADIAL_PUSH = 240;
const MIN_LAYOUT_ANIMATION_DELTA = 0.5;
const LAYOUT_SPRING_STRENGTH = 16;
const LAYOUT_SNAP_DISTANCE = 0.8;
const MAX_LAYOUT_FRAME_DELTA_MS = 34;
const DRAG_LAYOUT_UPDATE_MIN_FRAME_MS = 24;
const DRAG_LAYOUT_MIN_DELTA = 0.5;

function isSameTopologyNodeData(a: TopologyNodeData, b: TopologyNodeData): boolean {
  return (
    a.kind === b.kind &&
    a.title === b.title &&
    a.subtitle === b.subtitle &&
    a.onlineStatus === b.onlineStatus &&
    a.activeStatus === b.activeStatus
  );
}

function areTopologyEdgesEquivalent(a: Edge[], b: Edge[]): boolean {
  if (a.length !== b.length) return false;

  for (let index = 0; index < a.length; index += 1) {
    const left = a[index];
    const right = b[index];

    if (left.id !== right.id || left.source !== right.source || left.target !== right.target || left.type !== right.type) {
      return false;
    }
  }

  return true;
}

function connectivityState(
  activeStatus: string | null,
  onlineStatus: string | null,
  kind: TopologyKind,
): 'online' | 'offline' | 'unknown' {
  return deriveConnectivityState(activeStatus, onlineStatus, kind === 'root' ? undefined : kind);
}

function TopologyCardNodeComponent({ data }: NodeProps<TopologyNode>) {
  const state = connectivityState(data.activeStatus, data.onlineStatus, data.kind);
  const hiddenHandleClass = '!h-2 !w-2 !border-0 !bg-transparent !opacity-0';
  const titleClass = cn(
    'truncate text-xs font-semibold',
    data.kind === 'static' && 'text-orange-500',
    data.kind === 'dynamic' && 'text-black',
    data.kind === 'root' && 'text-primary',
  );

  return (
    <div
      className={cn(
        'min-w-[170px] rounded-lg border px-3 py-2 shadow-sm',
        'border-border bg-card',
        data.kind === 'root' && 'shadow-sm',
        data.kind !== 'root' && 'shadow-none',
      )}
    >
      {data.kind === 'root'
        ? HANDLE_SIDES.map((side) => (
            <Handle
              key={`out-${side}`}
              id={`out-${side}`}
              type="source"
              position={HANDLE_POSITION_BY_SIDE[side]}
              className={hiddenHandleClass}
            />
          ))
        : null}

      {data.kind !== 'root'
        ? HANDLE_SIDES.map((side) => (
            <Handle
              key={`in-${side}`}
              id={`in-${side}`}
              type="target"
              position={HANDLE_POSITION_BY_SIDE[side]}
              className={hiddenHandleClass}
            />
          ))
        : null}

      <p className={titleClass}>{data.title}</p>

      <div className="mt-1 flex items-center gap-1 text-[10px] text-muted-foreground">
        {state === 'online' ? <Wifi className="h-3.5 w-3.5" aria-hidden="true" /> : null}
        {state === 'offline' ? <WifiOff className="h-3.5 w-3.5" aria-hidden="true" /> : null}
        {state === 'unknown' ? <span className="inline-block h-1.5 w-1.5 rounded-full bg-muted-foreground" aria-hidden="true" /> : null}
        <span>{data.subtitle ?? 'n/a'}</span>
      </div>
    </div>
  );
}

const TopologyCardNode = memo(
  TopologyCardNodeComponent,
  (previous, next) => (
    previous.selected === next.selected &&
    previous.dragging === next.dragging &&
    isSameTopologyNodeData(previous.data, next.data)
  ),
);
TopologyCardNode.displayName = 'TopologyCardNode';

const nodeTypes = {
  topologyCard: TopologyCardNode,
};

function ringCapacity(radius: number): number {
  const spacing = Math.max(MIN_NODE_SPACING, CARD_WIDTH + CARD_MARGIN * 2);
  return Math.max(6, Math.floor((2 * Math.PI * radius) / spacing));
}

function splitByRings(clients: DashboardClient[]): DashboardClient[][] {
  const rings: DashboardClient[][] = [];
  let cursor = 0;
  let ringIndex = 0;

  while (cursor < clients.length) {
    const radius = FIRST_RING_RADIUS + ringIndex * RING_GAP;
    const capacity = ringCapacity(radius);
    rings.push(clients.slice(cursor, cursor + capacity));
    cursor += capacity;
    ringIndex += 1;
  }

  return rings;
}

function clientTitle(client: DashboardClient): string {
  return client.hostname ?? 'N/A';
}

function clientSubtitle(client: DashboardClient): string {
  return client.ip ?? '-';
}

function clientId(client: DashboardClient): string {
  const safeType = client.type.replace(/[^a-zA-Z0-9]/g, '-') || 'unknown-type';
  const safeMac = client.mac?.replace(/[^a-zA-Z0-9]/g, '-') ?? 'no-mac';
  const safeIp = client.ip?.replace(/[^a-zA-Z0-9]/g, '-') ?? 'no-ip';
  const safeHost = client.hostname?.replace(/[^a-zA-Z0-9]/g, '-') ?? 'no-host';
  const safeIface = client.iface?.replace(/[^a-zA-Z0-9]/g, '-') ?? 'no-iface';
  return `client-${safeType}-${safeMac}-${safeIp}-${safeHost}-${safeIface}`;
}

function sideFromAngle(angle: number): HandleSide {
  const x = Math.cos(angle);
  const y = Math.sin(angle);
  if (Math.abs(x) > Math.abs(y)) return x >= 0 ? 'right' : 'left';
  return y >= 0 ? 'bottom' : 'top';
}

function oppositeSide(side: HandleSide): HandleSide {
  if (side === 'top') return 'bottom';
  if (side === 'right') return 'left';
  if (side === 'bottom') return 'top';
  return 'right';
}

function normalizeAngle(angle: number): number {
  let value = angle;
  while (value <= -Math.PI) value += Math.PI * 2;
  while (value > Math.PI) value -= Math.PI * 2;
  return value;
}

function angleDistance(a: number, b: number): number {
  return Math.abs(normalizeAngle(a - b));
}

function minAngularSpacing(radius: number): number {
  return (CARD_WIDTH + CARD_MARGIN * 2) / Math.max(radius, 1);
}

function nodeRect(node: PositionedNode): Rect {
  const halfWidth = CARD_WIDTH / 2 + CARD_MARGIN;
  const halfHeight = CARD_HEIGHT / 2 + CARD_MARGIN;

  return {
    left: node.x - halfWidth,
    right: node.x + halfWidth,
    top: node.y - halfHeight,
    bottom: node.y + halfHeight,
  };
}

function pointInRect(x: number, y: number, rect: Rect): boolean {
  return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
}

function orientation(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number {
  return (by - ay) * (cx - bx) - (bx - ax) * (cy - by);
}

function onSegment(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): boolean {
  return Math.min(ax, cx) <= bx && bx <= Math.max(ax, cx) && Math.min(ay, cy) <= by && by <= Math.max(ay, cy);
}

function segmentsIntersect(
  a1x: number,
  a1y: number,
  a2x: number,
  a2y: number,
  b1x: number,
  b1y: number,
  b2x: number,
  b2y: number,
): boolean {
  const o1 = orientation(a1x, a1y, a2x, a2y, b1x, b1y);
  const o2 = orientation(a1x, a1y, a2x, a2y, b2x, b2y);
  const o3 = orientation(b1x, b1y, b2x, b2y, a1x, a1y);
  const o4 = orientation(b1x, b1y, b2x, b2y, a2x, a2y);

  if ((o1 > 0 && o2 < 0) || (o1 < 0 && o2 > 0)) {
    if ((o3 > 0 && o4 < 0) || (o3 < 0 && o4 > 0)) return true;
  }

  if (o1 === 0 && onSegment(a1x, a1y, b1x, b1y, a2x, a2y)) return true;
  if (o2 === 0 && onSegment(a1x, a1y, b2x, b2y, a2x, a2y)) return true;
  if (o3 === 0 && onSegment(b1x, b1y, a1x, a1y, b2x, b2y)) return true;
  if (o4 === 0 && onSegment(b1x, b1y, a2x, a2y, b2x, b2y)) return true;

  return false;
}

function segmentIntersectsRect(x1: number, y1: number, x2: number, y2: number, rect: Rect): boolean {
  if (pointInRect(x1, y1, rect) || pointInRect(x2, y2, rect)) return true;

  return (
    segmentsIntersect(x1, y1, x2, y2, rect.left, rect.top, rect.right, rect.top) ||
    segmentsIntersect(x1, y1, x2, y2, rect.right, rect.top, rect.right, rect.bottom) ||
    segmentsIntersect(x1, y1, x2, y2, rect.right, rect.bottom, rect.left, rect.bottom) ||
    segmentsIntersect(x1, y1, x2, y2, rect.left, rect.bottom, rect.left, rect.top)
  );
}

function rectsOverlap(a: Rect, b: Rect): boolean {
  return !(a.right < b.left || a.left > b.right || a.bottom < b.top || a.top > b.bottom);
}

function nodeOverlapsAny(targetX: number, targetY: number, blockers: PositionedNode[]): boolean {
  const candidateRect = nodeRect({ x: targetX, y: targetY, radius: Math.hypot(targetX, targetY) });

  for (const blocker of blockers) {
    if (rectsOverlap(candidateRect, nodeRect(blocker))) return true;
  }

  return false;
}

function pathHitsNodes(rootX: number, rootY: number, targetX: number, targetY: number, blockers: PositionedNode[]): boolean {
  for (const blocker of blockers) {
    if (segmentIntersectsRect(rootX, rootY, targetX, targetY, nodeRect(blocker))) return true;
  }
  return false;
}

function resolvePlacement(
  baseAngle: number,
  baseRadius: number,
  blockers: PositionedNode[],
  sameRingAngles: number[],
  rootPosition: Point,
): { angle: number; radius: number } {
  const spacing = minAngularSpacing(baseRadius);

  const fits = (angle: number, radius: number): boolean => {
    if (sameRingAngles.some((existing) => angleDistance(existing, angle) < spacing)) return false;

    const x = rootPosition.x + Math.cos(angle) * radius;
    const y = rootPosition.y + Math.sin(angle) * radius;
    if (nodeOverlapsAny(x, y, blockers)) return false;
    return !pathHitsNodes(rootPosition.x, rootPosition.y, x, y, blockers);
  };

  if (fits(baseAngle, baseRadius)) return { angle: baseAngle, radius: baseRadius };

  for (let step = 1; step <= MAX_ANGLE_NUDGE_STEPS; step += 1) {
    const plus = baseAngle + step * ANGLE_NUDGE_STEP;
    if (fits(plus, baseRadius)) return { angle: plus, radius: baseRadius };

    const minus = baseAngle - step * ANGLE_NUDGE_STEP;
    if (fits(minus, baseRadius)) return { angle: minus, radius: baseRadius };
  }

  for (let push = RADIAL_PUSH_STEP; push <= MAX_RADIAL_PUSH; push += RADIAL_PUSH_STEP) {
    const pushedRadius = baseRadius + push;
    if (fits(baseAngle, pushedRadius)) return { angle: baseAngle, radius: pushedRadius };

    for (let step = 1; step <= Math.floor(MAX_ANGLE_NUDGE_STEPS / 2); step += 1) {
      const plus = baseAngle + step * ANGLE_NUDGE_STEP;
      if (fits(plus, pushedRadius)) return { angle: plus, radius: pushedRadius };

      const minus = baseAngle - step * ANGLE_NUDGE_STEP;
      if (fits(minus, pushedRadius)) return { angle: minus, radius: pushedRadius };
    }
  }

  return { angle: baseAngle, radius: baseRadius };
}

function buildTopology(
  clients: DashboardClient[],
  pinnedPositions: PinnedPositionMap,
  rootPosition: Point,
): { nodes: TopologyNode[]; edges: Edge[] } {
  const nodes: TopologyNode[] = [
    {
      id: ROOT_NODE_ID,
      type: 'topologyCard',
      position: { x: rootPosition.x, y: rootPosition.y },
      data: {
        kind: 'root',
        title: 'pfSense',
        subtitle: 'DHCP Server Root',
        onlineStatus: 'online',
        activeStatus: 'active',
      },
    },
  ];

  const edges: Edge[] = [];
  const rings = splitByRings(clients);
  const placedNodes: PositionedNode[] = [];
  const pinnedNodeMap = new Map<string, PositionedNode>();

  for (const [id, position] of Object.entries(pinnedPositions)) {
    pinnedNodeMap.set(id, {
      x: position.x,
      y: position.y,
      radius: Math.hypot(position.x - rootPosition.x, position.y - rootPosition.y),
    });
  }

  const pinnedBlockers = Array.from(pinnedNodeMap.values());

  rings.forEach((ringClients, ringIndex) => {
    const radius = FIRST_RING_RADIUS + ringIndex * RING_GAP;
    const count = ringClients.length;
    const startAngle = -Math.PI / 2 + (ringIndex % 2 === 0 ? 0 : Math.PI / Math.max(count, 1));
    const sameRingAngles: number[] = [];
    const sameRingPlaced: PositionedNode[] = [];

    ringClients.forEach((client, indexInRing) => {
      const id = clientId(client);
      const kind: TopologyKind = client.type === 'static' ? 'static' : 'dynamic';
      const pinnedPosition = pinnedNodeMap.get(id);

      let x: number;
      let y: number;
      let placedAngle: number;
      let placedRadius: number;

      if (pinnedPosition) {
        x = pinnedPosition.x;
        y = pinnedPosition.y;
        placedAngle = Math.atan2(y - rootPosition.y, x - rootPosition.x);
        placedRadius = pinnedPosition.radius;
      } else {
        const baseAngle = startAngle + (Math.PI * 2 * indexInRing) / count;
        const blockers = [
          ...pinnedBlockers,
          ...placedNodes.filter((node) => node.radius < radius),
          ...sameRingPlaced,
        ];
        const placement = resolvePlacement(baseAngle, radius, blockers, sameRingAngles, rootPosition);
        x = rootPosition.x + Math.cos(placement.angle) * placement.radius;
        y = rootPosition.y + Math.sin(placement.angle) * placement.radius;
        placedAngle = placement.angle;
        placedRadius = placement.radius;
      }

      const sourceSide = sideFromAngle(placedAngle);
      const targetSide = oppositeSide(sourceSide);

      nodes.push({
        id,
        type: 'topologyCard',
        position: { x, y },
        data: {
          kind,
          title: clientTitle(client),
          subtitle: clientSubtitle(client),
          onlineStatus: client.onlineStatus,
          activeStatus: client.activeStatus,
        },
      });

      const positioned: PositionedNode = { x, y, radius: placedRadius };
      sameRingAngles.push(placedAngle);
      sameRingPlaced.push(positioned);
      placedNodes.push(positioned);

      edges.push({
        id: `edge-${ROOT_NODE_ID}-${id}`,
        source: ROOT_NODE_ID,
        sourceHandle: `out-${sourceSide}`,
        target: id,
        targetHandle: `in-${targetSide}`,
        type: 'straight',
        style: { stroke: 'rgb(148 163 184 / 0.65)', strokeWidth: 1.25 },
      });

    });
  });

  return { nodes, edges };
}

type DhcpTopologyProps = {
  clients: DashboardClient[];
};

function DhcpTopologyComponent({ clients }: DhcpTopologyProps) {
  const [rootPosition, setRootPosition] = useState<Point>({ x: 0, y: 0 });
  const [pinnedPositions, setPinnedPositions] = useState<PinnedPositionMap>({});

  useEffect(() => {
    const validNodeIds = new Set(clients.map((client) => clientId(client)));

    setPinnedPositions((previous) => {
      let changed = false;
      const next: PinnedPositionMap = {};

      for (const [nodeId, position] of Object.entries(previous)) {
        if (validNodeIds.has(nodeId)) {
          next[nodeId] = position;
        } else {
          changed = true;
        }
      }

      return changed ? next : previous;
    });
  }, [clients]);

  const topology = useMemo(
    () => buildTopology(clients, pinnedPositions, rootPosition),
    [clients, pinnedPositions, rootPosition],
  );
  const [nodes, setNodes] = useState<TopologyNode[]>(topology.nodes);
  const [edges, setEdges] = useState<Edge[]>(topology.edges);
  const isFirstLayoutSync = useRef(true);
  const isDraggingRef = useRef(false);
  const draggingNodeIdRef = useRef<string | null>(null);
  const draggingPositionRef = useRef<Point | null>(null);
  const rootPositionRef = useRef<Point>(rootPosition);
  const nodesRef = useRef<TopologyNode[]>(topology.nodes);
  const targetNodesRef = useRef<TopologyNode[]>(topology.nodes);
  const layoutAnimationFrameRef = useRef<number | null>(null);
  const lastAnimationTimestampRef = useRef<number | null>(null);
  const dragUpdateFrameRef = useRef<number | null>(null);
  const pendingDragNodeRef = useRef<TopologyNode | null>(null);
  const lastAppliedDragPositionRef = useRef<Point | null>(null);
  const lastDragLayoutUpdateAtRef = useRef<number>(0);

  const stopLayoutAnimation = useCallback(() => {
    if (layoutAnimationFrameRef.current !== null) {
      cancelAnimationFrame(layoutAnimationFrameRef.current);
      layoutAnimationFrameRef.current = null;
    }
    lastAnimationTimestampRef.current = null;
  }, []);

  const startLayoutAnimation = useCallback(() => {
    if (layoutAnimationFrameRef.current !== null) return;

    const animate = (timestamp: number) => {
      const previousTimestamp = lastAnimationTimestampRef.current;
      lastAnimationTimestampRef.current = timestamp;

      const dtMs =
        previousTimestamp === null ? 16 : Math.min(MAX_LAYOUT_FRAME_DELTA_MS, Math.max(1, timestamp - previousTimestamp));
      const alpha = 1 - Math.exp((-dtMs / 1000) * LAYOUT_SPRING_STRENGTH);

      const draggingNodeId = draggingNodeIdRef.current;
      const draggingPosition = draggingPositionRef.current;
      let hasMotion = false;

      setNodes((currentNodes) => {
        const currentById = new Map(currentNodes.map((node) => [node.id, node]));
        const nextNodes: TopologyNode[] = [];
        let hasNodeChanged = false;

        for (const targetNode of targetNodesRef.current) {
          const currentNode = currentById.get(targetNode.id) ?? targetNode;

          const dataChanged = !isSameTopologyNodeData(currentNode.data, targetNode.data);
          const typeChanged = currentNode.type !== targetNode.type;
          let nextX = currentNode.position.x;
          let nextY = currentNode.position.y;

          if (draggingNodeId !== null && draggingPosition && targetNode.id === draggingNodeId) {
            nextX = draggingPosition.x;
            nextY = draggingPosition.y;
            const positionChanged =
              Math.abs(nextX - currentNode.position.x) >= MIN_LAYOUT_ANIMATION_DELTA ||
              Math.abs(nextY - currentNode.position.y) >= MIN_LAYOUT_ANIMATION_DELTA;

            if (!positionChanged && !dataChanged && !typeChanged) {
              nextNodes.push(currentNode);
              continue;
            }

            hasNodeChanged = true;
            nextNodes.push({
              ...currentNode,
              type: typeChanged ? targetNode.type : currentNode.type,
              data: dataChanged ? targetNode.data : currentNode.data,
              position: {
                x: nextX,
                y: nextY,
              },
            });
            continue;
          }

          const dx = targetNode.position.x - currentNode.position.x;
          const dy = targetNode.position.y - currentNode.position.y;
          const distance = Math.hypot(dx, dy);

          if (distance <= LAYOUT_SNAP_DISTANCE) {
            nextX = targetNode.position.x;
            nextY = targetNode.position.y;
            const positionChanged =
              Math.abs(nextX - currentNode.position.x) >= MIN_LAYOUT_ANIMATION_DELTA ||
              Math.abs(nextY - currentNode.position.y) >= MIN_LAYOUT_ANIMATION_DELTA;

            if (!positionChanged && !dataChanged && !typeChanged) {
              nextNodes.push(currentNode);
              continue;
            }

            hasNodeChanged = true;
            nextNodes.push({
              ...currentNode,
              type: typeChanged ? targetNode.type : currentNode.type,
              data: dataChanged ? targetNode.data : currentNode.data,
              position: {
                x: nextX,
                y: nextY,
              },
            });
            continue;
          }

          hasMotion = true;
          nextX = currentNode.position.x + dx * alpha;
          nextY = currentNode.position.y + dy * alpha;
          hasNodeChanged = true;
          nextNodes.push({
            ...currentNode,
            type: typeChanged ? targetNode.type : currentNode.type,
            data: dataChanged ? targetNode.data : currentNode.data,
            position: {
              x: nextX,
              y: nextY,
            },
          });
        }

        if (!hasNodeChanged) return currentNodes;

        return nextNodes;
      });

      if (isDraggingRef.current || hasMotion) {
        layoutAnimationFrameRef.current = requestAnimationFrame(animate);
      } else {
        layoutAnimationFrameRef.current = null;
        lastAnimationTimestampRef.current = null;
      }
    };

    layoutAnimationFrameRef.current = requestAnimationFrame(animate);
  }, []);

  const stopPendingDragUpdate = useCallback(() => {
    if (dragUpdateFrameRef.current !== null) {
      cancelAnimationFrame(dragUpdateFrameRef.current);
      dragUpdateFrameRef.current = null;
    }
    pendingDragNodeRef.current = null;
    lastAppliedDragPositionRef.current = null;
    lastDragLayoutUpdateAtRef.current = 0;
  }, []);

  const applyDraggedLayoutUpdate = useCallback((node: TopologyNode) => {
    if (node.id === ROOT_NODE_ID) {
      const nextRootPosition = { x: node.position.x, y: node.position.y };
      const previousRootPosition = rootPositionRef.current;
      const deltaX = nextRootPosition.x - previousRootPosition.x;
      const deltaY = nextRootPosition.y - previousRootPosition.y;

      if (Math.abs(deltaX) < DRAG_LAYOUT_MIN_DELTA && Math.abs(deltaY) < DRAG_LAYOUT_MIN_DELTA) return;

      rootPositionRef.current = nextRootPosition;
      setRootPosition(nextRootPosition);

      setPinnedPositions((previous) => {
        const entries = Object.entries(previous);
        if (entries.length === 0) return previous;

        const translated: PinnedPositionMap = {};

        for (const [nodeId, position] of entries) {
          translated[nodeId] = {
            x: position.x + deltaX,
            y: position.y + deltaY,
          };
        }

        return translated;
      });

      return;
    }

    setPinnedPositions((previous) => {
      const current = previous[node.id];
      const nextPosition = { x: node.position.x, y: node.position.y };

      if (
        current &&
        Math.abs(current.x - nextPosition.x) < DRAG_LAYOUT_MIN_DELTA &&
        Math.abs(current.y - nextPosition.y) < DRAG_LAYOUT_MIN_DELTA
      ) {
        return previous;
      }

      return {
        ...previous,
        [node.id]: nextPosition,
      };
    });
  }, []);

  const scheduleDraggedLayoutUpdate = useCallback(
    (node: TopologyNode) => {
      pendingDragNodeRef.current = node;

      if (dragUpdateFrameRef.current !== null) return;

      dragUpdateFrameRef.current = requestAnimationFrame((timestamp) => {
        dragUpdateFrameRef.current = null;
        const pendingNode = pendingDragNodeRef.current;
        pendingDragNodeRef.current = null;
        if (!pendingNode) return;

        const lastPosition = lastAppliedDragPositionRef.current;
        const delta =
          lastPosition === null
            ? Number.POSITIVE_INFINITY
            : Math.hypot(pendingNode.position.x - lastPosition.x, pendingNode.position.y - lastPosition.y);
        const elapsed = timestamp - lastDragLayoutUpdateAtRef.current;

        if (delta < DRAG_LAYOUT_MIN_DELTA && elapsed < DRAG_LAYOUT_UPDATE_MIN_FRAME_MS) {
          return;
        }

        lastDragLayoutUpdateAtRef.current = timestamp;
        lastAppliedDragPositionRef.current = {
          x: pendingNode.position.x,
          y: pendingNode.position.y,
        };
        applyDraggedLayoutUpdate(pendingNode);
      });
    },
    [applyDraggedLayoutUpdate],
  );

  useEffect(() => {
    nodesRef.current = nodes;
  }, [nodes]);

  useEffect(() => {
    rootPositionRef.current = rootPosition;
  }, [rootPosition]);

  useEffect(
    () => () => {
      stopLayoutAnimation();
      stopPendingDragUpdate();
    },
    [stopLayoutAnimation, stopPendingDragUpdate],
  );

  useEffect(() => {
    const targetNodes = topology.nodes;
    targetNodesRef.current = targetNodes;
    setEdges((currentEdges) => (areTopologyEdgesEquivalent(currentEdges, topology.edges) ? currentEdges : topology.edges));

    const currentNodes = nodesRef.current;
    const targetById = new Map(targetNodes.map((node) => [node.id, node]));

    if (isFirstLayoutSync.current || currentNodes.length === 0) {
      isFirstLayoutSync.current = false;
      stopLayoutAnimation();
      setNodes(targetNodes);
      return;
    }

    const currentById = new Map(currentNodes.map((node) => [node.id, node]));
    const hasNodeSetChange =
      currentNodes.length !== targetNodes.length ||
      currentNodes.some((node) => !targetById.has(node.id)) ||
      targetNodes.some((node) => !currentById.has(node.id));

    if (hasNodeSetChange) {
      stopLayoutAnimation();
      const draggingNodeId = draggingNodeIdRef.current;

      if (isDraggingRef.current && draggingNodeId) {
        const draggingNode = currentNodes.find((node) => node.id === draggingNodeId);

        if (draggingNode && !targetById.has(draggingNodeId)) {
          setNodes([...targetNodes, draggingNode]);
          return;
        }

        if (draggingNode && targetById.has(draggingNodeId)) {
          setNodes(
            targetNodes.map((node) =>
              node.id === draggingNodeId
                ? {
                    ...node,
                    position: draggingNode.position,
                  }
                : node,
            ),
          );
          return;
        }
      }

      setNodes(targetNodes);
      return;
    }

    const hasDistance = targetNodes.some((targetNode) => {
      const currentNode = currentById.get(targetNode.id);
      if (!currentNode) return true;
      const distance = Math.hypot(targetNode.position.x - currentNode.position.x, targetNode.position.y - currentNode.position.y);
      return distance >= MIN_LAYOUT_ANIMATION_DELTA;
    });

    if (!hasDistance && !isDraggingRef.current) {
      stopLayoutAnimation();
      setNodes(targetNodes);
      return;
    }

    startLayoutAnimation();
  }, [setEdges, setNodes, startLayoutAnimation, stopLayoutAnimation, topology.edges, topology.nodes]);

  const handleNodeDragStart = useCallback(
    (_event: unknown, node: TopologyNode) => {
      isDraggingRef.current = true;
      draggingNodeIdRef.current = node.id;
      draggingPositionRef.current = {
        x: node.position.x,
        y: node.position.y,
      };
      stopPendingDragUpdate();
      startLayoutAnimation();
    },
    [startLayoutAnimation, stopPendingDragUpdate],
  );

  const handleNodeDrag = useCallback(
    (_event: unknown, node: TopologyNode) => {
      draggingPositionRef.current = {
        x: node.position.x,
        y: node.position.y,
      };
      scheduleDraggedLayoutUpdate(node);
      startLayoutAnimation();
    },
    [scheduleDraggedLayoutUpdate, startLayoutAnimation],
  );

  const handleNodesChange = useCallback((changes: NodeChange<TopologyNode>[]) => {
    const draggingNodeId = draggingNodeIdRef.current;

    if (draggingNodeId) {
      for (const change of changes) {
        if (change.type === 'position' && change.id === draggingNodeId && change.position) {
          draggingPositionRef.current = {
            x: change.position.x,
            y: change.position.y,
          };
        }
      }
    }

    setNodes((currentNodes) => applyNodeChanges(changes, currentNodes) as TopologyNode[]);
  }, []);

  const handleNodeDragStop = useCallback(
    (_event: unknown, node: TopologyNode) => {
      stopPendingDragUpdate();
      applyDraggedLayoutUpdate(node);
      isDraggingRef.current = false;
      draggingNodeIdRef.current = null;
      draggingPositionRef.current = null;
      startLayoutAnimation();
    },
    [applyDraggedLayoutUpdate, startLayoutAnimation, stopPendingDragUpdate],
  );

  if (clients.length === 0) {
    return (
      <div className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">
        No clients match the current filter.
      </div>
    );
  }

  return (
    <div className="h-full w-full p-6">
      <div className="h-full w-full overflow-hidden rounded-lg border bg-background/40">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          fitView
          fitViewOptions={{ padding: 0.24 }}
          onNodesChange={handleNodesChange}
          onNodeDragStart={handleNodeDragStart}
          onNodeDrag={handleNodeDrag}
          onNodeDragStop={handleNodeDragStop}
          nodesDraggable
          nodesConnectable={false}
          elementsSelectable={false}
          minZoom={0.2}
          maxZoom={1.8}
          aria-label="Radial network topology: pfSense root and DHCP clients"
          proOptions={{ hideAttribution: true }}
        >
          <Background variant={BackgroundVariant.Dots} gap={20} size={1} className="!bg-background" />
          <Controls showInteractive={false} aria-label="Zoom controls" />
        </ReactFlow>
      </div>
    </div>
  );
}

export const DhcpTopology = memo(DhcpTopologyComponent);
DhcpTopology.displayName = 'DhcpTopology';
