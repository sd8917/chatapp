import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The dev server forwards API, image and socket traffic to the Node server on :5000,
// so the browser only ever talks to one origin.
const target = 'http://localhost:5000'

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    proxy: {
      '/api': target,
      '/media': target,
      '/socket.io': { target, ws: true },
    },
  },
})
