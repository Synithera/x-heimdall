# Progress

## Completed
- [x] Research X internal GraphQL API for Following endpoint
- [x] Research authentication mechanism (bearer token, ct0, auth_token)
- [x] Research unfollow endpoint (friendships/destroy)
- [x] Research cursor pagination pattern
- [x] Document findings in techContext.md
- [x] Project setup (package.json, tsconfig, vite.config, manifest.config)
- [x] Shared types (src/types.ts)
- [x] Background service worker (src/background/index.ts)
- [x] Content script with scan/unfollow logic (src/content/index.tsx)
- [x] CSV export utility (src/utils/export.ts)
- [x] Popup UI (src/popup/index.html, index.tsx, popup.tsx)
- [x] Placeholder icons (icons/icon16.png, icon48.png, icon128.png)
- [x] Build verification — tsc + vite build clean

## Not Started
- [ ] Manual testing in Chrome with live x.com session
- [ ] Verify followed_by field in live GraphQL response
- [ ] Update queryIds if rotated
