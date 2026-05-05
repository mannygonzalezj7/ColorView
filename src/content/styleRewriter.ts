import { enhanceSrgbBytes, type EnhanceMode } from '../filters/enhanceLms'

const OVERLAY_ROOT_ID = 'colorview-overlay-root'

type CssColorProp =
  | 'color'
  | 'background-color'
  | 'border-top-color'
  | 'border-right-color'
  | 'border-bottom-color'
  | 'border-left-color'

const PROPS: CssColorProp[] = [
  'color',
  'background-color',
  'border-top-color',
  'border-right-color',
  'border-bottom-color',
  'border-left-color',
]

/** Per-element, per-property inline style before we touched it (for restore). */
const snapshots = new Map<
  HTMLElement,
  Map<CssColorProp, { value: string; priority: string }>
>()

/** Invalidates in-flight chunked apply when revert runs or a new apply starts. */
let rewriteEpoch = 0

function parseRgbChannel(s: string): { r: number; g: number; b: number; a: number } | null {
  const t = s.trim()
  if (t === '' || t === 'transparent') return null
  const m = t.match(
    /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+%?))?\s*\)/i,
  )
  if (!m) return null
  const r = Math.min(255, Math.max(0, Math.round(Number(m[1]))))
  const g = Math.min(255, Math.max(0, Math.round(Number(m[2]))))
  const b = Math.min(255, Math.max(0, Math.round(Number(m[3]))))
  let a = 1
  if (m[4] !== undefined) {
    if (m[4].endsWith('%')) {
      a = Number(m[4].replace('%', '')) / 100
    } else {
      a = Number(m[4])
    }
  }
  if (!Number.isFinite(a) || a < 0.02) return null
  return { r, g, b, a }
}

function getComputedColor(el: HTMLElement, prop: CssColorProp): string {
  const cs = getComputedStyle(el)
  const v = cs.getPropertyValue(prop).trim()
  if (v) return v
  if (prop === 'color') return cs.color
  if (prop === 'background-color') return cs.backgroundColor
  if (prop === 'border-top-color') return cs.borderTopColor
  if (prop === 'border-right-color') return cs.borderRightColor
  if (prop === 'border-bottom-color') return cs.borderBottomColor
  if (prop === 'border-left-color') return cs.borderLeftColor
  return ''
}

function ensureSnapshot(el: HTMLElement, prop: CssColorProp): void {
  let m = snapshots.get(el)
  if (!m) {
    m = new Map()
    snapshots.set(el, m)
  }
  if (m.has(prop)) return
  m.set(prop, {
    value: el.style.getPropertyValue(prop),
    priority: el.style.getPropertyPriority(prop),
  })
}

function shouldSkipElement(el: HTMLElement): boolean {
  if (el.id === OVERLAY_ROOT_ID) return true
  if (el.closest(`#${OVERLAY_ROOT_ID}`)) return true
  const tag = el.tagName
  if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'BR') return true
  if (el instanceof HTMLImageElement) return true
  return false
}

function processElement(el: HTMLElement, mode: Exclude<EnhanceMode, 'off'>): void {
  if (shouldSkipElement(el)) return

  for (const prop of PROPS) {
    const raw = getComputedColor(el, prop)
    const parsed = parseRgbChannel(raw)
    if (!parsed) continue

    const [nr, ng, nb] = enhanceSrgbBytes(parsed.r, parsed.g, parsed.b, mode)
    if (nr === parsed.r && ng === parsed.g && nb === parsed.b) continue

    ensureSnapshot(el, prop)
    const out =
      parsed.a < 0.999
        ? `rgba(${nr}, ${ng}, ${nb}, ${parsed.a})`
        : `rgb(${nr}, ${ng}, ${nb})`
    el.style.setProperty(prop, out, 'important')
  }
}

const CHUNK = 400
const FRAME_MS = 12

/**
 * Revert all inline color properties this module set (restore previous inline or remove).
 */
export function revertStyleRewriter(): void {
  rewriteEpoch++
  for (const [el, map] of snapshots) {
    for (const [prop, { value, priority }] of map) {
      if (value === '') {
        el.style.removeProperty(prop)
      } else {
        el.style.setProperty(prop, value, priority)
      }
    }
  }
  snapshots.clear()
}

/**
 * Walk the document and set enhanced colors as real inline styles (materialized).
 * Caller should call `revertStyleRewriter()` first when switching modes.
 */
export function applyStyleRewriter(mode: Exclude<EnhanceMode, 'off'>): void {
  const epoch = ++rewriteEpoch
  const root = document.body
  if (!root) return

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, {
    acceptNode: (node) => {
      const el = node as HTMLElement
      if (shouldSkipElement(el)) return NodeFilter.FILTER_REJECT
      return NodeFilter.FILTER_ACCEPT
    },
  })

  const queue: HTMLElement[] = []
  let n: Node | null = walker.nextNode()
  while (n) {
    queue.push(n as HTMLElement)
    n = walker.nextNode()
  }

  let i = 0
  const step = (): void => {
    if (epoch !== rewriteEpoch) return
    const t0 = performance.now()
    while (i < queue.length && performance.now() - t0 < FRAME_MS) {
      const end = Math.min(i + CHUNK, queue.length)
      for (; i < end; i++) {
        if (epoch !== rewriteEpoch) return
        processElement(queue[i]!, mode)
      }
    }
    if (i < queue.length) {
      requestAnimationFrame(step)
    }
  }
  requestAnimationFrame(step)
}
