import { browser, open } from './preview.mjs'
import assert from 'node:assert/strict'
const b = await browser()
const errors = []
const path = 'validation/studio/'
try {
  const page = await open(b, 1120, 700)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  const shadow = async () =>
    page.locator('.webgl .shadow').evaluateAll((els) =>
      els.map((el) => {
        const rect = el.getBoundingClientRect()
        return {
          x: rect.x + rect.width / 2,
          y: rect.y + rect.height / 2,
          width: rect.width,
          height: rect.height,
          alpha: Number(el.style.opacity),
        }
      }),
    )
  const shot = async (name) => {
    await page.screenshot({ path: path + name + '.png' })
    console.log(
      name,
      (await shadow()).filter((x) => x.alpha > 0),
    )
  }
  assert(await page.locator('.touch').isVisible())
  for (const step of [0, 25, 50, 75, 100]) {
    await page.evaluate(
      (step) =>
        window.scrollTo({
          top: (document.querySelector('.hero').offsetHeight * step) / 100,
          behavior: 'instant',
        }),
      step,
    )
    await page.waitForTimeout(900)
    await shot('scroll-' + step)
  }
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
  await page.waitForTimeout(800)
  const baseline = (await shadow())[0]
  assert(
    baseline.y > 560 && baseline.y < 655 && baseline.height < 100,
    'Shadow must sit below the can',
  )
  const area = page.locator('.touch')
  const bounds = await area.boundingBox()
  const x = bounds.x + bounds.width / 2,
    y = bounds.y + bounds.height / 2
  await page.keyboard.down('Shift')
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x - 73, y - 82, { steps: 3 })
  await page.mouse.up()
  await page.keyboard.up('Shift')
  await page.waitForTimeout(400)
  await shot('move')
  const raised = (await shadow())[0]
  assert(Math.abs(raised.x - baseline.x + 73) < 20)
  assert(raised.y < baseline.y - 42)
  assert(raised.height > baseline.height && raised.alpha < baseline.alpha)
  await area.press('0')
  await page.waitForTimeout(800)
  await area.press('-')
  await page.waitForTimeout(800)
  const away = (await shadow())[0]
  assert(away.width < 0.95 * baseline.width)
  await area.press('ArrowDown')
  await area.press('ArrowDown')
  await area.press('ArrowDown')
  await page.waitForTimeout(800)
  await shot('turn')
  const turned = (await shadow())[0]
  assert(turned.y < away.y - 40)
  await area.press('0')
  await page.waitForTimeout(800)
  const reset = (await shadow())[0]
  assert(Math.abs(reset.x - baseline.x) < 12 && Math.abs(reset.y - baseline.y) < 12)
  const slide = await page.evaluate(async () => {
    const visible = () =>
      Array.from(document.querySelectorAll('.webgl .shadow')).filter(
        (el) => Number(el.style.opacity) > 0.01,
      ).length
    document.querySelectorAll('.flavors button')[1].click()
    for (let i = 0; i < 30; i++) {
      await new Promise(requestAnimationFrame)
      if (visible() === 2) return true
    }
    return false
  })
  assert(slide, 'Two moving shadows expected during flavour change')
  await page.waitForTimeout(1400)
  await shot('orange')
  const after = await shadow()
  assert(after[1].alpha > 0.3 && after.filter((s) => s.alpha > 0).length === 1)
  assert.deepEqual(errors, [])
  console.log('Studio checks passed')
} finally {
  await b.close()
}
