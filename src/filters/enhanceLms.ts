/**
 * Deficit-aware contrast enhancement (assistive aid — not clinical calibration).
 * Linear / LMS transforms follow common sRGB → XYZ → LMS practice; enhancement
 * pushes LMS coordinates away from each dichromacy confusion plane.
 */

export type EnhanceMode = 'off' | 'protanopia' | 'deuteranopia' | 'tritanopia'

export const ENHANCE_MODES: readonly EnhanceMode[] = [
  'off',
  'protanopia',
  'deuteranopia',
  'tritanopia',
]

/** Internal amplification 0..1 used by LMS steps (tuned for visibility without clipping). */
export const DEFAULT_ENHANCE_STRENGTH = 0.42

function srgbByteToLinear(u: number): number {
  const x = Math.min(255, Math.max(0, u)) / 255
  return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4)
}

function linearToSrgbByte(x: number): number {
  const c = Math.min(1, Math.max(0, x))
  const comp =
    c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055
  return Math.round(comp * 255)
}

/** Machado et al. style linear sRGB → LMS (Smith–Pokorny fundamentals, common in CVD tooling). */
const RGB_LINEAR_TO_LMS: readonly number[] = [
  0.210_656_79, 0.854_685_06, -0.045_029_43, 0.385_061_02, 0.771_781_04, -0.084_856_03,
  -0.051_847_56, -0.089_261_09, 1.007_054_78,
]

function invert3x3(m: readonly number[]): number[] {
  const [a, b, c, d, e, f, g, h, i] = m
  const det =
    a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g)
  if (Math.abs(det) < 1e-12) {
    throw new Error('singular matrix')
  }
  const invDet = 1 / det
  return [
    (e * i - f * h) * invDet,
    (c * h - b * i) * invDet,
    (b * f - c * e) * invDet,
    (f * g - d * i) * invDet,
    (a * i - c * g) * invDet,
    (c * d - a * f) * invDet,
    (d * h - e * g) * invDet,
    (b * g - a * h) * invDet,
    (a * e - b * d) * invDet,
  ]
}

const LMS_TO_RGB_LINEAR = invert3x3(RGB_LINEAR_TO_LMS)

function mulMatVec3(m: readonly number[], v: readonly [number, number, number]): [number, number, number] {
  return [
    m[0]! * v[0] + m[1]! * v[1] + m[2]! * v[2],
    m[3]! * v[0] + m[4]! * v[1] + m[5]! * v[2],
    m[6]! * v[0] + m[7]! * v[1] + m[8]! * v[2],
  ]
}

/** Linear sRGB (0–1) → LMS */
function rgbLinearToLms(lr: number, lg: number, lb: number): [number, number, number] {
  return mulMatVec3(RGB_LINEAR_TO_LMS, [lr, lg, lb])
}

/** LMS → linear sRGB (0–1) */
function lmsToRgbLinear(L: number, M: number, S: number): [number, number, number] {
  return mulMatVec3(LMS_TO_RGB_LINEAR, [L, M, S])
}

function enhanceLms(
  L: number,
  M: number,
  S: number,
  mode: Exclude<EnhanceMode, 'off'>,
  amp: number,
): [number, number, number] {
  let Lp = L
  let Mp = M
  let Sp = S

  if (mode === 'deuteranopia') {
    const d = L - M
    const k = amp * 0.55
    Lp = L + k * d
    Mp = M - k * d
  } else if (mode === 'protanopia') {
    const d = M - L
    const k = amp * 0.55
    Lp = L - k * d
    Mp = M + k * d
  } else if (mode === 'tritanopia') {
    const yel = (L + M) * 0.5
    const d = S - yel
    const k = amp * 0.5
    Sp = S + k * d
    Lp = L - k * 0.35 * d
    Mp = M - k * 0.35 * d
  }

  return [Lp, Mp, Sp]
}

/**
 * Full pipeline: sRGB bytes → enhance → sRGB bytes.
 */
export function enhanceSrgbBytes(
  r: number,
  g: number,
  b: number,
  mode: Exclude<EnhanceMode, 'off'>,
  strength: number = DEFAULT_ENHANCE_STRENGTH,
): [number, number, number] {
  const lr = srgbByteToLinear(r)
  const lg = srgbByteToLinear(g)
  const lb = srgbByteToLinear(b)
  let [L, M, S] = rgbLinearToLms(lr, lg, lb)
  ;[L, M, S] = enhanceLms(L, M, S, mode, strength)
  let [lr2, lg2, lb2] = lmsToRgbLinear(L, M, S)
  lr2 = Math.min(1, Math.max(0, lr2))
  lg2 = Math.min(1, Math.max(0, lg2))
  lb2 = Math.min(1, Math.max(0, lb2))
  return [linearToSrgbByte(lr2), linearToSrgbByte(lg2), linearToSrgbByte(lb2)]
}

function enhanceLinearRgb(
  lr: number,
  lg: number,
  lb: number,
  mode: Exclude<EnhanceMode, 'off'>,
  strength: number,
): [number, number, number] {
  let [L, M, S] = rgbLinearToLms(lr, lg, lb)
  ;[L, M, S] = enhanceLms(L, M, S, mode, strength)
  let [oLr, oLg, oLb] = lmsToRgbLinear(L, M, S)
  oLr = Math.min(1, Math.max(0, oLr))
  oLg = Math.min(1, Math.max(0, oLg))
  oLb = Math.min(1, Math.max(0, oLb))
  return [oLr, oLg, oLb]
}

/**
 * Best-effort **linear** RGB 3×3 for SVG `feColorMatrix` on the HTML subtree.
 * Columns are enhance(linear primaries); nonlinear true enhance ≠ matrix, but this
 * tracks LMS enhancement for typical UI colors.
 */
export function approximateRgbMatrixForHtml(
  mode: Exclude<EnhanceMode, 'off'>,
  strength: number = DEFAULT_ENHANCE_STRENGTH,
): readonly number[] {
  const c0 = enhanceLinearRgb(1, 0, 0, mode, strength)
  const c1 = enhanceLinearRgb(0, 1, 0, mode, strength)
  const c2 = enhanceLinearRgb(0, 0, 1, mode, strength)
  return [
    c0[0],
    c1[0],
    c2[0],
    c0[1],
    c1[1],
    c2[1],
    c0[2],
    c1[2],
    c2[2],
  ]
}

export function isEnhanceMode(s: string): s is EnhanceMode {
  return (ENHANCE_MODES as readonly string[]).includes(s)
}
