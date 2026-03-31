# Phase 5: Verification & Testing

## Build Verification

```bash
npm install
npm run dev       # Should start Vite dev server on port 5173
npm run build     # Should produce dist/ directory with no errors
```

## Manual Testing Checklist

### Setup
- [ ] Load `dist/` folder in `chrome://extensions` (Developer mode ON)
- [ ] Extension icon appears in toolbar
- [ ] Open x.com and log in

### Scan
- [ ] Click extension icon → popup opens (420px wide, dark theme)
- [ ] If no x.com tab → shows warning message
- [ ] Click "Start Scan" → progress bar animates
- [ ] Scanned count updates in realtime
- [ ] Scan completes → shows following count + not-following-back count
- [ ] Click "Stop" during scan → scan halts

### Results
- [ ] User cards show avatar, name, @username, follower count
- [ ] Search input filters users by name/username
- [ ] "View" opens user profile in new tab

### Selection & Export
- [ ] Checkboxes toggle individual selection
- [ ] "Select All" selects/deselects all visible users
- [ ] "Export CSV" downloads file with correct columns
- [ ] Export respects selection (selected only vs all)

### Unfollow
- [ ] Individual "Unfollow" button works, user removed from list
- [ ] Bulk "Unfollow (N)" processes selected users with delay
- [ ] Spinner shows on each user card during unfollow

### Persistence
- [ ] Close and reopen popup → last scan results still visible
- [ ] `lastScanAt` timestamp shows correctly

### Error Handling
- [ ] If logged out of X → shows "Please log in" error
- [ ] If rate limited → shows rate limit message

## Known Limitations
- GraphQL queryIds may need updating if X rotates them
- Feature flags object may need updating periodically
- Rate limit: ~15 requests per 15-min window per endpoint
