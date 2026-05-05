/** Active enhancement mode (preferred storage key). */
export const STORAGE_ENHANCE_MODE_KEY = 'colorview.enhanceMode' as const

/** Legacy simulation-era keys — migrated on install / first read. */
export const STORAGE_FILTER_LEGACY_KEY = 'colorview.filter' as const
export const STORAGE_STRENGTH_LEGACY_KEY = 'colorview.strength' as const

/** Background ↔ content message for cross-origin image bytes */
export const MSG_FETCH_IMAGE_BLOB = 'COLORVIEW_FETCH_IMAGE_BLOB' as const

/** Toggle the in-page HUD overlay (Cosmos-style) */
export const MSG_TOGGLE_OVERLAY = 'COLORVIEW_TOGGLE_OVERLAY' as const
export type ToggleOverlayMessage = { type: typeof MSG_TOGGLE_OVERLAY }

export type FetchImageBlobMessage = {
  type: typeof MSG_FETCH_IMAGE_BLOB
  url: string
}

export type FetchImageBlobResponse =
  | { ok: true; blobUrl: string }
  | { ok: false; error: string }

export const HTML_ATTR = 'data-colorview' as const
export const HTML_CLASS = 'colorview-active' as const
export const SVG_ID_FILTER = 'colorview-svg-filter' as const
export const SVG_ID_DEFS = 'colorview-svg-defs' as const
