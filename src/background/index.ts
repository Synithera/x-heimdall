import type { MessageToContent } from '../types'

async function injectContentScript(tabId: number): Promise<void> {
  const manifest = chrome.runtime.getManifest()
  const file = manifest.content_scripts?.[0]?.js?.[0]
  if (!file) throw new Error('Content script not found in manifest')
  await chrome.scripting.executeScript({
    target: { tabId },
    files: [file],
  })
  await new Promise(r => setTimeout(r, 100))
}

function sendToTab(
  tabId: number,
  message: MessageToContent,
  sendResponse: (response: unknown) => void,
  retried = false,
) {
  chrome.tabs.sendMessage(tabId, message, (response) => {
    if (chrome.runtime.lastError) {
      if (!retried) {
        injectContentScript(tabId)
          .then(() => sendToTab(tabId, message, sendResponse, true))
          .catch(() => {
            sendResponse({ type: 'SCAN_ERROR', error: 'Failed to inject content script. Please reload the x.com tab.' })
          })
      } else {
        sendResponse({ type: 'SCAN_ERROR', error: 'Content script not responding. Please reload the x.com tab.' })
      }
      return
    }
    sendResponse(response)
  })
}

// Relay any message from popup to the active x.com tab's content script
chrome.runtime.onMessage.addListener(
  (message: MessageToContent, sender, sendResponse) => {
    // Messages from content script pass through directly to popup
    if (sender.tab) return

    // Message from popup → find x.com tab → forward to content script
    chrome.tabs.query({ url: 'https://x.com/*' }, (tabs) => {
      if (tabs.length === 0 || !tabs[0].id) {
        sendResponse({ type: 'SCAN_ERROR', error: 'No x.com tab found. Please open x.com first.' })
        return
      }
      sendToTab(tabs[0].id, message, sendResponse)
    })

    return true // keep message channel open for async sendResponse
  }
)
