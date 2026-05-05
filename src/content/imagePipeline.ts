import { SVG_ID_FILTER } from '../constants'
import type { EnhanceMode } from '../filters/enhanceLms'
import { DEFAULT_ENHANCE_STRENGTH } from '../filters/enhanceLms'
import { applyEnhanceImageData } from '../filters/pixels'
import { fetchImageAsBlobUrl, revokeImageBlobUrl } from './imageBlob'

let intersectionObserver: IntersectionObserver | null = null
let mutationObserver: MutationObserver | null = null
let activeMode: EnhanceMode = 'off'

function disconnectObservers(): void {
  intersectionObserver?.disconnect()
  intersectionObserver = null
  mutationObserver?.disconnect()
  mutationObserver = null
}

export function cleanupImageEnhancements(): void {
  document.querySelectorAll('span[data-colorview-wrap="1"]').forEach((wrap) => {
    const img = wrap.querySelector('img[data-colorview-enhanced="1"]')
    const canvas = wrap.querySelector('canvas.colorview-overlay')
    const ro = (wrap as HTMLElement & { colorviewRo?: ResizeObserver }).colorviewRo
    ro?.disconnect()
    canvas?.remove()
    if (img instanceof HTMLImageElement) {
      img.style.opacity = ''
      img.style.pointerEvents = ''
      delete img.dataset.colorviewEnhanced
      wrap.parentNode?.insertBefore(img, wrap)
      wrap.remove()
    }
  })

  document.querySelectorAll('img[data-colorview-fallback-filter="1"]').forEach((el) => {
    if (el instanceof HTMLImageElement) {
      el.style.filter = ''
      delete el.dataset.colorviewFallbackFilter
    }
  })
}

function applySvgFallback(img: HTMLImageElement): void {
  img.style.filter = `url(#${SVG_ID_FILTER})`
  img.dataset.colorviewFallbackFilter = '1'
}

async function drawOntoContext(
  img: HTMLImageElement,
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
): Promise<boolean> {
  try {
    ctx.drawImage(img, 0, 0, w, h)
    return true
  } catch {
    const url = img.currentSrc || img.src
    if (!url || url.startsWith('data:')) {
      return false
    }
    let res
    try {
      res = await fetchImageAsBlobUrl(url)
    } catch {
      return false
    }
    if (!res.ok) return false
    const blobUrl = res.blobUrl
    try {
      const im = new Image()
      im.crossOrigin = 'anonymous'
      await new Promise<void>((resolve, reject) => {
        im.onload = () => resolve()
        im.onerror = () => reject(new Error('blob img load'))
        im.src = blobUrl
      })
      ctx.drawImage(im, 0, 0, w, h)
      return true
    } catch {
      return false
    } finally {
      revokeImageBlobUrl(blobUrl)
    }
  }
}

async function enhanceOneImage(
  img: HTMLImageElement,
  mode: Exclude<EnhanceMode, 'off'>,
): Promise<void> {
  if (img.dataset.colorviewEnhanced === '1' || img.dataset.colorviewFallbackFilter === '1') {
    return
  }

  if (!img.complete || img.naturalWidth === 0) {
    await new Promise<void>((resolve) => {
      const done = (): void => {
        img.removeEventListener('load', done)
        img.removeEventListener('error', done)
        resolve()
      }
      img.addEventListener('load', done)
      img.addEventListener('error', done)
    })
  }

  const w = img.naturalWidth
  const h = img.naturalHeight
  if (!w || !h) return

  const canvas = document.createElement('canvas')
  canvas.className = 'colorview-overlay'
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return

  const drawn = await drawOntoContext(img, ctx, w, h)
  if (!drawn) {
    applySvgFallback(img)
    return
  }

  let data: ImageData
  try {
    data = ctx.getImageData(0, 0, w, h)
  } catch {
    applySvgFallback(img)
    return
  }

  applyEnhanceImageData(data, mode, DEFAULT_ENHANCE_STRENGTH)
  ctx.putImageData(data, 0, 0)

  const wrap = document.createElement('span')
  wrap.setAttribute('data-colorview-wrap', '1')
  wrap.style.cssText =
    'position:relative;display:inline-block;line-height:0;vertical-align:baseline;max-width:100%'
  img.parentNode?.insertBefore(wrap, img)
  wrap.appendChild(img)

  img.style.opacity = '0'
  img.style.pointerEvents = 'none'
  img.dataset.colorviewEnhanced = '1'

  canvas.style.cssText =
    'position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none'
  wrap.appendChild(canvas)

  const syncSize = (): void => {
    canvas.style.width = `${img.clientWidth}px`
    canvas.style.height = `${img.clientHeight}px`
  }
  syncSize()
  const ro = new ResizeObserver(syncSize)
  ro.observe(img)
  ;(wrap as HTMLElement & { colorviewRo?: ResizeObserver }).colorviewRo = ro
}

function scanImages(mode: Exclude<EnhanceMode, 'off'>): void {
  document.querySelectorAll('img').forEach((node) => {
    if (!(node instanceof HTMLImageElement)) return
    if (node.dataset.colorviewEnhanced === '1') return
    if (node.dataset.colorviewFallbackFilter === '1') return
    intersectionObserver?.observe(node)
  })
}

/**
 * Wire observers and process visible `<img>` elements with the LMS pixel pipeline.
 */
export function updateImagePipeline(mode: EnhanceMode): void {
  activeMode = mode
  disconnectObservers()
  cleanupImageEnhancements()

  if (mode === 'off') {
    return
  }

  intersectionObserver = new IntersectionObserver(
    (entries) => {
      const m = activeMode
      if (m === 'off') return
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        const target = entry.target
        if (target instanceof HTMLImageElement) {
          void enhanceOneImage(target, m).catch(() => {})
          intersectionObserver?.unobserve(target)
        }
      }
    },
    { root: null, rootMargin: '120px', threshold: 0.01 },
  )

  mutationObserver = new MutationObserver(() => {
    if (activeMode === 'off') return
    queueMicrotask(() => scanImages(activeMode))
  })
  mutationObserver.observe(document.documentElement, { childList: true, subtree: true })

  queueMicrotask(() => scanImages(mode))
}
