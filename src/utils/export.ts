import type { XUser } from '../types'

export function exportCSV(users: XUser[], filename = 'x-heimdall-export.csv') {
  const header = 'Username,Display Name,Followers,Following,Verified,Profile URL'
  const rows = users.map(u => [
    u.username || u.id,
    `"${(u.displayName || '').replace(/"/g, '""')}"`,
    u.followersCount,
    u.followingCount,
    u.verified ? 'Yes' : 'No',
    `https://x.com/${u.username || u.id}`,
  ].join(','))

  const csv = [header, ...rows].join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)

  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export function formatNumber(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M'
  if (n >= 1_000) return (n / 1_000).toFixed(1) + 'K'
  return n.toString()
}
