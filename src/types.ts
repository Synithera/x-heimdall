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

export interface ScanProgress {
  status: ScanStatus
  scannedCount: number
  totalCount: number
}

export interface ScanState {
  status: ScanStatus
  following: XUser[]
  notFollowingBack: XUser[]
  scannedCount: number
  totalCount: number
  error?: string
  lastScanAt?: string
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
