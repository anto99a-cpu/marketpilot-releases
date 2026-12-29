import { defineConfig } from '@playwright/test'
export default defineConfig({ testDir: 'tests/e2e', timeout: 90000, workers: 3, fullyParallel: true, reporter: 'list', use: { trace: 'off' } })
