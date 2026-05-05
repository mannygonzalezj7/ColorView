import {
  MSG_FETCH_IMAGE_BLOB,
  type FetchImageBlobMessage,
  type FetchImageBlobResponse,
} from '../constants'

/**
 * Fetches image bytes in the service worker and returns a same-document blob URL
 * so a canvas in the page can read pixels without CORS taint. Call
 * `revokeImageBlobUrl` when done to free memory.
 */
export async function fetchImageAsBlobUrl(
  imageUrl: string,
): Promise<FetchImageBlobResponse> {
  const message: FetchImageBlobMessage = {
    type: MSG_FETCH_IMAGE_BLOB,
    url: imageUrl,
  }
  try {
    // Wrap callback API to avoid promise-shape inconsistencies across contexts.
    const res = await new Promise<FetchImageBlobResponse>((resolve) => {
      chrome.runtime.sendMessage(message, (r: FetchImageBlobResponse) => {
        const err = chrome.runtime.lastError
        if (err) {
          resolve({ ok: false, error: err.message || String(err) })
          return
        }
        resolve(r)
      })
    })
    return res
  } catch (e: unknown) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

export function revokeImageBlobUrl(blobUrl: string): void {
  try {
    URL.revokeObjectURL(blobUrl)
  } catch {
    /* ignore */
  }
}
