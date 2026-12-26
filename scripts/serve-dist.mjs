// Serves a production build the way Cloudflare Pages does, closely enough for performance and CSP tests:
// the build's _headers rules (CSP included), the SPA fallback from _redirects, a 404 for missing files with an
// extension, and gzip on text types only (Cloudflare leaves .glb / .hdr / octet-stream uncompressed).
//   node scripts/serve-dist.mjs [distDir=dist] [port=5190]
// Also importable: serveDist(dir, port) -> Promise<http.Server>
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { fileURLToPath } from 'node:url'

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2', '.wasm': 'application/wasm',
  '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream', '.hdr': 'application/octet-stream',
  '.ktx2': 'image/ktx2', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.mp4': 'video/mp4', '.webm': 'video/webm',
}
const COMPRESS = /^(text\/|application\/(json|javascript|manifest\+json|xml|wasm)|image\/svg)/

function parseHeaders(file) {
  const rules = []
  if (!fs.existsSync(file)) return rules
  let cur = null
  for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (!raw.trim() || raw.trim().startsWith('#')) continue
    if (!/^\s/.test(raw)) {
      cur = { re: new RegExp('^' + raw.trim().replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$'), headers: [] }
      rules.push(cur)
    } else if (cur) {
      const line = raw.trim()
      if (line.startsWith('!')) continue
      const i = line.indexOf(':')
      cur.headers.push([line.slice(0, i).trim(), line.slice(i + 1).trim()])
    }
  }
  return rules
}

export function serveDist(dir = 'dist', port = 5190) {
  const root = path.resolve(dir)
  const rules = parseHeaders(path.join(root, '_headers'))
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x')
    let rel = decodeURIComponent(url.pathname)
    let file = path.join(root, rel)
    if (!file.startsWith(root)) return res.writeHead(403).end()
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html')
    if (!fs.existsSync(file)) {
      // _redirects: /* /index.html 200 for routes; a missing file with an extension is a real 404
      if (path.extname(rel)) return res.writeHead(404, { 'Content-Type': 'text/plain' }).end('not found')
      file = path.join(root, 'index.html')
      rel = '/'
    }
    const headers = {}
    for (const r of rules) if (r.re.test(rel === '/' ? '/' : url.pathname)) for (const [k, v] of r.headers) headers[k] = headers[k] ? `${headers[k]}, ${v}` : v
    const type = TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream'
    headers['Content-Type'] = type
    let body = fs.readFileSync(file)
    if (COMPRESS.test(type) && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '') && body.length > 1024) {
      body = zlib.gzipSync(body, { level: 6 })
      headers['Content-Encoding'] = 'gzip'
      headers['Vary'] = 'Accept-Encoding'
    }
    headers['Content-Length'] = body.length
    res.writeHead(200, headers)
    res.end(req.method === 'HEAD' ? undefined : body)
  })
  return new Promise((resolve) => server.listen(port, () => resolve(server)))
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [dir = 'dist', port = '5190'] = process.argv.slice(2)
  await serveDist(dir, +port)
  console.log(`serving ${dir} on http://localhost:${port}`)
}
