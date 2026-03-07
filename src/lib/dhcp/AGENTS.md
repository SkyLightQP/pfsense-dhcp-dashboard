# src/lib/dhcp/ — Pure DHCP Business Logic

No I/O. No React. Fully testable in `node` environment.

## FILES

| File | Exports |
|------|---------|
| `merge.ts` | `mergeDhcpClients`, `summarize`, `makeDashboardData` |
| `status.ts` | `deriveConnectivityState`, `ConnectivityState` |
| `status.test.ts` | Vitest tests for `deriveConnectivityState` |

## merge.ts — Key Logic

**`mergeDhcpClients(leases, staticMappings)`**

1. Build `Map<normalizedMac, PfSenseStaticMapping>` from static mappings
2. For each lease: look up static mapping by normalized MAC → if found, delete from map (consumed)
3. Remaining map entries = static-only clients (no active lease) → `onlineStatus: 'offline'`
4. Sort: `static` before `dynamic` (typePriority 0/1), then by IP (`localeCompare`), then by MAC

**MAC normalization:** `value.trim().toLowerCase()` — applied before every map key read/write. Leases with `null` MAC are never matched against static mappings.

**Field merge precedence:** lease fields take priority; static mapping fields used as fallback:
```ts
ip:          lease.ip      ?? mapping?.ipaddr    ?? null
hostname:    lease.hostname ?? mapping?.hostname  ?? null
description: lease.description ?? mapping?.description ?? null
```

**`makeDashboardData`** — convenience wrapper: calls `mergeDhcpClients` → `summarize` → returns `DhcpDashboardData`.

## status.ts — ConnectivityState Derivation

**`deriveConnectivityState(activeStatus, onlineStatus, clientType?)`**

Priority order (first match wins):

1. `onlineStatus` contains `'offline'` or `'down'` → `'offline'`
2. `onlineStatus` contains `'online'` or `'up'` → `'online'`
3. `activeStatus` contains `'inactive'`, `'expired'`, or `'down'` → `'offline'`
4. `activeStatus` contains `'active'` or `'up'` → `'online'`
5. `clientType === 'static'` AND both statuses empty → `'offline'` (static-only clients have no lease)
6. Fallback → `'unknown'`

**Token matching:** values are split on `[^a-z0-9]+` → checked for keyword membership. Handles compound values like `'active (binding state)'`.

## ADDING TESTS

Tests live in `status.test.ts` (Vitest). To add coverage for `merge.ts`, create `merge.test.ts` alongside it. Use `node` environment (set in `vitest.config.ts`).
