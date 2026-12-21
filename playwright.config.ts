import { defineConfig, devices } from '@playwright/test'

/** Подпапка GitHub Pages: проверяется та же сборка, что уходит на хостинг. */
const BASE_PATH = '/gektor-buyer-cabinet/'
const PORT = 4179
const OUT_DIR = 'node_modules/.tmp/e2e-dist'

export default defineConfig({
  testDir: 'e2e',
  testMatch: '*.e2e.ts',
  outputDir: 'node_modules/.tmp/e2e-results',
  fullyParallel: true,
  timeout: 15_000,
  expect: { timeout: 3_000 },
  use: { baseURL: `http://localhost:${PORT}${BASE_PATH}` },
  projects: [
    { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'iphone-webkit', use: { ...devices['iPhone 14'] } },
  ],
  webServer: {
    command: `npx vite build --outDir ${OUT_DIR} --emptyOutDir && npx vite preview --outDir ${OUT_DIR} --port ${PORT} --strictPort`,
    env: { BASE_PATH },
    url: `http://localhost:${PORT}${BASE_PATH}`,
  },
})
