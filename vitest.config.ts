import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
export default defineConfig({ resolve: { alias: { '#shared': fileURLToPath(new URL('./shared', import.meta.url)) } }, test: { env: { APP_ENV: 'test', TELEGRAM_NOTIFICATION_MODE: 'mock', ALLOW_LOCAL_REAL_TELEGRAM: 'false' }, testTimeout: 45000, hookTimeout: 30000, maxWorkers: 2 } })
