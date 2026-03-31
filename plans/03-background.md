# Phase 3a: Background Service Worker — `src/background/index.ts`

## Role
Relay messages between popup and content script. The popup cannot directly communicate with content scripts — it must go through the background service worker.

## Implementation

```ts
import type { MessageToContent } from '../types'

// Relay any message from popup to the active x.com tab's content script
chrome.runtime.onMessage.addListener(
  (message: MessageToContent, sender, sendResponse) => {
    // If message comes from content script (has tab), forward to popup — no action needed here
    // Content script messages go directly to runtime listeners in popup
    if (sender.tab) return

    // Message from popup → find x.com tab → forward to content script
    chrome.tabs.query({ url: 'https://x.com/*' }, (tabs) => {
      if (tabs.length === 0 || !tabs[0].id) {
        sendResponse({ type: 'SCAN_ERROR', error: 'No x.com tab found. Please open x.com first.' })
        return
      }
      chrome.tabs.sendMessage(tabs[0].id, message, (response) => {
        sendResponse(response)
      })
    })

    return true // keep message channel open for async sendResponse
  }
)
```

## Key Points
- `return true` is critical — tells Chrome the response will be async
- Finds first x.com tab via `chrome.tabs.query`
- If no x.com tab open, returns error immediately
- Content script sends progress/done messages via `chrome.runtime.sendMessage` — these go directly to the popup's `chrome.runtime.onMessage` listener without needing relay
