# X Heimdall — Project Plan

## Tech Stack

- **React + Vite + CRXJS** (hot reload khi dev)
- **TypeScript**
- **Manifest V3**
- No external UI library, styled inline theo X design language

---

## Project Structure

```
x-heimdall/
│
├── manifest.json
├── vite.config.ts
├── package.json
│
├── icons/
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
│
└── src/
    ├── types.ts
    │
    ├── popup/
    │   ├── index.html
    │   ├── index.tsx
    │   └── popup.tsx
    │
    ├── content/
    │   └── index.tsx
    │
    ├── background/
    │   └── index.ts
    │
    └── utils/
        └── export.ts
```

---

## File Responsibilities

| File | Vai trò |
|------|---------|
| `manifest.json` | Extension config, permissions, khai báo popup/content/background |
| `vite.config.ts` | Vite + CRXJS plugin, HMR port 5173 |
| `src/types.ts` | Shared TypeScript types dùng chung toàn project |
| `src/popup/index.html` | HTML shell cho popup (width: 420px) |
| `src/popup/index.tsx` | React root mount |
| `src/popup/popup.tsx` | Toàn bộ UI: scan control, user list, bulk actions, export |
| `src/content/index.tsx` | Core logic chạy trên x.com tab |
| `src/background/index.ts` | Service worker relay message popup ↔ content script |
| `src/utils/export.ts` | Export CSV + format number helper |

---

## Data Flow

```
Popup
  → sendMessage(START_SCAN)
    → Background service worker
      → tabs.sendMessage → Content script (x.com tab)
          → fetch X GraphQL API /Following  (paginate 200/page)
          → detect followsYouBack per user
          → sendMessage SCAN_PROGRESS  ← realtime update popup
          → sendMessage SCAN_DONE
        ← Popup onMessage listener → update React state
```

---

## Types (`src/types.ts`)

```ts
interface XUser {
  id: string
  username: string
  displayName: string
  avatarUrl: string
  followersCount: number
  followingCount: number
  verified: boolean
  followsYouBack: boolean       // key field
}

type ScanStatus = 'idle' | 'scanning' | 'done' | 'error'

interface ScanState {
  status: ScanStatus
  following: XUser[]
  notFollowingBack: XUser[]
  scannedCount: number
  totalCount: number
  error?: string
  lastScanAt?: string
}

// Popup → Content
type MessageType =
  | { type: 'START_SCAN' }
  | { type: 'STOP_SCAN' }
  | { type: 'UNFOLLOW_USER'; userId: string; username: string }
  | { type: 'UNFOLLOW_BULK'; userIds: string[] }
  | { type: 'GET_STATE' }

// Content → Popup
type ContentResponse =
  | { type: 'SCAN_PROGRESS'; scannedCount: number; totalCount: number; users: XUser[] }
  | { type: 'SCAN_DONE'; users: XUser[] }
  | { type: 'SCAN_ERROR'; error: string }
  | { type: 'UNFOLLOW_SUCCESS'; userId: string }
  | { type: 'UNFOLLOW_ERROR'; userId: string; error: string }
  | { type: 'STATE'; state: ScanState }
```

---

## Content Script Logic (`src/content/index.tsx`)

### Auth
- Lấy `ct0` cookie → dùng làm `x-csrf-token` header
- Lấy `twid` cookie → parse user ID (`u=123456789`)
- Bearer token: public token của X web app (không cần OAuth riêng)

### Scan flow
```
getLoggedInUserId()
  → fetchFollowingPage(userId, cursor?)   // loop paginate
      → GET /i/api/graphql/.../Following
      → parse users + followsYouBack field
      → delay 1000ms giữa các page
  → filter notFollowingBack
  → chrome.storage.local.set(scanState)
  → sendMessage SCAN_DONE
```

### Unfollow
```
POST /i/api/1.1/friendships/destroy.json
  body: { user_id }
  → delay 800ms giữa mỗi lần (rate limit safe)
```

---

## Popup UI (`src/popup/popup.tsx`)

### Components

```
<Popup>
  ├── Header (X Heimdall + last scan time)
  ├── ScanControl
  │     ├── Button "Start Scan" / "Re-scan"
  │     ├── ProgressBar (realtime)
  │     └── Button "Stop"
  ├── Toolbar (khi có kết quả)
  │     ├── Stats: Following count / Not following back count
  │     ├── Search input
  │     └── Bulk actions: Select All | Export CSV | Unfollow (N)
  ├── UserList
  │     └── <UserCard> × N
  │           ├── Checkbox
  │           ├── Avatar + Display name + @username + follower count
  │           └── Button: View | Unfollow
  └── Footer ("Data stored locally · No external servers")
```

### State
```ts
state: ScanState            // từ content script
selected: Set<string>       // user ids đang được chọn
unfollowingIds: Set<string> // đang trong quá trình unfollow
search: string              // filter text
bulkRunning: boolean
xTabFound: boolean          // check x.com có đang mở không
```

---

## Export (`src/utils/export.ts`)

CSV columns:
```
Username | Display Name | Followers | Following | Verified | Profile URL
```

- Export all nếu không select gì
- Export selected nếu có checkbox được chọn
- Tạo Blob → download trực tiếp từ popup

---

## Features

| Feature | Status |
|---------|--------|
| Detect not-following-back | ✅ |
| Realtime progress bar khi scan | ✅ |
| Stop scan giữa chừng | ✅ |
| Search/filter danh sách | ✅ |
| Unfollow từng người | ✅ |
| Bulk unfollow (có rate limit delay) | ✅ |
| Export CSV (all hoặc selected) | ✅ |
| Persist state qua chrome.storage.local | ✅ |
| Whitelist | ❌ (chưa có, có thể thêm sau) |

---

## Dev Setup

```bash
npm install
npm run dev
# → Load folder dist/ vào chrome://extensions (Developer mode)
# → Hot reload tự động khi save
```

```bash
npm run build
# → Build production vào dist/
```

---

## Permissions Used

| Permission | Lý do |
|------------|-------|
| `storage` | Lưu scan state locally |
| `tabs` | Tìm tab x.com đang mở |
| `host_permissions: x.com/*` | Content script + fetch X API |

> Không có `identity`, không có external server, không collect data.
