# Phase 3b: Content Script — `src/content/index.tsx`

The most complex file. Runs on x.com pages, handles scanning and unfollowing.

---

## Constants

```ts
const BEARER_TOKEN = 'AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA'

// Known queryIds — these rotate every 2-4 weeks
const FOLLOWING_QUERY_IDS = [
  'ntIPnH1WMBKW--4Tn1q71A',
  'wjvx62Hye2dGVvnvVco0xA',
  'C1qZ6bs-L3oc_TKSZyxkXQ',
]

const GRAPHQL_FEATURES = {
  rweb_tipjar_consumption_enabled: true,
  responsive_web_graphql_exclude_directive_enabled: true,
  verified_phone_label_enabled: false,
  creator_subscriptions_tweet_preview_api_enabled: true,
  responsive_web_graphql_timeline_navigation_enabled: true,
  responsive_web_graphql_skip_user_profile_image_extensions_enabled: false,
  communities_web_enable_tweet_community_results_fetch: true,
  c9s_tweet_anatomy_moderator_badge_enabled: true,
  articles_preview_enabled: true,
  responsive_web_edit_tweet_api_enabled: true,
  graphql_is_translatable_rweb_tweet_is_translatable_enabled: true,
  view_counts_everywhere_api_enabled: true,
  longform_notetweets_consumption_enabled: true,
  responsive_web_twitter_article_tweet_consumption_enabled: true,
  tweet_awards_web_tipping_enabled: false,
  creator_subscriptions_quote_tweet_preview_enabled: false,
  freedom_of_speech_not_reach_fetch_enabled: true,
  standardized_nudges_misinfo: true,
  tweet_with_visibility_results_prefer_gql_limited_actions_policy_enabled: true,
  rweb_video_timestamps_enabled: true,
  longform_notetweets_rich_text_read_enabled: true,
  longform_notetweets_inline_media_enabled: true,
  responsive_web_enhance_cards_enabled: false,
}

const SCAN_PAGE_DELAY = 1000   // ms between pagination requests
const UNFOLLOW_DELAY = 800     // ms between unfollow requests
const PAGE_SIZE = 20           // users per GraphQL page
```

---

## Helper Functions

### getCookie(name: string): string | null
Extract cookie value from `document.cookie`.

### getCSRFToken(): string
Return `ct0` cookie value. Throw if not found.

### getLoggedInUserId(): string
Parse `twid` cookie: `u%3D<USER_ID>`. Throw if not found.

### getHeaders(): HeadersInit
```ts
{
  'Authorization': `Bearer ${BEARER_TOKEN}`,
  'x-csrf-token': getCSRFToken(),
  'x-twitter-auth-type': 'OAuth2Session',
  'x-twitter-active-user': 'yes',
  'Content-Type': 'application/json',
}
```

---

## Core: fetchFollowingPage(userId, cursor?)

```
GET https://x.com/i/api/graphql/{queryId}/Following
  ?variables={"userId":"...","count":20,"cursor":"..."}
  &features={...}
```

### Response Parsing
Path: `data.user.result.timeline.timeline.instructions`

Find instruction with type `TimelineAddEntries`. Iterate `entries`:
- **User entries** (entryId starts with `user-`):
  - User data at: `entry.content.itemContent.user_results.result`
  - Extract from `legacy` object:
    - `screen_name` → username
    - `name` → displayName
    - `profile_image_url_https` → avatarUrl
    - `followers_count` → followersCount
    - `friends_count` → followingCount
    - `verified` or check `is_blue_verified` → verified
    - **`followed_by`** → followsYouBack (KEY FIELD)
  - User ID from `rest_id`

- **Cursor entries** (entryId starts with `cursor-bottom-`):
  - Next cursor at: `entry.content.value`
  - Pagination done when cursor starts with `"0|"` or no user entries returned

### QueryId Fallback
Try each queryId in `FOLLOWING_QUERY_IDS` array. If 400/404 error, try next one. Cache working queryId for session.

---

## Core: scanFollowing()

```
let allUsers: XUser[] = []
let cursor: string | undefined
let stopped = false

while (!stopped) {
  const { users, nextCursor } = await fetchFollowingPage(userId, cursor)
  allUsers.push(...users)
  
  // Send progress to popup
  chrome.runtime.sendMessage({
    type: 'SCAN_PROGRESS',
    scannedCount: allUsers.length,
    totalCount: estimatedTotal,  // from user's friends_count
    users: allUsers,
  })
  
  if (!nextCursor) break
  cursor = nextCursor
  await delay(SCAN_PAGE_DELAY)
}

const notFollowingBack = allUsers.filter(u => !u.followsYouBack)

// Persist to storage
const scanState: ScanState = {
  status: 'done',
  following: allUsers,
  notFollowingBack,
  scannedCount: allUsers.length,
  totalCount: allUsers.length,
  lastScanAt: new Date().toISOString(),
}
chrome.storage.local.set({ scanState })

// Notify popup
chrome.runtime.sendMessage({ type: 'SCAN_DONE', users: allUsers })
```

---

## Core: unfollowUser(userId)

```
POST https://x.com/i/api/1.1/friendships/destroy.json
Content-Type: application/x-www-form-urlencoded
Body: user_id=TARGET_ID
Headers: same bearer + csrf
```

On success → `chrome.runtime.sendMessage({ type: 'UNFOLLOW_SUCCESS', userId })`
On error → `chrome.runtime.sendMessage({ type: 'UNFOLLOW_ERROR', userId, error })`

---

## Core: bulkUnfollow(userIds)

Loop through userIds, call `unfollowUser()` for each, with `UNFOLLOW_DELAY` between calls. Send individual success/error messages so popup can update UI in realtime.

---

## Message Listener

```ts
chrome.runtime.onMessage.addListener((message: MessageToContent, sender, sendResponse) => {
  switch (message.type) {
    case 'START_SCAN':
      scanFollowing()
      sendResponse({ ok: true })
      break
    case 'STOP_SCAN':
      stopped = true
      sendResponse({ ok: true })
      break
    case 'UNFOLLOW_USER':
      unfollowUser(message.userId)
      sendResponse({ ok: true })
      break
    case 'UNFOLLOW_BULK':
      bulkUnfollow(message.userIds)
      sendResponse({ ok: true })
      break
    case 'GET_STATE':
      chrome.storage.local.get('scanState', (result) => {
        sendResponse({ type: 'STATE', state: result.scanState || defaultState })
      })
      return true  // async
  }
})
```

---

## Error Handling
- If cookies missing → `SCAN_ERROR` with "Please log in to X first"
- If all queryIds fail → `SCAN_ERROR` with "API unavailable. X may have updated their API."
- If rate limited (429) → `SCAN_ERROR` with "Rate limited. Please wait 15 minutes."
- Wrap fetch calls in try/catch
