import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
const cached =
  process.env.HOME +
  '/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell'
export async function browser() {
  return await chromium.launch({
    executablePath: existsSync(cached) ? cached : undefined,
    args: ['--enable-unsafe-swiftshader', '--no-sandbox'],
  })
}
export async function open(b, width, height) {
  const page = await b.newPage({
    viewport: { width, height },
    isMobile: width < 820,
    hasTouch: width < 820,
  })
  page.on('pageerror', (err) => console.error(err))
  page.on('console', (m) => {
    if (['error', 'warning'].includes(m.type())) console.log(m.text().slice(0, 250))
  })
  await page.goto(process.env.URL || 'http://localhost:3001')
  await page
    .waitForSelector('.touch[tabindex="0"]', { timeout: 30000 })
    .catch(() => console.log('No WebGL'))
  await page.waitForTimeout(850)
  return page
}
if (process.argv[1].endsWith('preview.mjs')) {
  const b = await browser()
  for (const size of process.argv.slice(2)) {
    const [w, h] = size.split('x').map(Number)
    const page = await open(b, w, h)
    await page.screenshot({ path: '/tmp/web' + w + '.png' })
    await page.close()
  }
  await b.close()
}
