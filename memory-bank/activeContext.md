# Active Context

## Current Focus
Extension fully built and compiling. Ready for manual testing by loading `dist/` in Chrome.

## Recent Decisions
- Used CRXJS v2 with Vite 6 for Chrome extension bundling
- All inline styles (no CSS files) matching X dark design language
- Hardcoded known GraphQL queryIds with session-level caching of working one
- Content script handles all API communication (same-origin to x.com)
- Background script is a simple message relay between popup and content script

## Completed
- All project scaffolding (package.json, tsconfig, vite, manifest)
- Shared types (src/types.ts)
- Background service worker (src/background/index.ts)
- Content script with scan + unfollow logic (src/content/index.tsx)
- CSV export utility (src/utils/export.ts)
- Full popup UI with React (src/popup/)
- Placeholder icons generated
- Build verified — `npm run build` produces clean `dist/` output

## Next Steps
- Load `dist/` in Chrome (chrome://extensions, Developer mode)
- Manual testing on x.com with a logged-in account
- Verify `followed_by` field is present in GraphQL response
- Update queryIds if current ones have rotated
