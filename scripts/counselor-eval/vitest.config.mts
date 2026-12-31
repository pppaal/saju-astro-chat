// Runs turns.eval.ts and nothing else. No setup file on purpose: tests/setup.ts puts made-up planet positions in place
// of the real ones.
import path from 'node:path'
import { defineConfig } from 'vitest/config'

const root = path.resolve(__dirname, '../..')

export default defineConfig({
  root,
  resolve: { alias: { '@': path.join(root, 'src') } },
  test: {
    environment: 'node',
    include: ['scripts/counselor-eval/turns.eval.ts'],
    testTimeout: 0,
    hookTimeout: 120_000,
    maxWorkers: 1,
  },
})
