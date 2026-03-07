# src/lib/ — Business Logic and Utilities

Pure logic, validation, and server-side I/O. No React here.

## SUBDIRECTORIES

| Directory | Boundary | Role |
|-----------|----------|------|
| `dhcp/` | Any | Pure functions: merge leases+static, derive connectivity status |
| `server/` | **Server-only** | pfSense API client; guarded by `import 'server-only'` |
| `validation/` | Any | Zod schemas + parse functions for pfSense API responses |
| `utils.ts` | Any | `cn()` only — Tailwind class merger |

## SERVER-ONLY BOUNDARY

Every file in `server/` begins with `import 'server-only'`. This causes a build error if any client component or shared lib imports from it — enforced at build time, not just convention.

**Import allowed:**
- `server/` → `dhcp/`, `validation/`, `types/`
- `dhcp/` → `types/`
- `validation/` → `types/`
- `utils.ts` → nothing (leaf)

**Import NEVER allowed:**
- `dhcp/` → `server/`
- `validation/` → `server/`
- Any client component → `server/`

## utils.ts

```ts
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
export function cn(...inputs: ClassValue[]) { return twMerge(clsx(inputs)); }
```

Sole export. Used everywhere for conditional Tailwind class composition.
