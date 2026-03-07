# src/ — Application Source

All non-Next.js source code. No server entry points here (those live in `app/`).

## DIRECTORY MAP

| Directory | Contents |
|-----------|----------|
| `components/dashboard/` | Main UI: table view + topology graph (client components) |
| `components/ui/` | shadcn/ui primitives — manual copies, not CLI-generated |
| `lib/dhcp/` | Pure business logic: merge, status derivation. No I/O. |
| `lib/server/` | pfSense API client + orchestrator. **server-only**. |
| `lib/validation/` | Zod schemas for pfSense REST API responses |
| `lib/utils.ts` | `cn()` Tailwind class merger (clsx + tailwind-merge) |
| `types/dhcp.ts` | All shared TypeScript types — single source of truth |

## IMPORT RULES

- `lib/server/` → **never** import in client components or `lib/dhcp/` or `lib/validation/`
- `lib/dhcp/` and `lib/validation/` → safe to import anywhere (pure logic, no runtime side effects)
- `types/dhcp.ts` → safe everywhere; import as `type`
- `components/ui/` → safe in both server and client components

## TYPE OWNERSHIP

`src/types/dhcp.ts` owns all shared types:
- `PfSenseLease` — raw lease shape after Zod parse + `descr→description` rename
- `PfSenseStaticMapping` — raw static mapping shape
- `DashboardClient` — merged, UI-ready client record
- `DashboardSummary` — `{ total, active, staticMappings }`
- `DhcpDashboardData` — `{ clients, summary, generatedAt }`
- `DashboardClientType` — `'static' | 'dynamic'`

Do NOT define types in component files — add to `types/dhcp.ts`.
