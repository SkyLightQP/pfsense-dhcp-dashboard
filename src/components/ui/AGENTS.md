# src/components/ui/ — shadcn/ui Primitives

Manual copies of shadcn/ui components. **Not CLI-managed** — edit directly.

## COMPONENTS

| File | Exported | Notes |
|------|----------|-------|
| `badge.tsx` | `Badge` | `cva` variants: `default`, `success`, `warning`, `danger`, `primary` |
| `button.tsx` | `Button`, `buttonVariants` | Variants: `default`, `outline`, `ghost`; sizes: `default`, `sm`, `lg` |
| `card.tsx` | `Card`, `CardHeader`, `CardContent`, `CardTitle` | Composable card structure |
| `input.tsx` | `Input` | Plain text input |
| `skeleton.tsx` | `Skeleton` | Loading placeholder |
| `table.tsx` | `Table`, `TableHeader`, `TableBody`, `TableHead`, `TableRow`, `TableCell` | Semantic table parts |
| `tabs.tsx` | `Tabs`, `TabsList`, `TabsTrigger` | Radix-based tab switcher |
| `alert.tsx` | `Alert`, `AlertTitle`, `AlertDescription` | Error/info alert block |

## PATTERNS

- All use `cva` (class-variance-authority) + `cn()` for variant composition
- `Badge` uses custom semantic variants (`success`, `warning`, `danger`, `primary`) — **not** standard shadcn defaults
- `Button` defaults `type="button"` unless `type="submit"` is explicitly passed — prevents accidental form submission
- All components are named exports (no default exports)
- No Radix UI dependency except `tabs.tsx` — others are plain HTML elements

## ADDING/MODIFYING

- Add new variants to existing `cva` calls; never add inline `className` logic inside the component body
- New components: follow the `cva` + `cn()` + named export pattern
- Do NOT install `shadcn/ui` CLI — it will overwrite customizations
