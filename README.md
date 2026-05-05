# ColorView

Chrome extension (Manifest V3) that **helps distinguish confused colors** for users with **protanopia, deuteranopia, or tritanopia** by amplifying cone-opponent differences in **LMS space**. This is **enhancement for readability**, not a simulation of how others see the world, and **not medical advice**.

## Build and load

```bash
npm install
npm run build
```

Load the `dist` folder at `chrome://extensions` → **Developer mode** → **Load unpacked**.

For development with HMR: `npm run dev` ([CRXJS](https://crxjs.dev/vite-plugin)).

## Behavior

- **Toolbar popup:** mutually exclusive **Off**, **Protanopia**, **Deuteranopia**, **Tritanopia**. Choice is stored as `colorview.enhanceMode` in `chrome.storage.local`.
- **HTML / CSS paints:** A fast **linear RGB approximation** (`feColorMatrix` on `<html>`) derived from the same LMS enhancement applied to primaries. It is weaker than full per-pixel math but keeps the whole page responsive.
- **`<img>`:** When an image scrolls into view, the extension draws it to a canvas, runs **full LMS enhancement** per pixel (`src/filters/enhanceLms.ts` → `src/filters/pixels.ts`), and overlays a matching canvas. Cross-origin images use the service worker **`fetch` → blob URL** path (`src/content/imageBlob.ts`) so pixels can be read without canvas taint.
- **Fallback:** If pixels cannot be read and fetch fails, the image falls back to the same SVG **filter URL** as the page (approximate enhancement).

## Permissions

- **`storage`:** persist the selected mode.
- **`scripting`:** reserved for future use.
- **`host_permissions` / `<all_urls>`:** lets the service worker **fetch** image URLs for untainted bitmaps.

## Theory (short)

Cone fundamentals are approximated with a linear **sRGB → LMS** transform (Machado-style matrices common in CVD tooling). For each deficit, differences along the relevant **confusion-opponent** direction are amplified while limiting clipping. See F. Viénot et al. on dichromacy planes; daltonization literature (e.g. Rasche et al.) discusses richer neighborhood-based methods—this implementation uses a **global per-pixel LMS remap** plus an HTML matrix approximation for performance.

## Limitations

- Enhancement quality varies by image; **local** red/green boundaries are harder than **global** hue separation without neighborhood operators.
- **Video / WebGL / DRM:** not processed frame-by-frame; page-level filter may still affect some layers.
- **Migration:** Older installs used `colorview.filter`; on update, protanopia/deuteranopia/tritanopia map into **enhance** modes; other values become **off**.

## Layout

| Path | Role |
|------|------|
| [`src/filters/enhanceLms.ts`](src/filters/enhanceLms.ts) | LMS pipeline, enhancement, HTML approximate matrix |
| [`src/filters/pixels.ts`](src/filters/pixels.ts) | `ImageData` enhancement |
| [`src/content/index.ts`](src/content/index.ts) | SVG filter + storage |
| [`src/content/imagePipeline.ts`](src/content/imagePipeline.ts) | Images: intersection observer, canvas overlay |
| [`src/popup/`](src/popup/) | Mode toggles |
