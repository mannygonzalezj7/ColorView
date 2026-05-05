import { STORAGE_ENHANCE_MODE_KEY } from '../constants'
import { ENHANCE_MODES, type EnhanceMode } from '../filters/enhanceLms'

const ROOT_ID = 'colorview-overlay-root'
const CARD_ID = 'colorview-overlay-card'

type OverlayRefs = {
  root: HTMLDivElement
  shadow: ShadowRoot
  card: HTMLDivElement
  buttons: Record<EnhanceMode, HTMLButtonElement>
}

function buildOverlay(): OverlayRefs {
  const root = document.createElement('div')
  root.id = ROOT_ID
  root.style.cssText =
    'position:fixed;top:16px;right:16px;z-index:2147483647;pointer-events:none;'

  const shadow = root.attachShadow({ mode: 'open' })

  const style = document.createElement('style')
  style.textContent = `
:host { all: initial; }
.card {
  width: 407px;
  background: #000;
  border-radius: 40px;
  padding: 24px 12px;
  display:flex;
  flex-direction:column;
  align-items:center;
  gap:28px;
  color:#fff;
  font-family: Arial, system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
  pointer-events: auto;
  box-shadow: 0 18px 48px rgba(0,0,0,0.45);
  transform-origin: top right;
  transform: scale(0.75) scaleY(0.001);
  opacity: 0;
  transition: transform 420ms cubic-bezier(.2,.8,.2,1), opacity 420ms ease;
  will-change: transform, opacity;
}
.card.isOpen {
  transform: scale(0.75) scaleY(1);
  opacity: 1;
}
.card.isClosing {
  transform: scale(0.75) scaleY(0.001);
  opacity: 0;
}
.top { width:271px; display:flex; flex-direction:column; align-items:center; gap:4px; }
.logo { width:95px; height:95px; object-fit:contain; display:block; }
.subtitle { margin:0; font-size:16px; text-align:center; width:271px; }
.modeGrid { display:flex; gap:15px; align-items:center; }
.modeTile {
  width:115px; height:115px; border-radius:20px;
  border: 0 solid transparent;
  background:#fff; color:#000; font-size:16px;
  display:flex; align-items:center; justify-content:center;
  cursor:pointer;
  transition:
    transform 240ms cubic-bezier(.2,.8,.2,1),
    box-shadow 240ms ease,
    background-color 240ms ease,
    color 240ms ease,
    border-color 240ms ease;
}
.modeTile:hover { transform: translateY(-1px); box-shadow: 0 8px 18px rgba(0,0,0,0.35); }
.modeTile[aria-checked="true"]{
  background: transparent;
  border-width: 5px;
  border-color: #fff;
  color: #fff;
  box-shadow: none;
}
.modeTile[aria-checked="true"]:hover { transform: translateY(-1px); }
.modeTile:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
.offLink {
  border:0; background:transparent; color: rgba(255,255,255,0.7);
  font-size:14px; cursor:pointer; margin-top:-8px; text-decoration: underline;
  transition: color 240ms ease, text-decoration-thickness 240ms ease;
}
.offLink[aria-checked="true"]{ color:#fff; text-decoration-thickness:2px; }
.learnMore { color:#fff; font-size:16px; text-decoration:none; }
.learnMore:hover, .learnMore:focus-visible { text-decoration: underline; }
`

  const card = document.createElement('div')
  card.className = 'card'
  card.id = CARD_ID

  const top = document.createElement('div')
  top.className = 'top'

  const logo = document.createElement('img')
  logo.className = 'logo'
  logo.alt = 'ColorView'
  // Reuse the same SVG used by popup (bundled via Vite). With CRXJS this will
  // typically be accessible from the extension origin.
  logo.src = chrome.runtime.getURL('src/popup/assets/colorview.svg')

  const subtitle = document.createElement('p')
  subtitle.className = 'subtitle'
  subtitle.textContent = 'Your daily helper for your vision needs'

  top.appendChild(logo)
  top.appendChild(subtitle)

  const modeGrid = document.createElement('div')
  modeGrid.className = 'modeGrid'
  modeGrid.setAttribute('role', 'radiogroup')
  modeGrid.setAttribute('aria-label', 'Enhancement mode')

  const makeButton = (mode: EnhanceMode, label: string, cls: string): HTMLButtonElement => {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = cls
    btn.setAttribute('role', 'radio')
    btn.setAttribute('aria-checked', mode === 'off' ? 'true' : 'false')
    btn.textContent = label
    return btn
  }

  const buttons: Record<EnhanceMode, HTMLButtonElement> = {
    protanopia: makeButton('protanopia', 'protanopia', 'modeTile'),
    deuteranopia: makeButton('deuteranopia', 'deuteranopia', 'modeTile'),
    tritanopia: makeButton('tritanopia', 'tritanopia', 'modeTile'),
    off: makeButton('off', 'Off', 'offLink'),
  }

  modeGrid.appendChild(buttons.protanopia)
  modeGrid.appendChild(buttons.deuteranopia)
  modeGrid.appendChild(buttons.tritanopia)

  const learnMore = document.createElement('a')
  learnMore.className = 'learnMore'
  learnMore.href = 'https://en.wikipedia.org/wiki/Dichromacy'
  learnMore.target = '_blank'
  learnMore.rel = 'noreferrer'
  learnMore.textContent = 'Learn More About Dichromatism'

  card.appendChild(top)
  card.appendChild(modeGrid)
  card.appendChild(buttons.off)
  card.appendChild(learnMore)

  shadow.appendChild(style)
  shadow.appendChild(card)

  return { root, shadow, card, buttons }
}

function setChecked(refs: OverlayRefs, mode: EnhanceMode): void {
  for (const m of ENHANCE_MODES) {
    const btn = refs.buttons[m]
    btn.setAttribute('aria-checked', m === mode ? 'true' : 'false')
  }
}

async function readMode(): Promise<EnhanceMode> {
  try {
    const data = await chrome.storage.local.get(STORAGE_ENHANCE_MODE_KEY)
    const raw = data[STORAGE_ENHANCE_MODE_KEY]
    return typeof raw === 'string' && (ENHANCE_MODES as readonly string[]).includes(raw)
      ? (raw as EnhanceMode)
      : 'off'
  } catch {
    return 'off'
  }
}

async function writeMode(mode: EnhanceMode): Promise<void> {
  try {
    await chrome.storage.local.set({ [STORAGE_ENHANCE_MODE_KEY]: mode })
  } catch {
    // Extension context may be torn down during reload/navigation; ignore.
  }
}

export async function mountOverlay(): Promise<void> {
  if (document.getElementById(ROOT_ID)) return
  const refs = buildOverlay()
  document.documentElement.appendChild(refs.root)

  setChecked(refs, await readMode())
  // Trigger enter animation (force initial styles to commit first)
  // eslint-disable-next-line @typescript-eslint/no-unused-expressions
  refs.card.getBoundingClientRect()
  requestAnimationFrame(() => {
    requestAnimationFrame(() => refs.card.classList.add('isOpen'))
  })

  const onPick = async (mode: EnhanceMode): Promise<void> => {
    setChecked(refs, mode)
    await writeMode(mode)
  }

  refs.buttons.protanopia.addEventListener('click', () => void onPick('protanopia'))
  refs.buttons.deuteranopia.addEventListener('click', () => void onPick('deuteranopia'))
  refs.buttons.tritanopia.addEventListener('click', () => void onPick('tritanopia'))
  refs.buttons.off.addEventListener('click', () => void onPick('off'))

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return
    const ch = changes[STORAGE_ENHANCE_MODE_KEY]
    if (!ch) return
    const v = ch.newValue
    if (typeof v === 'string' && (ENHANCE_MODES as readonly string[]).includes(v)) {
      setChecked(refs, v as EnhanceMode)
    }
  })
}

export function unmountOverlay(): void {
  document.getElementById(ROOT_ID)?.remove()
}

export function toggleOverlay(): void {
  const existing = document.getElementById(ROOT_ID)
  if (existing) {
    const card = existing.shadowRoot?.getElementById(CARD_ID) as HTMLDivElement | null
    if (!card) {
      existing.remove()
      return
    }
    card.classList.remove('isOpen')
    card.classList.add('isClosing')
    window.setTimeout(() => existing.remove(), 460)
    return
  }
  void mountOverlay().catch(() => {})
}

