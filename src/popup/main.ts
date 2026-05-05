import { STORAGE_ENHANCE_MODE_KEY } from '../constants'
import { ENHANCE_MODES, type EnhanceMode } from '../filters/enhanceLms'

const buttons: Record<EnhanceMode, HTMLButtonElement | null> = {
  off: document.getElementById('mode-off') as HTMLButtonElement,
  protanopia: document.getElementById('mode-protanopia') as HTMLButtonElement,
  deuteranopia: document.getElementById('mode-deuteranopia') as HTMLButtonElement,
  tritanopia: document.getElementById('mode-tritanopia') as HTMLButtonElement,
}

function setAriaChecked(mode: EnhanceMode): void {
  for (const m of ENHANCE_MODES) {
    const btn = buttons[m]
    if (btn) btn.setAttribute('aria-checked', m === mode ? 'true' : 'false')
  }
}

async function load(): Promise<void> {
  const data = await chrome.storage.local.get(STORAGE_ENHANCE_MODE_KEY)
  const raw = data[STORAGE_ENHANCE_MODE_KEY]
  const mode: EnhanceMode =
    typeof raw === 'string' && (ENHANCE_MODES as readonly string[]).includes(raw)
      ? (raw as EnhanceMode)
      : 'off'
  setAriaChecked(mode)
}

async function save(mode: EnhanceMode): Promise<void> {
  setAriaChecked(mode)
  await chrome.storage.local.set({ [STORAGE_ENHANCE_MODE_KEY]: mode })
}

void load()

for (const m of ENHANCE_MODES) {
  const btn = buttons[m]
  if (!btn) continue
  btn.addEventListener('click', () => void save(m))
}

// Keyboard support for radiogroup: arrow keys cycle between the three modes + off.
const ordered: EnhanceMode[] = ['protanopia', 'deuteranopia', 'tritanopia', 'off']
for (const m of ordered) {
  const btn = buttons[m]
  if (!btn) continue
  btn.addEventListener('keydown', async (e) => {
    if (!(e instanceof KeyboardEvent)) return
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    e.preventDefault()
    const data = await chrome.storage.local.get(STORAGE_ENHANCE_MODE_KEY)
    const raw = data[STORAGE_ENHANCE_MODE_KEY]
    const cur: EnhanceMode =
      typeof raw === 'string' && (ENHANCE_MODES as readonly string[]).includes(raw)
        ? (raw as EnhanceMode)
        : 'off'
    const idx = ordered.indexOf(cur)
    const next =
      e.key === 'ArrowRight'
        ? ordered[(idx + 1 + ordered.length) % ordered.length]!
        : ordered[(idx - 1 + ordered.length) % ordered.length]!
    void save(next)
    buttons[next]?.focus()
  })
}
