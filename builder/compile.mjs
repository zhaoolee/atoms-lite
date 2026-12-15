import { build } from 'vite'

const root = process.cwd()
try {
  const result = await build({
    root,
    base: './',
    configFile: false,
    envFile: false,
    publicDir: false,
    server: { fs: { allow: [root] } },
    logLevel: 'silent',
    esbuild: { jsx: 'automatic' },
    css: { postcss: { plugins: [] } },
    build: {
      write: false,
      modulePreload: false,
      cssCodeSplit: false,
      assetsInlineLimit: () => true,
      rollupOptions: { output: { inlineDynamicImports: true } },
    },
  })
  const files = {}
  for (const item of result.output) {
    if (item.fileName !== 'index.html' && !/\.(js|css)$/.test(item.fileName)) {
      throw new Error('不支持独立的二进制构建产物')
    }
    files[item.fileName] = item.type === 'chunk' ? item.code : Buffer.from(item.source).toString()
  }
  if (!files['index.html'] || !result.output.some(item => item.type === 'chunk' && item.isEntry)) {
    throw new Error('请在 index.html 中引用 type="module" 的入口脚本')
  }
  process.stdout.write(JSON.stringify({ files }))
} catch (error) {
  const reason = error.message.replaceAll(root + '/', '').split('\n').slice(0, 3).join(' ').slice(0, 300)
  process.stdout.write(JSON.stringify({ error: 'Vite 构建失败 · ' + reason }))
}
