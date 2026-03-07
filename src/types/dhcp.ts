export type PfSenseLease = {
  ip: string | null;
  mac: string | null;
  hostname: string | null;
  if: string | null;
  starts: string | null;
  ends: string | null;
  active_status: string | null;
  online_status: string | null;
  description: string | null;
};

export type PfSenseStaticMapping = {
  mac: string;
  ipaddr: string | null;
  cid: string | null;
  hostname: string | null;
  description: string;
};

export type DashboardClientType = 'dynamic' | 'static';

export type DashboardClient = {
  type: DashboardClientType;
  ip: string | null;
  mac: string | null;
  hostname: string | null;
  iface: string | null;
  leaseStart: string | null;
  leaseEnd: string | null;
  activeStatus: string | null;
  onlineStatus: string | null;
  description: string | null;
};

export type DashboardSummary = {
  total: number;
  active: number;
  staticMappings: number;
};

export type DhcpDashboardData = {
  clients: DashboardClient[];
  summary: DashboardSummary;
  generatedAt: string;
};

// ── Topology graph node data ───────────────────────────────────────────────

export type RouterNodeData = {
  label: string;
};

export type ClientNodeData = {
  clientType: DashboardClientType;
  ip: string | null;
  mac: string | null;
  hostname: string | null;
  activeStatus: string | null;
  description: string | null;
  iface: string | null;
};

export type TopologyNodeData = RouterNodeData | ClientNodeData;
