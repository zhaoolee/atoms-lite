// Isolated from the model, database, and API credentials. No host directory mounted.
import http from 'node:http'
import { chromium } from 'playwright'

async function check(html) {
  const browser = await chromium.launch({
    timeout: 8000,
    executablePath: process.env.CHROMIUM_PATH || undefined,
  })
  try {
    const page = await browser.newPage({ javaScriptEnabled: true, serviceWorkers: 'block' })
    await page.route('**/*', route => route.abort())
    const errors = []
    page.on('pageerror', e => errors.push(e.name))
    await page.setContent('<iframe sandbox="allow-scripts" width="1120" height="780"></iframe>')
    // Wait for linked styles and deferred scripts before checking the generated page.
    await page.locator('iframe').evaluate((frame, src) => new Promise(resolve => {
      frame.addEventListener('load', () => resolve(), { once: true })
      frame.srcdoc = src
    }), html, { timeout: 5000 })
    const body = page.frameLocator('iframe').locator('body')
    await body.waitFor({ state: 'visible', timeout: 3500 })
    const result = await body.evaluate(el => ({
      visible: Boolean(el.innerText.trim() || el.querySelector('canvas, svg, img')),
      title: el.ownerDocument.title.slice(0, 64)
    }))
    if (errors.length) return { error: '页面脚本异常 (' + errors[0] + ')' }
    return result.visible ? result : { error: '首页没有可见内容' }
  } finally {
    await browser.close()
  }
}

let busy = false
http.createServer(async (req, res) => {
  res.setHeader('Content-Type', 'application/json')
  if (req.method !== 'POST' || req.url !== '/check') return res.writeHead(404).end()
  if (busy) return res.writeHead(503).end()
  busy = true
  const watchdog = setTimeout(() => process.exit(1), 18000)
  try {
    let source = ''
    req.setEncoding('utf8')
    for await (const chunk of req) {
      source += chunk
      if (source.length > 3000000) throw new Error()
    }
    res.end(JSON.stringify(await check(source)))
  } catch {
    res.end(JSON.stringify({ error: '页面未在限定时间内正常加载' }))
  } finally {
    clearTimeout(watchdog)
    busy = false
  }
}).listen(8100, '0.0.0.0')
