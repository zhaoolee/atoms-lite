import { defineConfig } from 'vite'

export default defineConfig({
  server: {
    strictPort: true,
    allowedHosts: ['web'],
    proxy: { '/api': { target: 'http://api:8000' } },
    watch: { usePolling: true, interval: 600 },
  },
})
