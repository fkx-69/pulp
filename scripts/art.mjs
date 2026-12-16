import { character } from './fruit.mjs'
import { readFileSync, writeFileSync } from 'node:fs'
import opentype from 'opentype.js'
import sharp from 'sharp'
const wine = '#100c18',
  cream = '#fff9e8'
const p = (d, fill) => `<path d="${d}" fill="${fill}"/>`
const g = (transform, body, stroke = 'none', width = 0) =>
  `<g transform="${transform}" stroke="${stroke}" stroke-width="${width}" stroke-linejoin="round">${body}</g>`
const products = JSON.parse(readFileSync('app/products.json'))
function svg(w, h, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`
}
function font(id) {
  return opentype.loadSync(`node_modules/@fontsource/${id}/files/${id}-latin-400-normal.woff`)
}
const script = font('anton'),
  block = font('barlow-condensed')
// Outline first so printed lettering doesn't depend on fonts on the render host.
function lettering(
  text,
  x,
  y,
  width,
  height,
  fill = wine,
  f = block,
  spacing = 0,
  stroke = 'none',
  sw = 0,
) {
  const outline = f.getPath(text, 0, 0, 100, { letterSpacing: spacing }),
    b = outline.getBoundingBox()
  return g(
    `translate(${x - width / 2} ${y}) scale(${width / (b.x2 - b.x1)} ${height / (b.y2 - b.y1)}) translate(${-b.x1} ${-b.y1})`,
    p(outline.toPathData(2), fill),
    stroke,
    sw,
  )
}
const logo =
  lettering('PULP!', 380, 5, 689, 343, wine, script, -0.025) +
  lettering('®', 787, 11, 82, 82, wine, script)
writeFileSync('public/art/logo.svg', svg(900, 360, g('translate(67 0) skewX(-11)', logo)))
writeFileSync(
  'public/art/icon.svg',
  svg(
    100,
    100,
    `<rect width="100" height="100" rx="23" fill="#ffdb18"/>` +
      g('translate(7 0) skewX(-10)', lettering('P', 50, 13, 49, 74, '#100c18', script)),
  ),
)
for (const [i, d] of products.entries()) {
  const ingredients = d.ingredients.toUpperCase()
  let bars = ''
  for (let k = 0; k < 118; k += 3)
    bars += `<rect x="${195 + k * 3}" y="1070" width="${2 + ((k * 43) % 6)}" height="166" fill="${wine}"/>`
  const back =
    lettering('PULP!', 380, 297, 474, 218, wine, script, -0.016) +
    lettering(ingredients, 380, 597, 500, 36) +
    lettering('SANS SUCRES AJOUTÉS', 380, 665, 363, 33) +
    lettering('À SERVIR BIEN FRAIS', 380, 738, 323, 31) +
    lettering('330 ML    •    ALU RECYCLABLE', 380, 953, 477, 32) +
    bars +
    lettering('3 768012 00000' + i, 370, 1255, 344, 26) +
    lettering('VALEURS NUTRITIONNELLES', 2010, 470, 454, 33) +
    lettering('POUR 100 ML', 2010, 536, 218, 27) +
    lettering(`ÉNERGIE      ${d.energy} KCAL`, 2010, 680, 326, 36) +
    lettering(`DONT SUCRES      ${d.sugars} G`, 2010, 753, 326, 32) +
    lettering('100 % FRUIT', 2010, 1072, 406, 113, wine, script)
  const sparkle = p('M0 -30Q3 -2 25 0Q3 4 0 30Q-4 3 -25 0Q-4 -2 0 -30Z', wine)
  const bolt = p('M-8 -40H23L1 -8L19 -8L-18 42L-7 5L-21 5Z', wine)
  const accents =
    [
      [907, 232],
      [1493, 232],
      [742, 621],
      [1696, 657],
      [760, 1140],
      [1620, 1181],
      [841, 1330],
      [1559, 1330],
    ]
      .map(([x, y]) => g(`translate(${x} ${y})`, sparkle))
      .join('') +
    [
      [936, 708, -28],
      [1482, 714, 20],
      [1634, 1061, 31],
      [775, 762, -10],
    ]
      .map(([x, y, a]) => g(`translate(${x} ${y}) rotate(${a})`, bolt))
      .join('')
  const mark = g(
    'translate(1199 474) skewX(-11) rotate(-3)',
    lettering('PULP!', 0, -168, 852, 340, wine, script, -0.002, wine, 2.6),
  )
  const mascot = character(i, d.can)
  writeFileSync('public/art/' + d.id + '.svg', svg(346, 224, g('translate(173 110)', mascot)))
  const body =
    `<rect width="2400" height="1600" fill="${d.can}"/>` +
    back +
    accents +
    mark +
    lettering('100% PUR JUS', 1200, 201, 506, 56, wine, script, 0.09) +
    g('translate(1195 960) scale(2.61 2.56) rotate(-6)', mascot) +
    `<ellipse cx="1200" cy="1330" rx="327" ry="76" fill="${wine}"/>` +
    lettering(d.name.toUpperCase(), 1200, 1295, 518, 66, cream, script, 0.012) +
    lettering(
      '330 ML    •    SANS SUCRES AJOUTÉS    •    PUR JUS',
      1200,
      1431,
      617,
      30,
      wine,
      script,
      0.057,
    )
  const file = svg(2400, 1600, body)
  writeFileSync(`textures/${d.id}.svg`, file)
  await sharp(Buffer.from(file)).png().toFile(`textures/${d.id}.png`)
}
