# app/ — Next.js App Router

Next.js 16 App Router entry points. All files here are server components by default.

## FILES

| File | Role |
|------|------|
| `page.tsx` | SSR root: calls `getDhcpDashboardData()`, passes to `<DhcpDashboard>`. On error, renders dashboard with `initialError` |
| `layout.tsx` | Root layout: Pretendard variable font, `lang="ko"`, wraps `<body>` |
| `globals.css` | Tailwind directives + CSS custom properties (design tokens) |
| `not-found.tsx` | 404 page |
| `api/dhcp/clients/route.ts` | `GET /api/dhcp/clients` — returns `DhcpDashboardData` JSON; used by client-side auto-refresh |
| `fonts/PretendardVariable.woff2` | Korean variable font (local, not CDN) |

## PATTERNS

- Both `page.tsx` and `route.ts` set `export const dynamic = 'force-dynamic'` — no caching
- API route attaches `x-request-id` header (UUID) for error correlation
- `page.tsx` never throws to Next.js — catches and passes error string as `initialError` prop
- Error response shape: `{ error: string, requestId: string }`

## ANTI-PATTERNS

- Do not add middleware or auth here — internal-network-only by design
- Do not add more API routes under `app/api/` without updating `src/lib/server/` accordingly
