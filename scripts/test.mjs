import { browser, open } from './preview.mjs'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const catalog = JSON.parse(readFileSync('app/products.json'))
const glb = readFileSync('public/models/canette.glb')
assert.equal(glb.toString('utf8', 0, 4), 'glTF')
const json = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)))
assert.equal(json.meshes.length, 4)
assert(json.extensionsUsed?.includes('EXT_meshopt_compression'))
assert(json.materials.find((m) => m.name === 'Encre'))
const isWebp = (buf) =>
  buf.toString('utf8', 0, 4) === 'RIFF' && buf.toString('utf8', 8, 12) === 'WEBP'
assert(isWebp(readFileSync('public/models/drops.webp')))
for (const { id } of catalog) {
  assert(isWebp(readFileSync('public/models/' + id + '.webp')))
}
console.log('GLB partagé et textures WebP vérifiés')
const b = await browser()
try {
  const page = await open(b, 1440, 900)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const btn = (name) => page.getByRole('button', { name, exact: true })
  const shot = async (name) => {
    await page.screenshot({ path: 'validation/' + name + '.png' })
    console.log(name)
  }
  const area = page.locator('.touch')
  assert(await area.isVisible())
  assert(await page.locator('canvas').count())
  await shot('bureau')
  const initialSize = await page.locator('canvas').evaluate((c) => [c.width, c.height])
  const bounds = await area.boundingBox()
  const x = bounds.x + bounds.width / 2,
    y = bounds.y + bounds.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 105, y + 89, { steps: 4 })
  await page.waitForTimeout(130)
  const duringRotation = await page.locator('canvas').evaluate((c) => [c.width, c.height])
  assert.deepEqual(duringRotation, initialSize, 'Canvas resolution must not drop during rotation')
  await page.mouse.up()
  await btn('Zoom avant').click()
  await btn('Mode déplacement').click()
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x - 60, y - 40)
  await page.mouse.up()
  await shot('rotation')
  await btn('Réinitialiser la vue').click()
  assert(await btn('Mode déplacement').isVisible())
  await page.locator('.purchase .quantity button').last().click()
  await page.locator('.purchase .primary').click()
  assert.equal(await page.locator('dialog output').textContent(), '2')
  assert.equal(await page.locator('.summary b').last().textContent(), '7,00 €')
  await btn('Fermer le panier').click()
  await page.evaluate(() => {
    for (const k of [1, 2, 0, 3, 1]) document.querySelectorAll('.flavors button')[k].click()
  })
  assert.equal(await page.locator('h1').getAttribute('aria-label'), 'Orange Sanguine')
  await page.waitForTimeout(1000)
  await page.locator('.purchase .primary').click()
  assert.equal(await page.locator('.summary b').last().textContent(), '10,20 €')
  await shot('panier')
  await btn('Supprimer Pêche Blanche').click()
  await page.keyboard.press('Escape')
  await page.reload()
  await page.waitForSelector('.touch[tabindex="0"]', { timeout: 60000 })
  assert.equal(await page.locator('.bag span').textContent(), '1')
  await btn('Parfum suivant').click()
  await page.waitForTimeout(1200)
  await shot('orange')
  await page.locator('.down').click()
  await page.waitForTimeout(1650)
  await shot('details')
  await page.locator('#histoire').scrollIntoViewIfNeeded()
  await page.waitForTimeout(900)
  await shot('histoire')
  assert(await page.locator('.pin').evaluate((el) => el.getBoundingClientRect().bottom < 50))
  await page.locator('summary').first().click()
  assert(await page.locator('details[open] p').isVisible())
  await page.close()
  const m = await open(b, 390, 844)
  assert(await m.locator('.touch').isVisible())
  m.on('pageerror', (e) => errors.push(e.message))
  await m.screenshot({ path: 'validation/mobile.png' })
  const cdp = await m.context().newCDPSession(m)
  const send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
  await send('touchStart', [
    { x: 142, y: 233 },
    { x: 204, y: 237 },
  ])
  await send('touchMove', [
    { x: 110, y: 230 },
    { x: 228, y: 237 },
  ])
  await send('touchEnd', [])
  assert.equal(await m.evaluate(() => window.scrollY), 0)
  await m.getByRole('button', { name: 'Réinitialiser la vue' }).tap()
  for (const p of catalog) {
    await m.getByRole('button', { name: p.name, exact: true }).tap()
    assert.equal(await m.locator('h1').getAttribute('aria-label'), p.name)
    assert(await m.locator('h1').evaluate((el) => el.getBoundingClientRect().right < innerWidth))
  }
  await m.locator('.purchase .primary').tap()
  assert(await m.locator('dialog').isVisible())
  assert.deepEqual(errors, [])
  console.log('Panier, défilement, gestes et sélection vérifiés')
} finally {
  await b.close()
}
