# Phase 4b: Popup UI

## Files

### `src/popup/index.html`
```html
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>X Heimdall</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="./index.tsx"></script>
  </body>
</html>
```
- Width controlled by CSS in popup.tsx (420px)

### `src/popup/index.tsx`
```tsx
import { createRoot } from 'react-dom/client'
import { Popup } from './popup'

createRoot(document.getElementById('root')!).render(<Popup />)
```

---

## `src/popup/popup.tsx` — Main UI Component

### State

```ts
const [state, setState] = useState<ScanState>(defaultScanState)
const [selected, setSelected] = useState<Set<string>>(new Set())
const [unfollowingIds, setUnfollowingIds] = useState<Set<string>>(new Set())
const [search, setSearch] = useState('')
const [bulkRunning, setBulkRunning] = useState(false)
const [xTabFound, setXTabFound] = useState(true)
```

### Lifecycle

**On mount:**
1. Check if x.com tab exists → `chrome.tabs.query({ url: 'https://x.com/*' })`
2. Load persisted state → `chrome.runtime.sendMessage({ type: 'GET_STATE' })`

**Message listener (stays active while popup open):**
```ts
chrome.runtime.onMessage.addListener((msg: MessageFromContent) => {
  switch (msg.type) {
    case 'SCAN_PROGRESS':
      setState(prev => ({
        ...prev,
        status: 'scanning',
        scannedCount: msg.scannedCount,
        totalCount: msg.totalCount,
        following: msg.users,
        notFollowingBack: msg.users.filter(u => !u.followsYouBack),
      }))
      break
    case 'SCAN_DONE':
      setState(prev => ({
        ...prev,
        status: 'done',
        following: msg.users,
        notFollowingBack: msg.users.filter(u => !u.followsYouBack),
        scannedCount: msg.users.length,
        totalCount: msg.users.length,
        lastScanAt: new Date().toISOString(),
      }))
      break
    case 'SCAN_ERROR':
      setState(prev => ({ ...prev, status: 'error', error: msg.error }))
      break
    case 'UNFOLLOW_SUCCESS':
      setUnfollowingIds(prev => { const next = new Set(prev); next.delete(msg.userId); return next })
      setState(prev => ({
        ...prev,
        notFollowingBack: prev.notFollowingBack.filter(u => u.id !== msg.userId),
        following: prev.following.filter(u => u.id !== msg.userId),
      }))
      break
    case 'UNFOLLOW_ERROR':
      setUnfollowingIds(prev => { const next = new Set(prev); next.delete(msg.userId); return next })
      break
  }
})
```

### UI Structure (inline styles, X design language)

```
Container (420px wide, max-height 600px, overflow-y auto)
│
├── Header
│   ├── "X Heimdall" title (bold, 18px)
│   └── Last scan: relative time or "Never"
│
├── ScanControl
│   ├── if !xTabFound → warning: "Open x.com to scan"
│   ├── if idle/done → Button "Start Scan" / "Re-scan" (blue, full width)
│   ├── if scanning → ProgressBar (scannedCount / totalCount)
│   │                  + Button "Stop" (red outline)
│   └── if error → error message (red text) + "Retry" button
│
├── Toolbar (visible when status === 'done')
│   ├── Stats row: "Following: {N} · Not following back: {N}" 
│   ├── Search input (filter by username/displayName)
│   └── Actions row:
│       ├── Checkbox "Select All"
│       ├── Button "Export CSV" (outline)
│       └── Button "Unfollow ({selected.size})" (red, disabled if none selected)
│
├── UserList (scrollable)
│   └── UserCard × N (filtered by search)
│       ├── Checkbox (toggles selection)
│       ├── Avatar (32px circle)
│       ├── Info: displayName (bold) + @username (gray) + followers (small)
│       └── Actions:
│           ├── "View" link → opens x.com/{username} in new tab
│           └── "Unfollow" button (red text, shows spinner if unfollowing)
│
└── Footer
    └── "Data stored locally · No external servers" (gray, 11px)
```

### Styling Approach
- All inline styles via `style` prop (no CSS files)
- X design language colors:
  - Background: `#000000`
  - Card background: `#16181C`
  - Primary text: `#E7E9EA`
  - Secondary text: `#71767B`
  - Accent blue: `#1D9BF0`
  - Danger red: `#F4212E`
  - Border: `#2F3336`
  - Hover: `#1E2025`
- Font: `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`
- Border radius: 9999px for buttons (pill shape), 12px for cards

### Action Handlers

**startScan:**
```ts
setState(prev => ({ ...prev, status: 'scanning', scannedCount: 0, error: undefined }))
chrome.runtime.sendMessage({ type: 'START_SCAN' })
```

**stopScan:**
```ts
chrome.runtime.sendMessage({ type: 'STOP_SCAN' })
```

**unfollowUser(userId, username):**
```ts
setUnfollowingIds(prev => new Set(prev).add(userId))
chrome.runtime.sendMessage({ type: 'UNFOLLOW_USER', userId, username })
```

**bulkUnfollow:**
```ts
setBulkRunning(true)
const ids = Array.from(selected)
chrome.runtime.sendMessage({ type: 'UNFOLLOW_BULK', userIds: ids })
// Individual UNFOLLOW_SUCCESS messages will update state progressively
```

**exportCSV:**
```ts
const users = selected.size > 0
  ? state.notFollowingBack.filter(u => selected.has(u.id))
  : state.notFollowingBack
exportCSV(users)
```

**selectAll / deselectAll:**
```ts
if (selected.size === filtered.length) {
  setSelected(new Set())
} else {
  setSelected(new Set(filtered.map(u => u.id)))
}
```
