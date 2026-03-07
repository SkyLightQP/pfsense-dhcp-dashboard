# src/lib/server/ — pfSense API Client (server-only)

All files begin with `import 'server-only'`. Build fails if imported from client code.

## FILES

| File | Exports |
|------|---------|
| `pfsense-client.ts` | `fetchDhcpLeases()`, `fetchStaticMappings()` |
| `dhcp-service.ts` | `getDhcpDashboardData()` |

## pfsense-client.ts

**Axios client:** created per-call via `getAxiosClient()` (not a singleton) — reads env vars fresh each time.

**Env var reading:**
- `getRequiredEnv(name)` — throws `Error` with name if missing/blank
- `normalizeBaseUrl(value)` — strips trailing slash; prepends `http://` if no protocol prefix
- `PFSENSE_ALLOW_INSECURE_TLS=true` + `https://` URL → `httpsAgent: new https.Agent({ rejectUnauthorized: false })`

**Endpoints:**
```
GET /api/v2/status/dhcp_server/leases          ?limit=0
GET /api/v2/services/dhcp_server/static_mappings  ?limit=0
```
`limit=0` = return all records (pfSense REST API pagination convention).

**Error classification (`explainAxiosError`)** maps to user-readable messages:

| Condition | Message hint |
|-----------|--------------|
| `ZodError` | Schema mismatch — API version incompatibility |
| HTTP 401/403 | Auth failure — check API key |
| HTTP 404 | REST API package not installed |
| HTTP 503 | Temporarily unavailable |
| `ERR_INVALID_URL` | Bad `PFSENSE_BASE_URL` format |
| `ECONNABORTED` | Timeout |
| `ECONNREFUSED` | Host unreachable |
| `ENOTFOUND` | DNS failure |
| `DEPTH_ZERO_SELF_SIGNED_CERT` / `UNABLE_TO_VERIFY_LEAF_SIGNATURE` | TLS cert — use `PFSENSE_ALLOW_INSECURE_TLS` |

**Logging (`logPfSenseError`):**
- Logs to `console.error` with structured object
- **NEVER** logs MAC or IP — only endpoint, error code, HTTP status, and response preview (first 500 chars)
- Response preview uses `createResponsePreview()` — handles non-JSON bodies safely

## dhcp-service.ts

Thin orchestrator. Fetches leases and static mappings in parallel via `Promise.all`, then calls `makeDashboardData`. Single export: `getDhcpDashboardData()`.

## ADDING NEW ENDPOINTS

1. Add fetch function in `pfsense-client.ts` following the existing try/catch + `explainAxiosError` + `logPfSenseError` pattern
2. If it enriches `DhcpDashboardData`, update `dhcp-service.ts` and `DhcpDashboardData` type
3. Add Zod schema in `src/lib/validation/dhcp.ts`
4. **NEVER** add `console.log` with IP/MAC fields — log only structural metadata
