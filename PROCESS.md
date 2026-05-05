# PROCESS — How ColorView Works

ColorView is a Chrome Extension (MV3) that provides **contrast-enhancing color remapping** for users with:

- **Protanopia** (L-cone deficiency)
- **Deuteranopia** (M-cone deficiency)
- **Tritanopia** (S-cone deficiency)

This is **not a simulation** of how others see. Instead, it attempts to **increase separability** between colors that are often confused under a selected dichromacy.

## High-level architecture

### 1) Mode selection + persistence

- The user picks one mode: `off | protanopia | deuteranopia | tritanopia`.
- The selection is stored in `chrome.storage.local` under:
  - `colorview.enhanceMode`

### 2) Two rendering paths (materialized CSS + images)

ColorView applies enhancement through **two parallel strategies**:

1. **HTML/CSS:** computed colors (`color`, backgrounds, border colors) are **materialized** as inline `!important` styles using the same LMS enhancement as pixels—there is **no** global `filter` on `<html>` when enhancement is on (avoids stacking with per-element colors). Dynamic DOM gets a debounced re-pass.
2. **Images:** when `<img>` elements are visible, draw them to a canvas and apply **per-pixel LMS remapping**, with an optional **SVG `feColorMatrix` fallback** (`url(#…)`) on the image when canvas read fails. The hidden SVG filter definition stays in the document for that fallback.

This split keeps the extension responsive on real sites while still improving photo/image readability.

## Cosmos-style pinned UI (overlay)

Chrome toolbar popups cannot be pinned to the screen corner. So ColorView uses an **in-page overlay HUD** that is injected via a content script and rendered inside a **Shadow DOM** to avoid CSS collisions.

- The overlay is positioned at the top-right of the webpage:
  - `position: fixed; top: 16px; right: 16px; z-index: 2147483647;`
- Clicking the extension icon toggles the overlay.
- The overlay animates open/close with a top-right origin.

## The enhancement math (formulas)

Color enhancement is implemented in `src/filters/enhanceLms.ts`.

### Step A — sRGB to linear RGB

Input pixels are sRGB bytes \(R_s, G_s, B_s\) in \([0, 255]\).

Normalize to \([0,1]\):

\[
c_s = \\frac{C_s}{255}
\]

Convert sRGB to linear:

\[
C = 
\\begin{cases}
\\frac{c_s}{12.92} & c_s \\le 0.04045 \\\\
\\left(\\frac{c_s + 0.055}{1.055}\\right)^{2.4} & c_s > 0.04045
\\end{cases}
\]

Do this for \(R, G, B\) to get linear RGB \((R, G, B)\).

### Step B — linear RGB to LMS

We approximate cone responses using a linear transform:

\[
\\begin{bmatrix}
L \\\\ M \\\\ S
\\end{bmatrix}
=
\\mathbf{M}_{rgb\\to lms}
\\begin{bmatrix}
R \\\\ G \\\\ B
\\end{bmatrix}
\]

ColorView uses a commonly used “Machado-style” matrix (a Smith–Pokorny–like LMS basis frequently used in CVD tooling):

\[
\\mathbf{M}_{rgb\\to lms}=
\\begin{bmatrix}
0.21065679 & 0.85468506 & -0.04502943 \\\\
0.38506102 & 0.77178104 & -0.08485603 \\\\
-0.05184756 & -0.08926109 & 1.00705478
\\end{bmatrix}
\]

### Step C — deficit-aware opponent “push”

The core idea: for a selected deficit, amplify differences along the axis that is typically “collapsed” by that dichromacy.

ColorView uses a lightweight global remapping (not neighborhood-based daltonization):

#### Deuteranopia enhancement (M-deficient)

Let \(d = L - M\). Then:

\[
L' = L + k d
\\qquad
M' = M - k d
\\qquad
S' = S
\]

#### Protanopia enhancement (L-deficient)

Let \(d = M - L\). Then:

\[
L' = L - k d
\\qquad
M' = M + k d
\\qquad
S' = S
\]

#### Tritanopia enhancement (S-deficient)

Let \(y = \\frac{L+M}{2}\) and \(d = S - y\). Then:

\[
S' = S + k d
\\qquad
L' = L - 0.35 k d
\\qquad
M' = M - 0.35 k d
\]

Here \(k\) is a strength coefficient (ColorView’s current default is `DEFAULT_ENHANCE_STRENGTH`).

### Step D — LMS back to linear RGB

We invert the LMS matrix:

\[
\\begin{bmatrix}
R' \\\\ G' \\\\ B'
\\end{bmatrix}
=
\\mathbf{M}_{lms\\to rgb}
\\begin{bmatrix}
L' \\\\ M' \\\\ S'
\\end{bmatrix}
\]

ColorView computes \(\\mathbf{M}_{lms\\to rgb} = \\mathbf{M}_{rgb\\to lms}^{-1}\) at runtime (a standard 3×3 inverse).

Then clamp \(R',G',B'\) to \([0,1]\).

### Step E — linear RGB back to sRGB

Convert linear to sRGB:

\[
c_s =
\\begin{cases}
12.92 C & C \\le 0.0031308 \\\\
1.055 C^{1/2.4} - 0.055 & C > 0.0031308
\\end{cases}
\]

Convert back to bytes:

\[
C_s = \\mathrm{round}(255 \\cdot c_s)
\]

## How HTML/CSS is handled (SVG approximation)

Full LMS enhancement is **nonlinear** (because of sRGB gamma), so it isn’t perfectly representable as a single linear 3×3 matrix.

To keep the whole page fast, ColorView creates an **approximate** linear RGB matrix for HTML by applying the enhancement pipeline to the **linear primaries**:

- \(f([1,0,0])\\rightarrow c_0\)
- \(f([0,1,0])\\rightarrow c_1\)
- \(f([0,0,1])\\rightarrow c_2\)

Then it assembles the 3×3 matrix with those as columns:

\[
\\mathbf{A} = [c_0\\; c_1\\; c_2]
\]

This approximation is applied via SVG `feColorMatrix` to `html`:

- Fast
- Works on most painted content
- Not identical to true per-pixel LMS enhancement (but directionally consistent)

## Scientific / technical sources (cited)

This project follows common practice in accessibility + CVD tooling:

- **Viénot, Brettel, Mollon (1999)** — describes dichromat display checking and confusion-line style models.  
  “Digital video colourmaps for checking the legibility of displays by dichromats,” *Color Research & Application*, 1999.

- **Machado et al. (2009)** — widely cited approach for physiologically-based transforms used in many open-source CVD tools (often as matrices or LMS-like transforms).  
  Machado, Oliveira, Fernandes, “A Physiologically-based Model for Simulation of Color Vision Deficiency,” *IEEE TVCG*, 2009.

- **Daltonization literature** (context): neighborhood-aware methods improve edge contrast but cost more; ColorView currently uses a global remap.  
  (Example: Rasche et al., daltonization methods—useful background on enhancement vs simulation.)

## Limitations and why (important)

- This is a **global enhancement**. The best results for “red next to green” boundaries typically come from **local / neighborhood** methods; those are more complex and heavier.
- Some content types (video, WebGL/DRM surfaces) won’t be enhanced per-frame; the page-level transform may not affect every composited layer.
- Cross-origin images may fail pixel reads; ColorView falls back to the page’s SVG approximation when canvas processing can’t run.

