// The only service with outbound access in the build pipeline. Never forward headers,
// query strings, redirects or arbitrary URLs supplied by the package manager.
import http from 'node:http'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'

const route = /^\/(?:@[\w.-]+(?:%2f|\/))?[\w~-][\w.~-]*(?:\/-\/[\w.+~-]+\.tgz)?$/i
http.createServer(async (req, res) => {
  if (req.method !== 'GET' || !route.test(req.url) || req.url.length > 512) {
    return res.writeHead(403).end()
  }
  try {
    const result = await fetch('https://registry.npmjs.org' + req.url, {
      redirect: 'error',
      signal: AbortSignal.timeout(25000),
      headers: { Accept: 'application/vnd.npm.install-v1+json, application/json' },
    })
    if (!result.ok) return res.writeHead(result.status).end()
    res.writeHead(200, {
      'Content-Type': result.headers.get('content-type') || 'application/octet-stream',
      'Cache-Control': 'public, max-age=300',
    })
    await pipeline(Readable.fromWeb(result.body), res)
  } catch {
    if (!res.headersSent) res.writeHead(502)
    res.end()
  }
}).listen(8201, '0.0.0.0')
