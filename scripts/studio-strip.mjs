// Fixed-size crops of the unmodified browser screenshots, centred on the tracked product.
import sharp from 'sharp'
const folder = 'validation/studio/'
const width = 390,
  height = 582,
  gap = 4
const columns = []
for (const step of [0, 25, 50, 75, 100]) {
  const t = step / 100
  const center = 1120 * (0.658 - 0.4 * t * t * (3 - 2 * t))
  const input = await sharp(folder + 'scroll-' + step + '.png')
    .extract({ left: Math.round(center - width / 2), top: 56, width, height })
    .png()
    .toBuffer()
  columns.push({ input, top: 0, left: (width + gap) * columns.length })
}
await sharp({
  create: { width: (width + gap) * columns.length - gap, height, channels: 3, background: '#fff' },
})
  .composite(columns)
  .png()
  .toFile(folder + 'transition.png')
