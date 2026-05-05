import {
  DEFAULT_ENHANCE_STRENGTH,
  type EnhanceMode,
  enhanceSrgbBytes,
} from './enhanceLms'

/**
 * Per-pixel LMS-based enhancement for `<canvas>` / `ImageData` (full quality vs HTML matrix approx).
 */
export function applyEnhanceImageData(
  imageData: ImageData,
  mode: Exclude<EnhanceMode, 'off'>,
  strength: number = DEFAULT_ENHANCE_STRENGTH,
): void {
  const d = imageData.data
  for (let i = 0; i < d.length; i += 4) {
    const [r, g, b] = enhanceSrgbBytes(d[i]!, d[i + 1]!, d[i + 2]!, mode, strength)
    d[i] = r
    d[i + 1] = g
    d[i + 2] = b
  }
}
