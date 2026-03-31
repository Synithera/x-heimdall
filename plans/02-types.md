# Phase 2: Shared Types — `src/types.ts`

All types used across popup, content script, and background worker.

```ts
// ── User Model ──

export interface XUser {
  id: string
  username: string
  displayName: string
  avatarUrl: string
  followersCount: number
  followingCount: number
  verified: boolean
  followsYouBack: boolean
}

// ── Scan State ──

export type ScanStatus = 'idle' | 'scanning' | 'done' | 'error'

export interface ScanState {
  status: ScanStatus
  following: XUser[]
  notFollowingBack: XUser[]
  scannedCount: number
  totalCount: number
  error?: string
  lastScanAt?: string           // ISO string
}

// ── Messages: Popup → Content Script (via Background) ──

export type MessageToContent =
  | { type: 'START_SCAN' }
  | { type: 'STOP_SCAN' }
  | { type: 'UNFOLLOW_USER'; userId: string; username: string }
  | { type: 'UNFOLLOW_BULK'; userIds: string[] }
  | { type: 'GET_STATE' }

// ── Messages: Content Script → Popup ──

export type MessageFromContent =
  | { type: 'SCAN_PROGRESS'; scannedCount: number; totalCount: number; users: XUser[] }
  | { type: 'SCAN_DONE'; users: XUser[] }
  | { type: 'SCAN_ERROR'; error: string }
  | { type: 'UNFOLLOW_SUCCESS'; userId: string }
  | { type: 'UNFOLLOW_ERROR'; userId: string; error: string }
  | { type: 'STATE'; state: ScanState }
```

## Notes
- `XUser.followsYouBack` is derived from `legacy.followed_by` in X GraphQL response
- `ScanState` is persisted to `chrome.storage.local` so state survives popup close/reopen
- Message types are discriminated unions — switch on `type` field
