// Compare all four Cycles previews on the same blue as the storefront.
import sharp from 'sharp'
const width = 1840,
  height = 960
const layers = []
for (const [id, x, y, angle] of [
  ['fraise', 265, 441, -11],
  ['poire', 1578, 496, 11],
  ['orange', 1140, 419, 6],
  ['peche', 711, 531, 9],
]) {
  const { data, info } = await sharp('public/art/' + id + '.webp')
    .rotate(angle, { background: '#00000000' })
    .png()
    .toBuffer({ resolveWithObject: true })
  layers.push({
    input: data,
    left: Math.round(x - info.width / 2),
    top: Math.round(y - info.height / 2),
  })
}
await sharp({ create: { width, height, channels: 3, background: '#224afa' } })
  .composite(layers)
  .png()
  .toFile('validation/gamme.png')
