import {
  HTML_ATTR,
  HTML_CLASS,
  MSG_TOGGLE_OVERLAY,
  STORAGE_ENHANCE_MODE_KEY,
  STORAGE_FILTER_LEGACY_KEY,
  SVG_ID_DEFS,
  SVG_ID_FILTER,
  type ToggleOverlayMessage,
} from '../constants'
import {
  DEFAULT_ENHANCE_STRENGTH,
  approximateRgbMatrixForHtml,
  isEnhanceMode,
  type EnhanceMode,
} from '../filters/enhanceLms'
import { feColorMatrixValuesFromRgbMatrix } from '../filters/svg'
import { updateImagePipeline } from './imagePipeline'
import { toggleOverlay } from './overlay'
import { applyStyleRewriter, revertStyleRewriter } from './styleRewriter'

const STYLE_ID = 'colorview-style'
const FE_ID = 'colorview-fe-matrix'

async function readEnhanceMode(): Promise<EnhanceMode> {
  let raw: Record<string, unknown>
  try {
    raw = await chrome.storage.local.get([STORAGE_ENHANCE_MODE_KEY, STORAGE_FILTER_LEGACY_KEY])
  } catch {
    // Extension context may be torn down during reload/navigation; treat as off.
    return 'off'
  }
  let mode: EnhanceMode | undefined
  const cur = raw[STORAGE_ENHANCE_MODE_KEY]
  if (typeof cur === 'string' && isEnhanceMode(cur)) {
    mode = cur
  }
  if (mode === undefined) {
    const leg = raw[STORAGE_FILTER_LEGACY_KEY]
    if (leg === 'protanopia' || leg === 'deuteranopia' || leg === 'tritanopia') {
      mode = leg
    } else {
      mode = 'off'
    }
    try {
      await chrome.storage.local.set({ [STORAGE_ENHANCE_MODE_KEY]: mode })
    } catch {
      // ignore if context invalidated
    }
  }
  return mode ?? 'off'
}

function ensureStyle(): void {
  if (document.getElementById(STYLE_ID)) return
  const el = document.createElement('style')
  el.id = STYLE_ID
  el.textContent = '/* colorview: HTML uses materialized inline colors; no global html filter */'
  ;(document.head ?? document.documentElement).appendChild(el)
}

function ensureSvg(): void {
  if (document.getElementById(SVG_ID_DEFS)) return
  const svgNS = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(svgNS, 'svg')
  svg.setAttribute('id', SVG_ID_DEFS)
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute(
    'style',
    'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none',
  )

  const defs = document.createElementNS(svgNS, 'defs')
  const filter = document.createElementNS(svgNS, 'filter')
  filter.setAttribute('id', SVG_ID_FILTER)
  filter.setAttribute('x', '-10%')
  filter.setAttribute('y', '-10%')
  filter.setAttribute('width', '120%')
  filter.setAttribute('height', '120%')
  filter.setAttribute('color-interpolation-filters', 'sRGB')

  const fe = document.createElementNS(svgNS, 'feColorMatrix')
  fe.setAttribute('id', FE_ID)
  fe.setAttribute('type', 'matrix')
  fe.setAttribute('values', feColorMatrixValuesFromRgbMatrix([1, 0, 0, 0, 1, 0, 0, 0, 1]))

  filter.appendChild(fe)
  defs.appendChild(filter)
  svg.appendChild(defs)
  document.documentElement.insertBefore(svg, document.documentElement.firstChild)
}

function setMatrixForMode(mode: EnhanceMode): void {
  const fe = document.getElementById(FE_ID)
  if (!fe) return
  if (mode === 'off') return
  const m = approximateRgbMatrixForHtml(mode, DEFAULT_ENHANCE_STRENGTH)
  fe.setAttribute('values', feColorMatrixValuesFromRgbMatrix(m))
}

let cachedEnhanceMode: EnhanceMode = 'off'

async function applyFromStorage(): Promise<void> {
  let mode: EnhanceMode = 'off'
  try {
    mode = await readEnhanceMode()
  } catch {
    mode = 'off'
  }
  cachedEnhanceMode = mode

  ensureStyle()
  ensureSvg()

  const root = document.documentElement
  if (mode === 'off') {
    revertStyleRewriter()
    root.classList.remove(HTML_CLASS)
    root.removeAttribute(HTML_ATTR)
    updateImagePipeline('off')
    return
  }

  revertStyleRewriter()
  setMatrixForMode(mode)
  root.setAttribute(HTML_ATTR, mode)
  applyStyleRewriter(mode)
  updateImagePipeline(mode)
}

const DOM_REWRITE_DEBOUNCE_MS = 220

function init(): void {
  let raf = 0
  const scheduleApply = (): void => {
    if (raf) cancelAnimationFrame(raf)
    raf = requestAnimationFrame(() => {
      raf = 0
      void applyFromStorage().catch(() => {})
    })
  }

  let domRewriteTimer = 0
  const scheduleDomRewrite = (): void => {
    if (cachedEnhanceMode === 'off') return
    if (domRewriteTimer) clearTimeout(domRewriteTimer)
    domRewriteTimer = window.setTimeout(() => {
      domRewriteTimer = 0
      const mode = cachedEnhanceMode
      if (mode === 'off') return
      ensureSvg()
      revertStyleRewriter()
      setMatrixForMode(mode)
      applyStyleRewriter(mode)
    }, DOM_REWRITE_DEBOUNCE_MS)
  }

  void applyFromStorage().catch(() => {})

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return
    if (!changes[STORAGE_ENHANCE_MODE_KEY]) return
    scheduleApply()
  })

  const obs = new MutationObserver(() => {
    if (!document.getElementById(SVG_ID_DEFS) || !document.getElementById(STYLE_ID)) {
      scheduleApply()
    }
  })
  obs.observe(document.documentElement, { childList: true, subtree: true })

  const domObs = new MutationObserver(() => {
    scheduleDomRewrite()
  })
  domObs.observe(document.documentElement, { childList: true, subtree: true })

  chrome.runtime.onMessage.addListener((message: ToggleOverlayMessage) => {
    if (message?.type !== MSG_TOGGLE_OVERLAY) return
    toggleOverlay()
  })
}

init()
