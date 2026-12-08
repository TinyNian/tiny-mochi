#!/usr/bin/env node
// 零依赖本地预览静态服务器（支持 SPA/Demo 快速预览与禁缓存调试）
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DEFAULT_PORT = Number.parseInt(process.env.PORT || '8787', 10)

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.cjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon'
}

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0]
  let rel = decodeURIComponent(urlPath).replace(/^\/+/, '')
  if (!rel || rel === 'demo') rel = 'demo/index.html'
  if (rel.endsWith('/')) rel += 'index.html'

  const target = path.resolve(ROOT_DIR, rel)
  if (!target.startsWith(ROOT_DIR)) {
    res.writeHead(403)
    res.end('Forbidden')
    return
  }

  fs.stat(target, (err, st) => {
    if (err || !st.isFile()) {
      res.writeHead(404)
      res.end('Not Found')
      return
    }
    const ext = path.extname(target).toLowerCase()
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': 'no-store'
    })
    fs.createReadStream(target).pipe(res)
  })
})

function listenOn(port) {
  server.once('error', (err) => {
    if (err && err.code === 'EADDRINUSE') {
      listenOn(port + 1)
    } else {
      throw err
    }
  })
  server.listen(port, '127.0.0.1', () => {
    const addr = server.address()
    console.log(`tiny-mochi demo server listening at http://127.0.0.1:${addr.port}/demo/`)
  })
}

listenOn(DEFAULT_PORT)
