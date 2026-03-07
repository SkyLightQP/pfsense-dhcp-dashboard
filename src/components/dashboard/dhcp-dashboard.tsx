'use client';

import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { ArrowDown, ArrowUp, ArrowUpDown, Clock3, RefreshCw } from 'lucide-react';
import type { DashboardClient, DhcpDashboardData } from '@/src/types/dhcp';
import { deriveConnectivityState, type ConnectivityState } from '@/src/lib/dhcp/status';
import { Alert, AlertDescription, AlertTitle } from '@/src/components/ui/alert';
import { Badge } from '@/src/components/ui/badge';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/src/components/ui/card';
import { Input } from '@/src/components/ui/input';
import { Skeleton } from '@/src/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/src/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/src/components/ui/tabs';

type ViewMode = 'all' | 'active' | 'static';
type DisplayMode = 'table' | 'topology';
type RefreshInterval = 0 | 10 | 30 | 60 | 120;
type SortKey = 'type' | 'ip' | 'mac' | 'hostname' | 'iface' | 'description' | 'status' | 'leaseEnd';
type SortDirection = 'asc' | 'desc';
type SortState = { key: SortKey; direction: SortDirection };
type EnrichedClient = {
  client: DashboardClient;
  connectivity: ConnectivityState;
  searchText: string;
};
type RefreshErrorPayload = { error: string; requestId?: string };

const defaultSortState: SortState = { key: 'type', direction: 'asc' };
const typeSortOrder: Record<DashboardClient['type'], number> = {
  static: 0,
  dynamic: 1,
};
const statusSortOrder: Record<ConnectivityState, number> = {
  online: 0,
  offline: 1,
  unknown: 2,
};
const refreshIntervalStorageKey = 'pfsense-dashboard-refresh-interval';
const TopologyGraph = dynamic(
  () => import('@/src/components/dashboard/dhcp-topology').then((module) => module.DhcpTopology),
  {
    ssr: false,
    loading: () => <Skeleton className="h-[520px] w-full rounded-b-lg md:h-[620px]" />,
  },
);

const refreshIntervalOptions: Array<{ label: string; value: RefreshInterval }> = [
  { label: 'Off', value: 0 },
  { label: '10s', value: 10 },
  { label: '30s', value: 30 },
  { label: '60s', value: 60 },
  { label: '120s', value: 120 },
];

function isRefreshInterval(value: number): value is RefreshInterval {
  return refreshIntervalOptions.some((option) => option.value === value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isRefreshErrorPayload(value: unknown): value is RefreshErrorPayload {
  return isRecord(value) && typeof value.error === 'string';
}

function isDhcpDashboardData(value: unknown): value is DhcpDashboardData {
  if (!isRecord(value)) {
    return false;
  }

  const summary = value.summary;
  return (
    Array.isArray(value.clients) &&
    typeof value.generatedAt === 'string' &&
    isRecord(summary) &&
    typeof summary.total === 'number' &&
    typeof summary.active === 'number' &&
    typeof summary.staticMappings === 'number'
  );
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

  return a.localeCompare(b, undefined, { sensitivity: 'base' });
}

function compareByDefaultOrder(a: DashboardClient, b: DashboardClient): number {
  const typeOrder = typeSortOrder[a.type] - typeSortOrder[b.type];
  if (typeOrder !== 0) {
    return typeOrder;
  }

  const hostnameOrder = compareNullableString(a.hostname, b.hostname);
  if (hostnameOrder !== 0) {
    return hostnameOrder;
  }

  const ipOrder = compareNullableString(a.ip, b.ip);
  if (ipOrder !== 0) {
    return ipOrder;
  }

  return compareNullableString(a.mac, b.mac);
}

function enrichClient(client: DashboardClient): EnrichedClient {
  return {
    client,
    connectivity: deriveConnectivityState(client.activeStatus, client.onlineStatus, client.type),
    searchText: [client.ip, client.mac, client.hostname, client.iface]
      .filter((value): value is string => Boolean(value))
      .join(' ')
      .toLowerCase(),
  };
}

function compareBySortKey(a: EnrichedClient, b: EnrichedClient, key: SortKey): number {
  if (key === 'type') {
    return compareByDefaultOrder(a.client, b.client);
  }

  if (key === 'status') {
    const order = statusSortOrder[a.connectivity] - statusSortOrder[b.connectivity];
    if (order !== 0) {
      return order;
    }

    return compareNullableString(
      a.client.activeStatus ?? a.client.onlineStatus,
      b.client.activeStatus ?? b.client.onlineStatus,
    );
  }

  return compareNullableString(a.client[key], b.client[key]);
}

function TypeBadge({ type }: { type: DashboardClient['type'] }) {
  if (type === 'dynamic') {
    return <Badge variant="primary">dynamic</Badge>;
  }

  if (type === 'static') {
    return <Badge variant="warning">static</Badge>;
  }

  return <Badge variant="warning">static</Badge>;
}

function StatusBadge({
  activeStatus,
  onlineStatus,
  clientType,
}: {
  activeStatus: string | null;
  onlineStatus: string | null;
  clientType: DashboardClient['type'];
}) {
  const state = deriveConnectivityState(activeStatus, onlineStatus, clientType);

  if (state === 'online') {
    return <Badge>Online</Badge>;
  }

  if (state === 'offline') {
    return <Badge className="bg-muted-foreground/15 text-muted-foreground">Offline</Badge>;
  }

  return <Badge>n/a</Badge>;
}

function MaskedMacAddress({ value }: { value: string | null }) {
  if (!value) {
    return <span>-</span>;
  }

  return (
    <span className="group inline-flex cursor-default items-center">
      <span className="rounded px-1 font-mono text-xs tracking-wide opacity-65 blur-[6px] transition-[filter,opacity] duration-300 ease-out group-hover:opacity-100 group-hover:blur-0">
        {value}
      </span>
    </span>
  );
}

function SummaryCards({ data }: { data: DhcpDashboardData }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <Card>
        <CardHeader>
          <CardTitle className="text-sm text-muted-foreground">Total Clients</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-3xl font-semibold">{data.summary.total}</p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-sm text-muted-foreground">Active Leases</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-3xl font-semibold">{data.summary.active}</p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-sm text-muted-foreground">Static Mappings</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-3xl font-semibold">{data.summary.staticMappings}</p>
        </CardContent>
      </Card>
    </div>
  );
}

function SortHead({
  keyName,
  label,
  ariaSort,
  onSort,
  icon,
}: {
  keyName: SortKey;
  label: string;
  ariaSort: 'ascending' | 'descending' | 'none';
  onSort: (key: SortKey) => void;
  icon: ReactNode;
}) {
  return (
    <TableHead aria-sort={ariaSort}>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => onSort(keyName)}
        className="h-7 px-1 text-muted-foreground hover:text-foreground"
        aria-label={`${label} sort`}
      >
        {label}
        {icon}
      </Button>
    </TableHead>
  );
}

function ClientsTable({
  clients,
  sortState,
  onSort,
}: {
  clients: DashboardClient[];
  sortState: SortState;
  onSort: (key: SortKey) => void;
}) {
  const iconFor = (key: SortKey) => (sortState.key !== key
    ? <ArrowUpDown className="h-3.5 w-3.5" />
    : sortState.direction === 'asc'
      ? <ArrowUp className="h-3.5 w-3.5" />
      : <ArrowDown className="h-3.5 w-3.5" />);

  const ariaSortFor = (key: SortKey): 'ascending' | 'descending' | 'none' => (sortState.key !== key
    ? 'none'
    : sortState.direction === 'asc'
      ? 'ascending'
      : 'descending');

  return (
    <Card>
      <CardContent className="pt-5">
        <Table>
          <TableHeader>
            <TableRow>
              <SortHead keyName="type" label="Type" ariaSort={ariaSortFor('type')} onSort={onSort} icon={iconFor('type')} />
              <SortHead keyName="ip" label="IP" ariaSort={ariaSortFor('ip')} onSort={onSort} icon={iconFor('ip')} />
              <SortHead keyName="mac" label="MAC" ariaSort={ariaSortFor('mac')} onSort={onSort} icon={iconFor('mac')} />
              <SortHead
                keyName="hostname"
                label="Hostname"
                ariaSort={ariaSortFor('hostname')}
                onSort={onSort}
                icon={iconFor('hostname')}
              />
              <SortHead
                keyName="iface"
                label="Interface"
                ariaSort={ariaSortFor('iface')}
                onSort={onSort}
                icon={iconFor('iface')}
              />
              <SortHead
                keyName="description"
                label="Description"
                ariaSort={ariaSortFor('description')}
                onSort={onSort}
                icon={iconFor('description')}
              />
              <SortHead
                keyName="status"
                label="Status"
                ariaSort={ariaSortFor('status')}
                onSort={onSort}
                icon={iconFor('status')}
              />
              <SortHead
                keyName="leaseEnd"
                label="Lease End"
                ariaSort={ariaSortFor('leaseEnd')}
                onSort={onSort}
                icon={iconFor('leaseEnd')}
              />
            </TableRow>
          </TableHeader>
          <TableBody>
            {clients.length === 0 ? (
              <TableRow>
                <TableCell className="text-muted-foreground" colSpan={8}>
                  No clients match the current filter.
                </TableCell>
              </TableRow>
            ) : (
              clients.map((item) => (
                <TableRow key={`${item.mac ?? 'n/a'}-${item.ip ?? 'n/a'}`}>
                  <TableCell>
                    <TypeBadge type={item.type} />
                  </TableCell>
                  <TableCell className="font-medium">{item.ip ?? '-'}</TableCell>
                  <TableCell>
                    <MaskedMacAddress value={item.mac} />
                  </TableCell>
                  <TableCell>{item.hostname ?? '-'}</TableCell>
                  <TableCell>{item.iface ?? '-'}</TableCell>
                  <TableCell>{item.description ?? '-'}</TableCell>
                  <TableCell>
                    <StatusBadge activeStatus={item.activeStatus} onlineStatus={item.onlineStatus} clientType={item.type} />
                  </TableCell>
                  <TableCell>{item.leaseEnd ?? '-'}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

type DashboardProps = {
  initialData: DhcpDashboardData;
  initialError: string | null;
};

export function DhcpDashboard({ initialData, initialError }: DashboardProps) {
  const [data, setData] = useState(initialData);
  const [error, setError] = useState<string | null>(initialError);
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<ViewMode>('all');
  const [displayMode, setDisplayMode] = useState<DisplayMode>('table');
  // Lazy-init guard: defer topology mount until first time the tab is opened
  const [topologyEverOpened, setTopologyEverOpened] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshInterval, setRefreshInterval] = useState<RefreshInterval>(30);
  const [sortState, setSortState] = useState<SortState>(defaultSortState);
  const [preferencesLoaded, setPreferencesLoaded] = useState(false);
  const refreshLockRef = useRef(false);

  const enrichedClients = useMemo(() => data.clients.map(enrichClient), [data.clients]);

  const filtered = useMemo(() => {
    const search = query.trim().toLowerCase();

    return enrichedClients.filter((item) => {
      if (mode === 'active' && item.connectivity !== 'online') {
        return false;
      }

      if (mode === 'static' && item.client.type === 'dynamic') {
        return false;
      }

      if (!search) {
        return true;
      }

      return item.searchText.includes(search);
    });
  }, [enrichedClients, mode, query]);

  const sortedClients = useMemo(() => {
    return [...filtered].sort((a, b) => {
      const order = compareBySortKey(a, b, sortState.key);
      if (order !== 0) {
        return sortState.direction === 'asc' ? order : -order;
      }

      return compareByDefaultOrder(a.client, b.client);
    });
  }, [filtered, sortState]);

  const visibleClients = useMemo(() => sortedClients.map((item) => item.client), [sortedClients]);

  const handleSort = useCallback((key: SortKey) => {
    setSortState((current) => {
      if (current.key === key) {
        return { key, direction: current.direction === 'asc' ? 'desc' : 'asc' };
      }

      return { key, direction: 'asc' };
    });
  }, []);

  const refresh = useCallback(async (showLoading: boolean) => {
    if (refreshLockRef.current) {
      return;
    }

    refreshLockRef.current = true;

    if (showLoading) {
      setRefreshing(true);
    }

    setError(null);

    try {
      const response = await fetch('/api/dhcp/clients', { cache: 'no-store' });
      const payload: unknown = await response.json();

      if (!response.ok) {
        if (isRefreshErrorPayload(payload)) {
          const requestIdPart = payload.requestId ? ` (requestId: ${payload.requestId})` : '';
          throw new Error(`${payload.error}${requestIdPart}`);
        }

        throw new Error('Failed to refresh dashboard');
      }

      if (!isDhcpDashboardData(payload)) {
        throw new Error('Received malformed dashboard payload');
      }

      setData(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown refresh error');
    } finally {
      refreshLockRef.current = false;

      if (showLoading) {
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    const storedValue = window.localStorage.getItem(refreshIntervalStorageKey);

    if (storedValue) {
      const parsed = Number(storedValue);

      if (Number.isFinite(parsed) && isRefreshInterval(parsed)) {
        setRefreshInterval(parsed);
      }
    }

    setPreferencesLoaded(true);
  }, []);

  useEffect(() => {
    if (!preferencesLoaded) {
      return;
    }

    window.localStorage.setItem(refreshIntervalStorageKey, String(refreshInterval));
  }, [preferencesLoaded, refreshInterval]);

  useEffect(() => {
    if (refreshInterval === 0) {
      return undefined;
    }

    const timer = window.setInterval(() => {
      refresh(false).catch(() => undefined);
    }, refreshInterval * 1000);

    return () => {
      window.clearInterval(timer);
    };
  }, [refresh, refreshInterval]);

  return (
    <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 md:px-8 md:py-10">
      <section className="flex flex-col gap-4 rounded-lg border bg-card/80 p-5 shadow-sm backdrop-blur sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-[var(--font-heading)] font-semibold tracking-tight md:text-2xl">
            pfSense DHCP Dashboard
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
          <Badge className="inline-flex items-center gap-1.5 bg-muted text-muted-foreground">
            <Clock3 className="h-3.5 w-3.5" />
            <span>Last refresh</span>
            <span suppressHydrationWarning>{new Date(data.generatedAt).toLocaleString()}</span>
          </Badge>
          <Button
            onClick={() => {
              refresh(true).catch(() => undefined);
            }}
            variant="outline"
            disabled={refreshing}
            size="sm"
            className="min-w-[8.5rem]"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? 'Refreshing...' : 'Refresh'}
          </Button>
        </div>
      </section>

      {error ? (
        <Alert>
          <AlertTitle>Unable to load DHCP data</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <SummaryCards data={data} />

      <section className="space-y-4">
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Tabs value={mode} onValueChange={(value) => setMode(value as ViewMode)}>
              <TabsList>
                <TabsTrigger value="all">All Clients</TabsTrigger>
                <TabsTrigger value="active">Active Leases</TabsTrigger>
                <TabsTrigger value="static">Static Mappings</TabsTrigger>
              </TabsList>
            </Tabs>

            <Tabs
              value={displayMode}
              onValueChange={(value) => {
                const next = value as DisplayMode;
                if (next === 'topology') setTopologyEverOpened(true);
                setDisplayMode(next);
              }}
            >
              <TabsList>
                <TabsTrigger value="table">Table</TabsTrigger>
                <TabsTrigger value="topology">Topology</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <span className="text-xs font-medium text-muted-foreground" id="refresh-interval-label">
              Auto Refresh
            </span>
            <select
              id="refresh-interval"
              aria-labelledby="refresh-interval-label"
              value={refreshInterval}
              onChange={(event) => setRefreshInterval(Number(event.target.value) as RefreshInterval)}
              className="h-10 rounded-md border border-input bg-card px-3 text-sm"
            >
              {refreshIntervalOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Filter by IP, MAC, hostname, interface"
              className="sm:max-w-sm"
            />
          </div>
        </div>

        {/* Table panel — always mounted, hidden when topology is active */}
        <div hidden={displayMode !== 'table'} id="panel-table" role="tabpanel" aria-label="Clients table">
          {refreshing ? (
            <Card>
              <CardContent className="space-y-3 pt-5">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </CardContent>
            </Card>
          ) : (
            <ClientsTable clients={visibleClients} sortState={sortState} onSort={handleSort} />
          )}
        </div>

        {/* Topology panel — lazy-mounted on first open, then kept alive via hidden */}
        <div hidden={displayMode !== 'topology'} id="panel-topology" role="tabpanel" aria-label="Network topology">
          {topologyEverOpened && (
            <Card>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">Network Topology</CardTitle>
                  <div className="flex items-center gap-2">
                    <Badge variant="primary">Root</Badge>
                    <Badge variant="warning">Static</Badge>
                    <Badge>Dynamic</Badge>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                {visibleClients.length === 0 ? (
                  <div className="flex h-[520px] items-center justify-center border-2 border-dashed border-muted rounded-b-lg md:h-[620px]">
                    <p className="text-sm text-muted-foreground">No clients to display</p>
                  </div>
                ) : (
                  <div className="h-[520px] md:h-[620px]">
                    <TopologyGraph clients={visibleClients} />
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </section>
    </main>
  );
}
