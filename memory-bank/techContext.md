# Tech Context: X (Twitter) Internal API Research

## 1. Authentication

### Bearer Token (hardcoded, public)
The X web app uses a hardcoded bearer token embedded in its JavaScript bundles. This is the same token every visitor to x.com receives:

```
AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA
```

This token authenticates the **application** (X web client), not the user. It rarely changes, and when it does, old tokens may stop working.

### ct0 Cookie / x-csrf-token Header
X uses double-submit CSRF protection. The `ct0` cookie value and the `x-csrf-token` request header MUST be identical.

**Extract ct0 from a content script:**
```javascript
function getCt0() {
  const match = document.cookie.match(/ct0=([^;]+)/);
  return match ? match[1] : null;
}
```

### auth_token Cookie
The `auth_token` cookie is the user's session credential. It is set after login and persists across sessions. A content script running on x.com has access to this via `document.cookie`.

### twid Cookie -> User ID
The `twid` cookie contains the authenticated user's numeric ID in the format `u%3D<USER_ID>` (URL-encoded `u=<USER_ID>`).

**Extract user ID:**
```javascript
function getUserId() {
  const match = document.cookie.match(/twid=u%3D(\d+)/);
  return match ? match[1] : null;
}
```

Or using the cookieStore API:
```javascript
const twid = (await cookieStore.get("twid")).value;
const userId = twid.slice(4); // remove "u=" prefix
```

### Required Headers for All API Requests
```javascript
const headers = {
  'authorization': 'Bearer AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA',
  'x-csrf-token': getCt0(),
  'x-twitter-auth-type': 'OAuth2Session',
  'x-twitter-active-user': 'yes',
  'x-twitter-client-language': 'en',
  'content-type': 'application/json',
};
```

Cookies (`ct0` and `auth_token`) are sent automatically by the browser when the request originates from x.com domain (content script fetch).

---

## 2. Fetching the Following List (GraphQL)

### Endpoint
```
GET https://x.com/i/api/graphql/{queryId}/Following
```

**Known queryId values** (these rotate every 2-4 weeks):
- `ntIPnH1WMBKW--4Tn1q71A` (from TwitterInternalAPIDocument, may be outdated)
- `wjvx62Hye2dGVvnvVco0xA` (from twitter-api-client)
- `C1qZ6bs-L3oc_TKSZyxkXQ` (from twscrape)

### How to Get Current queryId
QueryIds are embedded in X's webpack JavaScript bundles. To extract the current one:
1. Open Chrome DevTools on x.com
2. Go to Network tab, filter by "graphql"
3. Navigate to a user's following page (x.com/username/following)
4. Observe the GraphQL request - the URL will contain the current queryId

Alternatively, intercept from the extension by monitoring XHR requests for `/graphql/` URLs containing `/Following`.

### Variables (passed as URL query parameter, JSON-encoded)
```json
{
  "userId": "123456789",
  "count": 20,
  "includePromotedContent": false
}
```

For paginated requests, add the cursor:
```json
{
  "userId": "123456789",
  "count": 20,
  "includePromotedContent": false,
  "cursor": "1767341853908517597|1663601806447476672"
}
```

Note: `userId` must be a string. `count` of 20 is standard; the API may accept up to 100 but lower values are safer for rate limiting.

### Features (passed as URL query parameter, JSON-encoded)
A large features object with boolean flags must be included. Current known flags:

```json
{
  "rweb_tipjar_consumption_enabled": true,
  "responsive_web_graphql_exclude_directive_enabled": true,
  "verified_phone_label_enabled": false,
  "creator_subscriptions_tweet_preview_api_enabled": true,
  "responsive_web_graphql_timeline_navigation_enabled": true,
  "responsive_web_graphql_skip_user_profile_image_extensions_enabled": false,
  "communities_web_enable_tweet_community_results_fetch": true,
  "c9s_tweet_anatomy_moderator_badge_enabled": true,
  "articles_preview_enabled": true,
  "responsive_web_edit_tweet_api_enabled": true,
  "graphql_is_translatable_rweb_tweet_is_translatable_enabled": true,
  "view_counts_everywhere_api_enabled": true,
  "longform_notetweets_consumption_enabled": true,
  "responsive_web_twitter_article_tweet_consumption_enabled": true,
  "tweet_awards_web_tipping_enabled": false,
  "creator_subscriptions_quote_tweet_preview_enabled": false,
  "freedom_of_speech_not_reach_fetch_enabled": true,
  "standardized_nudges_misinfo": true,
  "tweet_with_visibility_results_prefer_gql_limited_actions_policy_enabled": true,
  "rweb_video_timestamps_enabled": true,
  "longform_notetweets_rich_text_read_enabled": true,
  "longform_notetweets_inline_media_enabled": true,
  "responsive_web_enhance_cards_enabled": false
}
```

**Important:** Features flags change over time. If requests fail with errors about missing features, capture fresh features from the browser Network tab.

### Full Request Example
```javascript
async function fetchFollowing(userId, cursor = null) {
  const variables = {
    userId: userId,
    count: 20,
    includePromotedContent: false,
  };
  if (cursor) {
    variables.cursor = cursor;
  }

  const features = { /* feature flags object above */ };

  const params = new URLSearchParams({
    variables: JSON.stringify(variables),
    features: JSON.stringify(features),
  });

  const queryId = 'CURRENT_QUERY_ID'; // Must be kept current
  const url = `https://x.com/i/api/graphql/${queryId}/Following?${params}`;

  const response = await fetch(url, {
    method: 'GET',
    headers: {
      'authorization': 'Bearer AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA',
      'x-csrf-token': getCt0(),
      'x-twitter-auth-type': 'OAuth2Session',
      'x-twitter-active-user': 'yes',
      'x-twitter-client-language': 'en',
    },
    credentials: 'include', // Sends cookies automatically
  });

  return response.json();
}
```

---

## 3. Response Structure (Following Endpoint)

### Top-level path
```
response.data.user.result.timeline.timeline.instructions[]
```

### Instructions array
Contains objects with `type` field. The relevant one is `"TimelineAddEntries"` which has an `entries` array.

### Entry types
Each entry has an `entryId` and `content`:

**User entries** (entryId starts with `"user-"`):
```
entry.content.itemContent.user_results.result
```

**Cursor entries** (entryId starts with `"cursor-bottom-"` or `"cursor-top-"`):
```
entry.content.value  // The cursor string for pagination
entry.content.cursorType  // "Bottom" or "Top"
```

### User Result Object
```json
{
  "__typename": "User",
  "id": "VXNlcjoxMjM0NTY3ODk=",
  "rest_id": "123456789",
  "is_blue_verified": true,
  "legacy": {
    "screen_name": "username",
    "name": "Display Name",
    "description": "Bio text",
    "followers_count": 1234,
    "friends_count": 567,
    "statuses_count": 8901,
    "favourites_count": 2345,
    "listed_count": 67,
    "media_count": 890,
    "created_at": "Tue Apr 21 06:49:15 +0000 2009",
    "location": "San Francisco",
    "profile_image_url_https": "https://pbs.twimg.com/...",
    "profile_banner_url": "https://pbs.twimg.com/...",
    "verified": false,
    "protected": false,
    "can_dm": false,
    "can_media_tag": true,
    "following": true,
    "followed_by": false
  }
}
```

### Key Relationship Fields in legacy object
- **`following`**: boolean - whether the authenticated user follows this user (will be `true` when fetching your own following list)
- **`followed_by`**: boolean - whether this user follows the authenticated user back

**This is the critical field for "follows you back" detection.** When `followed_by` is `false`, the user does NOT follow you back.

**IMPORTANT NOTE:** The `followed_by` field is present in the `legacy` object when the authenticated user is viewing their own following list. It reflects the relationship from the perspective of the authenticated user. This must be verified via live network inspection, as some scraping libraries strip this field from their parsed models.

### Parsing Logic
```javascript
function parseFollowingResponse(data) {
  const instructions = data.data.user.result.timeline.timeline.instructions;
  const entries = instructions.find(i => i.type === 'TimelineAddEntries')?.entries || [];

  const users = [];
  let bottomCursor = null;

  for (const entry of entries) {
    if (entry.entryId.startsWith('user-')) {
      const userResult = entry.content.itemContent.user_results.result;
      if (userResult.__typename === 'User') {
        users.push({
          id: userResult.rest_id,
          screenName: userResult.legacy.screen_name,
          name: userResult.legacy.name,
          followersCount: userResult.legacy.followers_count,
          followsBack: userResult.legacy.followed_by === true,
          profileImageUrl: userResult.legacy.profile_image_url_https,
        });
      }
    } else if (entry.entryId.startsWith('cursor-bottom-')) {
      bottomCursor = entry.content.value;
    }
  }

  return { users, bottomCursor };
}
```

---

## 4. Pagination

Cursor-based pagination. The cursor is an opaque string like `"1767341853908517597|1663601806447476672"`.

**Flow:**
1. First request: no cursor parameter
2. Parse response, extract `bottomCursor` from cursor-bottom entry
3. If `bottomCursor` exists and matches pattern `^0\|` then you've reached the end
4. Otherwise, include cursor in next request variables
5. Repeat until no more entries or cursor indicates end

**End condition:** When the cursor value starts with `"0|"` (e.g., `"0|1545643008546832340"`), pagination is complete.

```javascript
async function fetchAllFollowing(userId) {
  let allUsers = [];
  let cursor = null;

  while (true) {
    const data = await fetchFollowing(userId, cursor);
    const { users, bottomCursor } = parseFollowingResponse(data);

    allUsers = allUsers.concat(users);

    if (!bottomCursor || bottomCursor.startsWith('0|') || users.length === 0) {
      break;
    }

    cursor = bottomCursor;
    // Add delay to avoid rate limiting
    await new Promise(resolve => setTimeout(resolve, 1000));
  }

  return allUsers;
}
```

---

## 5. Unfollow Endpoint (REST v1.1)

### Endpoint
```
POST https://x.com/i/api/1.1/friendships/destroy.json
```

Note: From a content script on x.com, use the `/i/api/` prefix (same-origin). The legacy endpoint `api.twitter.com/1.1/friendships/destroy.json` would be cross-origin.

### Headers
```javascript
const headers = {
  'authorization': 'Bearer AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA',
  'x-csrf-token': getCt0(),
  'x-twitter-auth-type': 'OAuth2Session',
  'x-twitter-active-user': 'yes',
  'content-type': 'application/x-www-form-urlencoded',
};
```

### Body (form URL-encoded)
```
include_profile_interstitial_type=1&include_blocking=1&include_blocked_by=1&include_followed_by=1&include_want_retweets=1&include_mute_edge=1&include_can_dm=1&include_can_media_tag=1&include_ext_is_blue_verified=1&include_ext_verified_type=1&include_ext_profile_image_shape=1&skip_status=1&user_id=TARGET_USER_ID
```

The essential parameter is `user_id`. The other `include_*` parameters control what data is returned in the response but are not strictly required.

**Minimal body:**
```
user_id=TARGET_USER_ID
```

### Full Unfollow Request
```javascript
async function unfollowUser(userId) {
  const response = await fetch('https://x.com/i/api/1.1/friendships/destroy.json', {
    method: 'POST',
    headers: {
      'authorization': 'Bearer AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA',
      'x-csrf-token': getCt0(),
      'x-twitter-auth-type': 'OAuth2Session',
      'x-twitter-active-user': 'yes',
      'content-type': 'application/x-www-form-urlencoded',
    },
    credentials: 'include',
    body: `include_profile_interstitial_type=1&include_blocking=1&include_blocked_by=1&include_followed_by=1&include_want_retweets=1&include_mute_edge=1&include_can_dm=1&include_can_media_tag=1&include_ext_is_blue_verified=1&include_ext_verified_type=1&include_ext_profile_image_shape=1&skip_status=1&user_id=${userId}`,
  });

  return response.json();
}
```

### Response
Returns the unfollowed user object on success. HTTP 200 indicates success.

---

## 6. Alternative: GET friendships/lookup (Batch Check)

If the `followed_by` field is not reliably present in the Following GraphQL response, use this endpoint as a fallback to batch-check follow-back status:

```
GET https://x.com/i/api/1.1/friendships/lookup.json?user_id=id1,id2,id3,...,id100
```

- Accepts up to 100 user IDs per request
- Returns a `connections` array for each user containing values like: `"following"`, `"followed_by"`, `"following_requested"`, `"none"`, `"blocking"`, `"muting"`
- If both `"following"` and `"followed_by"` are present, it's a mutual follow
- Same authentication headers as other endpoints

---

## 7. Rate Limiting Considerations

- Following endpoint: ~15 requests per 15-minute window (fetching 20 users each = ~300 users per window)
- friendships/destroy: ~15 requests per 15-minute window (15 unfollows per window)
- friendships/lookup: ~15 requests per 15-minute window (up to 1500 relationship checks per window)
- Add delays between requests (1-2 seconds minimum)
- Aggressive automated behavior risks account suspension

---

## 8. QueryId Extraction Strategy for Chrome Extension

Since queryIds rotate, the extension should dynamically extract them:

**Option A: Intercept from page requests**
Use `chrome.webRequest` or `declarativeNetRequest` API to monitor outgoing requests from x.com that match `/i/api/graphql/*/Following` and capture the queryId.

**Option B: Parse from JS bundles**
Fetch the main.js bundle from x.com, search for the Following operation name and its associated queryId using regex.

**Option C: Hardcode with fallback**
Ship with a known queryId, and if requests fail with 404/400, prompt the user to update or attempt auto-extraction.

---

## 9. Chrome Extension Architecture Notes

- **Content Script**: Runs in the context of x.com pages, has access to `document.cookie` for ct0/auth_token/twid. Can make same-origin fetch requests to x.com/i/api/* endpoints.
- **Background Script**: For `chrome.webRequest` interception to capture queryIds.
- **Permissions needed**: `cookies` (for x.com domain), `activeTab`, host permissions for `*://*.x.com/*`.
- **Content Security**: No need for CORS workarounds since content scripts make same-origin requests from x.com.
