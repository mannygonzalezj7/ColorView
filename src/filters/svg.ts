/**
 * Build SVG feColorMatrix `values` attribute (20 numbers, 4×5 row-major).
 */
export function feColorMatrixValuesFromRgbMatrix(m: readonly number[]): string {
  const [m00, m01, m02, m10, m11, m12, m20, m21, m22] = m
  const row1 = [m00, m01, m02, 0, 0]
  const row2 = [m10, m11, m12, 0, 0]
  const row3 = [m20, m21, m22, 0, 0]
  const row4 = [0, 0, 0, 1, 0]
  return [...row1, ...row2, ...row3, ...row4].join(' ')
}
