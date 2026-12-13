import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 2012,
    strictPort: true,
    proxy: {
      '/api': {
        target: process.env.MAJORDOME_API_URL || 'http://127.0.0.1:1914',
        changeOrigin: true,
      },
    },
  },
})
