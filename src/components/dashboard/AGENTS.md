# src/components/dashboard/ — Main UI Components

Two large client components (~638 and ~925 lines). Both are `'use client'`.

## FILES

| File | Role |
|------|------|
| `dhcp-dashboard.tsx` | Table view + filtering + auto-refresh controller |
| `dhcp-topology.tsx` | Network topology graph (radial layout, spring animation) |

## dhcp-dashboard.tsx

**Exported:** `DhcpDashboard` (named export, client component)

**Key local types:**
- `ViewMode` — `'all' | 'active' | 'static'`
- `DisplayMode` — `'table' | 'topology'`
- `RefreshInterval` — `0 | 10 | 30 | 60 | 120` (seconds; 0 = off)
- `SortKey` — column keys for table sorting
- `EnrichedClient` — `DashboardClient` + derived `connectivity` + flattened `searchText`
- `RefreshErrorPayload` — `{ error: string; requestId?: string }`

**Topology lazy-load pattern:**
```ts
const TopologyGraph = dynamic(
  () => import('.../dhcp-topology').then((m) => m.DhcpTopology),
  { ssr: false, loading: () => <Skeleton ... /> }
);
```
Topology mounts on first tab visit; kept alive via CSS `hidden` class (never unmounts after mount).

**Refresh logic:**
- Polls `GET /api/dhcp/clients` at chosen interval
- Interval persisted to `localStorage` key `pfsense-dashboard-refresh-interval`
- On error: parses `RefreshErrorPayload`; shows alert with `requestId` if present
- Type guards `isDhcpDashboardData` and `isRefreshErrorPayload` used for runtime narrowing (no `as`)

**Sort/filter:**
- `EnrichedClient` pre-computes `searchText` (all string fields joined) for O(1) search
- Sort is stable: multi-key (primary sort key → type → ip → mac as tiebreakers)
- `typeSortOrder`: static=0, dynamic=1; `statusSortOrder`: online=0, offline=1, unknown=2

## dhcp-topology.tsx

**Exported:** `DhcpTopology` (named export, client component)

**Layout engine — radial rings:**
- Root node `'pfsense-root'` at origin
- Clients placed in concentric rings: `FIRST_RING_RADIUS=320`, `RING_GAP=220`
- Ring capacity: `floor(2π×r / max(MIN_NODE_SPACING, CARD_WIDTH + CARD_MARGIN×2))`
- Each node placed at evenly-spaced angles; collision resolution via `ANGLE_NUDGE_STEP` + `RADIAL_PUSH_STEP`

**Spring animation (rAF loop):**
```
LAYOUT_SPRING_STRENGTH = 16
LAYOUT_SNAP_DISTANCE = 0.8
MAX_LAYOUT_FRAME_DELTA_MS = 34     ← caps dt to avoid spiral on tab switch
MIN_LAYOUT_ANIMATION_DELTA = 0.5
```
Nodes animate from current position toward target; snap when delta < `LAYOUT_SNAP_DISTANCE`.

**Drag-to-pin:**
- Dragging a node adds it to `PinnedPositionMap` (`Record<string, Point>`)
- Pinned nodes are excluded from spring target recalculation
- Drag updates throttled to `DRAG_LAYOUT_UPDATE_MIN_FRAME_MS=24`

**Node kind color coding:**
- `root` → `text-primary`
- `static` → `text-orange-500`
- `dynamic` → `text-black`

**Edge handles:** 4 invisible handles per node (top/right/bottom/left); source-side chosen by `sideFromAngle()`, target uses `oppositeSide()`.

**Memoization:**
- `TopologyCardNode` wrapped in `memo` with custom comparator `isSameTopologyNodeData`
- `nodeTypes` object is module-level constant (prevents ReactFlow re-registration)
- `areTopologyEdgesEquivalent` used to skip edge state updates when unchanged

## ANTI-PATTERNS

- Do NOT add business logic here — derives `ConnectivityState` from `deriveConnectivityState()` only
- Do NOT import from `src/lib/server/` — client component boundary
- Do NOT change `nodeTypes` to a local variable — causes ReactFlow node type flicker
- Do NOT unmount topology after first render — use `hidden` CSS class to hide instead
