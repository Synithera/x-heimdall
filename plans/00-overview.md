# X Heimdall — Implementation Overview

## What is X Heimdall?
A Chrome extension (Manifest V3) that detects X/Twitter users you follow who don't follow you back. Allows bulk unfollow and CSV export. All data stored locally — no external servers.

## Implementation Order

| Phase | File | Description |
|-------|------|-------------|
| 1 | `package.json` | Dependencies and scripts |
| 1 | `tsconfig.json` + `tsconfig.node.json` | TypeScript config |
| 1 | `manifest.config.ts` | Chrome extension manifest (CRXJS style) |
| 1 | `vite.config.ts` | Build config |
| 2 | `src/types.ts` | Shared types |
| 3 | `src/background/index.ts` | Service worker relay |
| 3 | `src/content/index.tsx` | Core scan + unfollow logic |
| 4 | `src/utils/export.ts` | CSV export helper |
| 4 | `src/popup/index.html` | Popup HTML shell |
| 4 | `src/popup/index.tsx` | React mount |
| 4 | `src/popup/popup.tsx` | Full popup UI |
| 5 | `icons/*` | Extension icons |

## Architecture

```
[Popup UI] ←→ [Background Service Worker] ←→ [Content Script on x.com]
                                                    ↓
                                            X GraphQL API (Following)
                                            X REST API (Unfollow)
```

## Key Technical Decisions

1. **CRXJS with `manifest.config.ts`** — TypeScript manifest with `defineManifest` for type safety, avoids JSON import issues
2. **Dynamic queryId extraction** — X rotates GraphQL queryIds every 2-4 weeks; hardcode known values with fallback
3. **`followed_by` field** — Available in `legacy` object of GraphQL response; fallback to `/friendships/lookup.json` if needed
4. **Rate limiting** — 1000ms delay between scan pages, 800ms between unfollows
5. **Bearer token** — Public hardcoded token from X web app (no OAuth needed)
