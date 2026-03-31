import { useState, useEffect, useCallback } from 'react'
import type { ScanState, ScanProgress, MessageFromContent, XUser } from '../types'
import { exportCSV, formatNumber } from '../utils/export'

const defaultScanState: ScanState = {
  status: 'idle',
  following: [],
  notFollowingBack: [],
  scannedCount: 0,
  totalCount: 0,
}

export function Popup() {
  const [state, setState] = useState<ScanState>(defaultScanState)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [unfollowingIds, setUnfollowingIds] = useState<Set<string>>(new Set())
  const [search, setSearch] = useState('')
  const [bulkRunning, setBulkRunning] = useState(false)
  const [xTabFound, setXTabFound] = useState(true)

  useEffect(() => {
    // Check if x.com tab exists
    chrome.tabs.query({ url: 'https://x.com/*' }, (tabs) => {
      setXTabFound(tabs.length > 0)
    })

    // Load persisted state directly from storage
    chrome.storage.local.get(['scanState', 'scanProgress'], (result) => {
      if (result.scanState) {
        const s = result.scanState as ScanState
        s.following = Array.isArray(s.following) ? s.following : []
        s.notFollowingBack = Array.isArray(s.notFollowingBack) ? s.notFollowingBack : []
        setState(s)
      }
      if (result.scanProgress?.status === 'scanning') {
        setState(prev => ({
          ...prev,
          status: 'scanning',
          scannedCount: result.scanProgress.scannedCount,
          totalCount: result.scanProgress.totalCount,
        }))
      }
    })

    // Listen for storage changes (primary channel for scan state)
    const storageListener = (
      changes: { [key: string]: chrome.storage.StorageChange },
      area: string,
    ) => {
      if (area !== 'local') return

      if (changes.scanState) {
        const newState = changes.scanState.newValue as ScanState | undefined
        if (newState) {
          newState.following = Array.isArray(newState.following) ? newState.following : []
          newState.notFollowingBack = Array.isArray(newState.notFollowingBack) ? newState.notFollowingBack : []
          setState(newState)
        }
      } else if (changes.scanProgress) {
        const progress = changes.scanProgress.newValue as ScanProgress | undefined
        if (progress) {
          setState(prev => ({
            ...prev,
            status: progress.status,
            scannedCount: progress.scannedCount,
            totalCount: progress.totalCount,
          }))
        }
      }
    }
    chrome.storage.onChanged.addListener(storageListener)

    // Listen for messages (only unfollow results — scan state is handled by storage)
    const listener = (msg: MessageFromContent) => {
      switch (msg.type) {
        case 'UNFOLLOW_SUCCESS':
          setUnfollowingIds(prev => {
            const next = new Set(prev)
            next.delete(msg.userId)
            if (next.size === 0) setBulkRunning(false)
            return next
          })
          setState(prev => ({
            ...prev,
            notFollowingBack: prev.notFollowingBack.filter(u => u.id !== msg.userId),
            following: prev.following.filter(u => u.id !== msg.userId),
          }))
          setSelected(prev => { const next = new Set(prev); next.delete(msg.userId); return next })
          break
        case 'UNFOLLOW_ERROR':
          setUnfollowingIds(prev => {
            const next = new Set(prev)
            next.delete(msg.userId)
            if (next.size === 0) setBulkRunning(false)
            return next
          })
          break
      }
    }
    chrome.runtime.onMessage.addListener(listener)

    return () => {
      chrome.runtime.onMessage.removeListener(listener)
      chrome.storage.onChanged.removeListener(storageListener)
    }
  }, [])

  const filtered = (state.notFollowingBack || []).filter(u =>
    (u.username || '').toLowerCase().includes(search.toLowerCase()) ||
    (u.displayName || '').toLowerCase().includes(search.toLowerCase())
  )

  const startScan = useCallback(() => {
    setState(prev => ({ ...prev, status: 'scanning', scannedCount: 0, error: undefined }))
    chrome.runtime.sendMessage({ type: 'START_SCAN' })
  }, [])

  const stopScan = useCallback(() => {
    chrome.runtime.sendMessage({ type: 'STOP_SCAN' })
  }, [])

  const handleUnfollow = useCallback((userId: string, username: string) => {
    setUnfollowingIds(prev => new Set(prev).add(userId))
    chrome.runtime.sendMessage({ type: 'UNFOLLOW_USER', userId, username })
  }, [])

  const handleBulkUnfollow = useCallback(() => {
    const ids = Array.from(selected)
    setBulkRunning(true)
    ids.forEach(id => setUnfollowingIds(prev => new Set(prev).add(id)))
    chrome.runtime.sendMessage({ type: 'UNFOLLOW_BULK', userIds: ids })
  }, [selected])

  const handleExport = useCallback(() => {
    const users = selected.size > 0
      ? state.notFollowingBack.filter(u => selected.has(u.id))
      : state.notFollowingBack
    exportCSV(users)
  }, [selected, state.notFollowingBack])

  const toggleSelectAll = useCallback(() => {
    if (selected.size === filtered.length) {
      setSelected(new Set())
    } else {
      setSelected(new Set(filtered.map(u => u.id)))
    }
  }, [selected.size, filtered])

  const toggleSelect = useCallback((userId: string) => {
    setSelected(prev => {
      const next = new Set(prev)
      if (next.has(userId)) next.delete(userId)
      else next.add(userId)
      return next
    })
  }, [])

  const timeAgo = (iso: string) => {
    const diff = Date.now() - new Date(iso).getTime()
    const mins = Math.floor(diff / 60000)
    if (mins < 1) return 'just now'
    if (mins < 60) return `${mins}m ago`
    const hours = Math.floor(mins / 60)
    if (hours < 24) return `${hours}h ago`
    return `${Math.floor(hours / 24)}d ago`
  }

  const progressPct = state.totalCount > 0
    ? Math.round((state.scannedCount / state.totalCount) * 100)
    : 0

  // ── Styles ──
  const font = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
  const colors = {
    bg: '#000000',
    card: '#16181C',
    text: '#E7E9EA',
    textSecondary: '#71767B',
    accent: '#1D9BF0',
    danger: '#F4212E',
    border: '#2F3336',
    hover: '#1E2025',
  }

  return (
    <div style={{
      width: 420,
      maxHeight: 600,
      overflowY: 'auto',
      backgroundColor: colors.bg,
      color: colors.text,
      fontFamily: font,
      fontSize: 14,
    }}>
      {/* Header */}
      <div style={{
        padding: '16px 16px 12px',
        borderBottom: `1px solid ${colors.border}`,
      }}>
        <div style={{ fontSize: 18, fontWeight: 700 }}>X Heimdall</div>
        <div style={{ fontSize: 12, color: colors.textSecondary, marginTop: 4 }}>
          Last scan: {state.lastScanAt ? timeAgo(state.lastScanAt) : 'Never'}
        </div>
      </div>

      {/* Scan Control */}
      <div style={{ padding: 16 }}>
        {!xTabFound && (
          <div style={{
            padding: '10px 12px',
            backgroundColor: '#2D1810',
            borderRadius: 8,
            color: '#FFA066',
            fontSize: 13,
            marginBottom: 12,
          }}>
            Open x.com in a tab to start scanning.
          </div>
        )}

        {(state.status === 'idle' || state.status === 'done') && (
          <button
            onClick={startScan}
            disabled={!xTabFound}
            style={{
              width: '100%',
              padding: '10px 0',
              backgroundColor: xTabFound ? colors.accent : colors.border,
              color: '#fff',
              border: 'none',
              borderRadius: 9999,
              fontSize: 15,
              fontWeight: 700,
              cursor: xTabFound ? 'pointer' : 'not-allowed',
              fontFamily: font,
            }}
          >
            {state.status === 'done' ? 'Re-scan' : 'Start Scan'}
          </button>
        )}

        {state.status === 'scanning' && (
          <div>
            <div style={{
              height: 6,
              backgroundColor: colors.border,
              borderRadius: 3,
              overflow: 'hidden',
              marginBottom: 8,
            }}>
              <div style={{
                width: `${progressPct}%`,
                height: '100%',
                backgroundColor: colors.accent,
                borderRadius: 3,
                transition: 'width 0.3s',
              }} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 13, color: colors.textSecondary }}>
                Scanning... {state.scannedCount} / {state.totalCount || '?'}
              </span>
              <button
                onClick={stopScan}
                style={{
                  padding: '6px 16px',
                  backgroundColor: 'transparent',
                  color: colors.danger,
                  border: `1px solid ${colors.danger}`,
                  borderRadius: 9999,
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: 'pointer',
                  fontFamily: font,
                }}
              >
                Stop
              </button>
            </div>
          </div>
        )}

        {state.status === 'error' && (
          <div>
            <div style={{ color: colors.danger, fontSize: 13, marginBottom: 8 }}>
              {state.error || 'An unknown error occurred.'}
            </div>
            <button
              onClick={startScan}
              style={{
                padding: '8px 20px',
                backgroundColor: colors.accent,
                color: '#fff',
                border: 'none',
                borderRadius: 9999,
                fontSize: 14,
                fontWeight: 600,
                cursor: 'pointer',
                fontFamily: font,
              }}
            >
              Retry
            </button>
          </div>
        )}
      </div>

      {/* Toolbar */}
      {state.status === 'done' && (
        <div style={{
          padding: '0 16px 12px',
          borderBottom: `1px solid ${colors.border}`,
        }}>
          <div style={{ fontSize: 13, color: colors.textSecondary, marginBottom: 10 }}>
            Following: {formatNumber(state.following.length)} · Not following back: {formatNumber(state.notFollowingBack.length)}
          </div>

          <input
            type="text"
            placeholder="Search users..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{
              width: '100%',
              padding: '8px 12px',
              backgroundColor: colors.card,
              color: colors.text,
              border: `1px solid ${colors.border}`,
              borderRadius: 9999,
              fontSize: 13,
              outline: 'none',
              boxSizing: 'border-box',
              fontFamily: font,
            }}
          />

          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            marginTop: 10,
          }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 13, cursor: 'pointer', color: colors.textSecondary }}>
              <input
                type="checkbox"
                checked={filtered.length > 0 && selected.size === filtered.length}
                onChange={toggleSelectAll}
                style={{ accentColor: colors.accent }}
              />
              Select All
            </label>
            <div style={{ flex: 1 }} />
            <button
              onClick={handleExport}
              style={{
                padding: '6px 14px',
                backgroundColor: 'transparent',
                color: colors.text,
                border: `1px solid ${colors.border}`,
                borderRadius: 9999,
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
                fontFamily: font,
              }}
            >
              Export CSV
            </button>
            <button
              onClick={handleBulkUnfollow}
              disabled={selected.size === 0 || bulkRunning}
              style={{
                padding: '6px 14px',
                backgroundColor: selected.size > 0 ? colors.danger : colors.border,
                color: '#fff',
                border: 'none',
                borderRadius: 9999,
                fontSize: 12,
                fontWeight: 600,
                cursor: selected.size > 0 ? 'pointer' : 'not-allowed',
                fontFamily: font,
              }}
            >
              Unfollow ({selected.size})
            </button>
          </div>
        </div>
      )}

      {/* User List */}
      {state.status === 'done' && (
        <div>
          {filtered.map(user => (
            <UserCard
              key={user.id}
              user={user}
              selected={selected.has(user.id)}
              unfollowing={unfollowingIds.has(user.id)}
              onToggleSelect={() => toggleSelect(user.id)}
              onUnfollow={() => handleUnfollow(user.id, user.username)}
              colors={colors}
              font={font}
            />
          ))}
          {filtered.length === 0 && (
            <div style={{ padding: 24, textAlign: 'center', color: colors.textSecondary, fontSize: 13 }}>
              {search ? 'No users match your search.' : 'Everyone follows you back!'}
            </div>
          )}
        </div>
      )}

      {/* Footer */}
      <div style={{
        padding: '12px 16px',
        textAlign: 'center',
        color: colors.textSecondary,
        fontSize: 11,
        borderTop: `1px solid ${colors.border}`,
      }}>
        Data stored locally · No external servers · <a href="https://x.com/nanacmg47" target="_blank" rel="noopener noreferrer" style={{ color: colors.textSecondary }}>Contact</a>
      </div>
    </div>
  )
}

// ── UserCard Component ──

function UserCard({ user, selected, unfollowing, onToggleSelect, onUnfollow, colors, font }: {
  user: XUser
  selected: boolean
  unfollowing: boolean
  onToggleSelect: () => void
  onUnfollow: () => void
  colors: Record<string, string>
  font: string
}) {
  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      padding: '10px 16px',
      gap: 10,
      borderBottom: `1px solid ${colors.border}`,
    }}>
      <input
        type="checkbox"
        checked={selected}
        onChange={onToggleSelect}
        style={{ accentColor: colors.accent, flexShrink: 0 }}
      />
      <img
        src={user.avatarUrl}
        alt=""
        style={{ width: 32, height: 32, borderRadius: '50%', flexShrink: 0 }}
      />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 700, fontSize: 14, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {user.displayName || user.username || user.id}
        </div>
        <div style={{ color: colors.textSecondary, fontSize: 13 }}>
          @{user.username || user.id}
        </div>
        <div style={{ color: colors.textSecondary, fontSize: 11 }}>
          {formatNumber(user.followersCount)} followers
        </div>
      </div>
      <a
        href={`https://x.com/${user.username || user.id}`}
        target="_blank"
        rel="noopener noreferrer"
        style={{
          color: colors.textSecondary,
          fontSize: 12,
          textDecoration: 'none',
          flexShrink: 0,
        }}
      >
        View
      </a>
      <button
        onClick={onUnfollow}
        disabled={unfollowing}
        style={{
          padding: '4px 12px',
          backgroundColor: 'transparent',
          color: unfollowing ? colors.textSecondary : colors.danger,
          border: `1px solid ${unfollowing ? colors.border : colors.danger}`,
          borderRadius: 9999,
          fontSize: 12,
          fontWeight: 600,
          cursor: unfollowing ? 'not-allowed' : 'pointer',
          flexShrink: 0,
          fontFamily: font,
        }}
      >
        {unfollowing ? '...' : 'Unfollow'}
      </button>
    </div>
  )
}
