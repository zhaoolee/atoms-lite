import http from 'node:http'
import { execFile } from 'node:child_process'
import { mkdtemp, readFile, writeFile, mkdir, rm, statfs } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { promisify, isDeepStrictEqual } from 'node:util'

const exec = promisify(execFile)
const limit = 4_000_000
const pathPattern = /^(?:[\p{L}\p{N}_-]+\/){0,6}[\p{L}\p{N}_-]+(?:\.[\w-]+)*\.(?:css|[jt]sx?|json|svg)$/u

async function bundle({ files, dependencies, lock }, signal) {
  const root = await mkdtemp('/tmp/project-')
  const options = {
    cwd: root, signal, killSignal: 'SIGKILL', maxBuffer: limit,
    env: { PATH: '/usr/local/bin:/usr/bin:/bin', HOME: root, TMPDIR: root },
  }
  try {
    const reuse = lock && isDeepStrictEqual(lock.packages?.['']?.dependencies, dependencies)
    const manifest = { private: true, type: 'module', dependencies }
    await writeFile(join(root, 'package.json'), JSON.stringify(manifest))
    if (reuse) await writeFile(join(root, 'package-lock.json'), JSON.stringify(lock))
    try {
      await exec('npm', [
        reuse ? 'ci' : 'install', '--registry=http://registry:8201', '--replace-registry-host=always',
        '--ignore-scripts', '--no-bin-links', '--no-fund', '--no-audit', '--prefer-offline',
        '--cache=/tmp/npm-cache', '--logs-max=0', '--fetch-retries=1', '--fetch-retry-mintimeout=500',
        '--fetch-timeout=25000',
      ], options)
    } catch (e) {
      if (signal.aborted) throw e
      const code = e.stderr?.match(/npm error code (\w+)/)?.[1]
      const hints = {
        ETARGET: '找不到指定的包版本', E404: '找不到指定的公开包',
        ERESOLVE: '依赖版本冲突', ENOSPC: '依赖体积超过构建空间限制',
      }
      return { error: 'npm 安装失败 · ' + (hints[code] || code || '请检查包名和版本') }
    }
    const resolved = await readFile(join(root, 'package-lock.json'), 'utf8')
    if (resolved.length > 750000) return { error: 'npm 依赖过多，请精简后重试。' }
    for (const [path, content] of Object.entries(files)) {
      // Never write user package scripts, lockfiles, configs or installed package paths.
      if (path === 'package.json') continue
      if ((path !== 'index.html' && !pathPattern.test(path)) || path.split('/').includes('node_modules')
          || /(^|\/)(package(-lock)?\.json|tsconfig\.json|jsconfig\.json|[^/]+\.config\.[^/]+)$/i.test(path)) {
        return { error: '构建文件路径无效' }
      }
      const target = join(root, path)
      await mkdir(dirname(target), { recursive: true })
      await writeFile(target, content, { flag: 'wx' })
    }
    // Stop TypeScript config discovery at the job boundary.
    await writeFile(join(root, 'tsconfig.json'), JSON.stringify({ compilerOptions: { jsx: 'react-jsx' } }))
    const { stdout } = await exec(process.execPath, [
      '--permission', '--allow-fs-read=/opt/runner', '--allow-fs-read=' + root,
      '--allow-child-process', '--allow-addons', '--allow-worker', '/opt/runner/compile.mjs',
    ], options)
    return { ...JSON.parse(stdout), lock: JSON.parse(resolved) }
  } finally {
    await rm(root, { recursive: true, force: true })
    // The cache is shared only for public package bytes. Reclaim it before it fills tmpfs.
    const { bsize, bavail, blocks } = await statfs('/tmp')
    if ((blocks - bavail) * bsize > 128 * 1024 * 1024) {
      await rm('/tmp/npm-cache', { recursive: true, force: true })
    }
  }
}

let busy = false
http.createServer(async (req, res) => {
  if (req.method !== 'POST' || req.url !== '/build') return res.writeHead(404).end()
  if (busy) return res.writeHead(503).end()
  busy = true
  const controller = new AbortController()
  res.once('close', () => controller.abort())
  const timeout = setTimeout(() => controller.abort(), 75000)
  const watchdog = setTimeout(() => process.exit(1), 80000)
  try {
    let body = ''
    req.setEncoding('utf8')
    for await (const chunk of req) {
      body += chunk
      if (body.length > limit) throw Error()
    }
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify(await bundle(JSON.parse(body), controller.signal)))
  } catch {
    res.end(JSON.stringify({ error: controller.signal.aborted ? '构建超时' : '构建失败，请检查项目文件和依赖大小。' }))
  } finally {
    clearTimeout(timeout)
    clearTimeout(watchdog)
    busy = false
  }
}).listen(8200, '0.0.0.0')
