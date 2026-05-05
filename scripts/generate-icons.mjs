import fs from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'

const root = process.cwd()
const pngInput = path.join(root, 'public', 'icons', 'icon-source.png')
const svgInput = path.join(root, 'public', 'icons', 'icon.svg')
const input = await fs
  .stat(pngInput)
  .then(() => pngInput)
  .catch(() => svgInput)
const outDir = path.join(root, 'public', 'icons')

await fs.mkdir(outDir, { recursive: true })

const sizes = [16, 48, 128]
for (const size of sizes) {
  const outPath = path.join(outDir, `icon-${size}.png`)
  await sharp(input, { density: 256 })
    .resize(size, size, { fit: 'contain' })
    .png()
    .toFile(outPath)
  console.log('wrote', outPath)
}

