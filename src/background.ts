import {
  MSG_FETCH_IMAGE_BLOB,
  MSG_TOGGLE_OVERLAY,
  STORAGE_ENHANCE_MODE_KEY,
  STORAGE_FILTER_LEGACY_KEY,
  type FetchImageBlobMessage,
  type FetchImageBlobResponse,
  type ToggleOverlayMessage,
} from './constants'

chrome.runtime.onInstalled.addListener(() => {
  void chrome.storage.local
    .get([STORAGE_ENHANCE_MODE_KEY, STORAGE_FILTER_LEGACY_KEY])
    .then(async (data) => {
      if (data[STORAGE_ENHANCE_MODE_KEY] !== undefined) return

      const leg = data[STORAGE_FILTER_LEGACY_KEY]
      const mode =
        leg === 'protanopia' || leg === 'deuteranopia' || leg === 'tritanopia' ? leg : 'off'

      await chrome.storage.local.set({ [STORAGE_ENHANCE_MODE_KEY]: mode })
    })
})

chrome.runtime.onMessage.addListener(
  (
    message: FetchImageBlobMessage,
    _sender,
    sendResponse: (r: FetchImageBlobResponse) => void,
  ) => {
    if (message?.type !== MSG_FETCH_IMAGE_BLOB || typeof message.url !== 'string') {
      return
    }
    const url = message.url
    void fetch(url, { credentials: 'omit' })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.blob()
      })
      .then((blob) => {
        const blobUrl = URL.createObjectURL(blob)
        sendResponse({ ok: true, blobUrl })
      })
      .catch((e: unknown) => {
        sendResponse({ ok: false, error: e instanceof Error ? e.message : String(e) })
      })
    return true
  },
)

chrome.action.onClicked.addListener(async (tab) => {
  if (!tab.id) return
  const message: ToggleOverlayMessage = { type: MSG_TOGGLE_OVERLAY }
  try {
    await chrome.tabs.sendMessage(tab.id, message)
  } catch {
    // Content scripts may be blocked on restricted URLs (Chrome Web Store, chrome://, etc).
    // Nothing to do in that case.
  }
})

export {}
