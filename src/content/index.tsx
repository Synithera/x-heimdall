import type { XUser, ScanState, ScanStatus, MessageToContent } from '../types'

const DEV = false

// Guard against double injection (programmatic + manifest)
if ((window as unknown as { __xHeimdallLoaded?: boolean }).__xHeimdallLoaded) {
  // already loaded
} else {
(window as unknown as { __xHeimdallLoaded?: boolean }).__xHeimdallLoaded = true

const BEARER_TOKEN = 'AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA'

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

const SCAN_PAGE_DELAY = 1000
const UNFOLLOW_DELAY = 800
const FETCH_TIMEOUT = 30000

function log(...args: unknown[]) {
  if (DEV) console.log('[CS]', ...args)
}

function safeSendMessage(message: unknown) {
  chrome.runtime.sendMessage(message, () => {
    if (chrome.runtime.lastError) {
      // popup likely closed — ignore
    }
  })
}

// ── Storage Persistence ──

function persistProgress(status: ScanStatus, scannedCount: number, totalCount: number) {
  chrome.storage.local.set({ scanProgress: { status, scannedCount, totalCount } })
}

function persistFullState(scanState: ScanState) {
  chrome.storage.local.set({
    scanState,
    scanProgress: {
      status: scanState.status,
      scannedCount: scanState.scannedCount,
      totalCount: scanState.totalCount,
    },
  })
}

// ── Helpers ──

function getCookie(name: string): string | null {
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`))
  return match ? decodeURIComponent(match[1]) : null
}

function getCSRFToken(): string {
  const token = getCookie('ct0')
  if (!token) throw new Error('Not logged in to X. Please log in first.')
  return token
}

function getLoggedInUserId(): string {
  const twid = getCookie('twid')
  if (!twid) throw new Error('Not logged in to X. Please log in first.')
  const match = twid.match(/u=(\d+)/)
  if (!match) throw new Error('Could not determine user ID.')
  return match[1]
}

function getHeaders(): HeadersInit {
  return {
    'Authorization': `Bearer ${BEARER_TOKEN}`,
    'x-csrf-token': getCSRFToken(),
    'x-twitter-auth-type': 'OAuth2Session',
    'x-twitter-active-user': 'yes',
    'x-twitter-client-language': 'en',
    'Content-Type': 'application/json',
  }
}

function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

function fetchWithTimeout(url: string, options: RequestInit, timeout = FETCH_TIMEOUT): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeout)
  return fetch(url, { ...options, signal: controller.signal }).finally(() => clearTimeout(timer))
}

// ── User Data Extraction ──

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function extractUserData(userResult: any): XUser {
  const core = userResult.core ?? {}
  const legacy = userResult.legacy ?? {}
  const rel = userResult.relationship_perspectives ?? {}

  return {
    id: userResult.rest_id || '',
    username: core.screen_name || legacy.screen_name || '',
    displayName: core.name || legacy.name || '',
    avatarUrl: userResult.avatar?.image_url || legacy.profile_image_url_https || '',
    followersCount: legacy.followers_count ?? 0,
    followingCount: legacy.friends_count ?? 0,
    verified: userResult.is_blue_verified || userResult.verification?.verified || false,
    followsYouBack: rel.followed_by === true || legacy.followed_by === true,
  }
}

// ── Core: Fetch Following Page ──

let workingQueryId: string | null = null

async function fetchFollowingPage(
  userId: string,
  cursor?: string
): Promise<{ users: XUser[]; nextCursor: string | null }> {
  const variables: Record<string, unknown> = {
    userId,
    count: 20,
    includePromotedContent: false,
  }
  if (cursor) variables.cursor = cursor

  const fieldToggles = {
    withAuxiliaryUserLabels: false,
  }

  const params = new URLSearchParams({
    variables: JSON.stringify(variables),
    features: JSON.stringify(GRAPHQL_FEATURES),
    fieldToggles: JSON.stringify(fieldToggles),
  })

  const queryIds = workingQueryId ? [workingQueryId] : FOLLOWING_QUERY_IDS
  log('fetchFollowingPage — cursor:', cursor || '(none)', 'queryIds:', queryIds.length)

  for (const queryId of queryIds) {
    const url = `https://x.com/i/api/graphql/${queryId}/Following?${params}`
    log('Trying queryId:', queryId)

    let response: Response
    try {
      response = await fetchWithTimeout(url, {
        method: 'GET',
        headers: getHeaders(),
        credentials: 'include',
      })
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new Error('Request timed out. Please check your connection and try again.')
      }
      throw err
    }

    if (response.status === 400 || response.status === 404) {
      log('queryId', queryId, 'returned', response.status, '— trying next')
      continue
    }

    if (response.status === 429) {
      throw new Error('Rate limited. Please wait 15 minutes and try again.')
    }

    if (!response.ok) {
      throw new Error(`API error: ${response.status}`)
    }

    workingQueryId = queryId
    const data = await response.json()

    // Parse response
    const instructions = data?.data?.user?.result?.timeline?.timeline?.instructions
    if (!instructions) throw new Error('Unexpected API response structure.')

    const addEntries = instructions.find(
      (i: { type: string }) => i.type === 'TimelineAddEntries'
    )
    if (!addEntries) return { users: [], nextCursor: null }

    const users: XUser[] = []
    let nextCursor: string | null = null

    for (const entry of addEntries.entries) {
      if (entry.entryId.startsWith('user-')) {
        const userResult = entry.content?.itemContent?.user_results?.result
        if (!userResult || userResult.__typename !== 'User') continue

        const user = extractUserData(userResult)
        if (!user.id) continue
        users.push(user)
      } else if (entry.entryId.startsWith('cursor-bottom-')) {
        nextCursor = entry.content.value
      }
    }

    // Check if pagination is done
    if (nextCursor && nextCursor.startsWith('0|')) {
      nextCursor = null
    }

    log('Page result — users:', users.length, 'nextCursor:', nextCursor ? 'yes' : 'null')
    return { users, nextCursor }
  }

  throw new Error('API unavailable. X may have updated their API.')
}

// ── Core: Scan Following ──

let stopped = false
let isScanning = false

async function scanFollowing() {
  if (isScanning) return
  isScanning = true

  try {
    stopped = false
    persistProgress('scanning', 0, 0)
    const userId = getLoggedInUserId()
    const allUsers: XUser[] = []
    let cursor: string | undefined
    let estimatedTotal = 0

    const firstPage = await fetchFollowingPage(userId)
    allUsers.push(...firstPage.users)
    if (firstPage.users.length > 0) {
      estimatedTotal = firstPage.users[0].followingCount || 0
    }

    safeSendMessage({
      type: 'SCAN_PROGRESS',
      scannedCount: allUsers.length,
      totalCount: estimatedTotal,
      users: allUsers,
    })
    persistProgress('scanning', allUsers.length, estimatedTotal)

    cursor = firstPage.nextCursor ?? undefined

    let pageNum = 1
    while (cursor && !stopped) {
      pageNum++
      await delay(SCAN_PAGE_DELAY)
      const page = await fetchFollowingPage(userId, cursor)
      allUsers.push(...page.users)

      safeSendMessage({
        type: 'SCAN_PROGRESS',
        scannedCount: allUsers.length,
        totalCount: estimatedTotal,
        users: allUsers,
      })
      persistProgress('scanning', allUsers.length, estimatedTotal)

      // Persist full state every 5 pages for popup recovery
      if (pageNum % 5 === 0) {
        persistFullState({
          status: 'scanning',
          following: allUsers,
          notFollowingBack: allUsers.filter(u => !u.followsYouBack),
          scannedCount: allUsers.length,
          totalCount: estimatedTotal,
        })
      }

      cursor = page.nextCursor ?? undefined
    }

    const notFollowingBack = allUsers.filter(u => !u.followsYouBack)

    const scanState: ScanState = {
      status: 'done',
      following: allUsers,
      notFollowingBack,
      scannedCount: allUsers.length,
      totalCount: allUsers.length,
      lastScanAt: new Date().toISOString(),
    }
    persistFullState(scanState)
    safeSendMessage({ type: 'SCAN_DONE', users: allUsers })
  } catch (err) {
    const error = err instanceof Error ? err.message : 'Unknown error occurred'
    persistProgress('error', 0, 0)
    safeSendMessage({ type: 'SCAN_ERROR', error })
  } finally {
    isScanning = false
  }
}

// ── Core: Unfollow ──

async function unfollowUser(userId: string) {
  try {
    let response: Response
    try {
      response = await fetchWithTimeout('https://x.com/i/api/1.1/friendships/destroy.json', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${BEARER_TOKEN}`,
          'x-csrf-token': getCSRFToken(),
          'x-twitter-auth-type': 'OAuth2Session',
          'x-twitter-active-user': 'yes',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        credentials: 'include',
        body: `user_id=${userId}`,
      })
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new Error('Unfollow request timed out.')
      }
      throw err
    }

    if (!response.ok) throw new Error(`Unfollow failed: ${response.status}`)

    safeSendMessage({ type: 'UNFOLLOW_SUCCESS', userId })
  } catch (err) {
    const error = err instanceof Error ? err.message : 'Unfollow failed'
    safeSendMessage({ type: 'UNFOLLOW_ERROR', userId, error })
  }
}

async function bulkUnfollow(userIds: string[]) {
  for (const userId of userIds) {
    if (stopped) break
    await unfollowUser(userId)
    await delay(UNFOLLOW_DELAY)
  }
}

// ── Message Listener ──

const defaultState: ScanState = {
  status: 'idle',
  following: [],
  notFollowingBack: [],
  scannedCount: 0,
  totalCount: 0,
}

chrome.runtime.onMessage.addListener(
  (message: MessageToContent, _sender, sendResponse) => {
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
        return true
    }
  }
)
} // end guard
