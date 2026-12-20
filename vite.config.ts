import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

/** BASE_PATH задаёт подпапку хостинга, например /gektor/ для GitHub Pages. */
export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
  plugins: [react()],
})
