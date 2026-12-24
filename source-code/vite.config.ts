import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
//
// Frontend-only build: there is no backend and no API proxy. Every request the
// app makes is answered in the browser by the built-in demo backend (src/demo).
export default defineConfig({
  plugins: [react()],
  // relative asset paths: the build runs from the site root or any subfolder
  base: './',
  server: {
    port: 3000,
  },
  preview: {
    port: 3000,
  },
})
