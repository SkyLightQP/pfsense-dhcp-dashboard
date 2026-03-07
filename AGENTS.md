# PROJECT KNOWLEDGE BASE

**Stack:** Next.js 16 App Router · React 19 · TypeScript 5 (strict) · Tailwind CSS · Zod · Vitest · pnpm

## OVERVIEW

Local-only dashboard showing pfSense DHCP leases and static mappings. Connects to pfSense via the [pfSense REST API](https://pfrest.org/) plugin. Internal network use only (MAC addresses exposed).

## STRUCTURE

```
./
├── app/                # Next.js App Router: page, layout, API route
│   ├── api/dhcp/clients/route.ts   # GET /api/dhcp/clients
│   ├── page.tsx                    # SSR entry: fetches data, passes to DhcpDashboard
│   └── layout.tsx                  # Pretendard font, html lang="ko"
├── src/
│   ├── components/
│   │   ├── dashboard/  # Main UI: table + topology tabs (large, complex)
│   │   └── ui/         # shadcn/ui primitives (Badge, Card, Table, etc.)
│   ├── lib/
│   │   ├── dhcp/       # Pure business logic: merge leases+static, status derivation
│   │   ├── server/     # server-only: pfSense API client, dhcp-service orchestrator
│   │   ├── validation/ # Zod schemas for pfSense API responses
│   │   └── utils.ts    # cn() tailwind helper
│   └── types/
│       └── dhcp.ts     # All shared types (PfSenseLease, DashboardClient, etc.)
├── scripts/
│   └── local-only-server.mjs  # Restricts server to 127.0.0.1
└── docs/preview.png
```

## WHERE TO LOOK

| Task | Location |
|------|----------|
| pfSense API integration | `src/lib/server/pfsense-client.ts` |
| Data merge logic (leases + static) | `src/lib/dhcp/merge.ts` |
| Status derivation (online/offline/unknown) | `src/lib/dhcp/status.ts` |
| API route handler | `app/api/dhcp/clients/route.ts` |
| Dashboard UI + filtering + auto-refresh | `src/components/dashboard/dhcp-dashboard.tsx` |
| Network topology graph | `src/components/dashboard/dhcp-topology.tsx` |
| Zod response validation | `src/lib/validation/dhcp.ts` |
| All shared types | `src/types/dhcp.ts` |
| UI primitives | `src/components/ui/` |

## DATA FLOW

```
app/page.tsx (SSR)
  → getDhcpDashboardData()          [src/lib/server/dhcp-service.ts]
      → fetchDhcpLeases()           [src/lib/server/pfsense-client.ts]
      → fetchStaticMappings()       [src/lib/server/pfsense-client.ts]
          → pfSense REST API v2     [axios + Zod validation]
      → makeDashboardData()         [src/lib/dhcp/merge.ts]
  → <DhcpDashboard initialData={} /> [src/components/dashboard/dhcp-dashboard.tsx]
      → auto-refresh via fetch('/api/dhcp/clients')  [app/api/dhcp/clients/route.ts]
```

## CONVENTIONS

- **Path alias:** `@/*` maps to project root (`.`). Imports: `@/src/...`, `@/app/...`
- **server-only guard:** `import 'server-only'` at top of every file in `src/lib/server/`
- **Nullable fields:** all pfSense-sourced fields typed as `string | null`
- **MAC normalization:** always `trim().toLowerCase()` before comparison
- **Sorting:** static before dynamic, nulls sort last
- **Type narrowing:** manual type guards preferred (no `as` casts)
- **Prettier:** singleQuote, semi, printWidth 120, trailingComma all, tailwindcss plugin
- **ESLint:** airbnb + prettier; `import/prefer-default-export` off (named exports preferred)
- **Tests:** Vitest, `src/**/*.test.ts` only, `node` environment

## ANTI-PATTERNS (THIS PROJECT)

- **NEVER** import from `src/lib/server/` in client components or shared lib — server-only boundary
- **NEVER** use `as any`, `@ts-ignore`, `@ts-expect-error`
- **NEVER** use default exports for components (named exports)
- **NEVER** log sensitive fields (MAC, IP) in production error paths
- **NEVER** expose this dashboard publicly — internal network only

## ENV VARS

```
PFSENSE_BASE_URL          # Required: http(s)://host or host
PFSENSE_API_KEY           # Required: pfSense REST API key
PFSENSE_API_TIMEOUT_MS    # Optional: default 10000
PFSENSE_ALLOW_INSECURE_TLS # Optional: 'true' for self-signed certs (local use only)
```

## COMMANDS

```bash
pnpm dev          # Dev server at 127.0.0.1:3000
pnpm build        # Production build
pnpm start        # Production server at 127.0.0.1:3000
pnpm typecheck    # tsc --noEmit
pnpm test         # vitest run
```

## NOTES

- `next.config.ts` is minimal — `reactStrictMode: true` only
- Topology component is dynamically imported (`ssr: false`) to avoid SSR issues with @xyflow/react
- Refresh interval preference persisted to `localStorage` key `pfsense-dashboard-refresh-interval`
- pfSense API response wraps data in `{ code, status, message, data: [...] }` envelope
- `descr` field from API is renamed to `description` in both lease and static mapping parsers
