#!/usr/bin/env node
/**
 * The database step of `npm run vercel-build`, called before `next build`.
 *
 * Only the live build changes the database: VERCEL_ENV must be exactly "production". Any other
 * build says in one line that it leaves the step out, and goes on.
 *
 * In the live build the commands run in this order, with the environment and the log of the build.
 * The first one that fails stops the build with its exit code, so a new site never starts on a
 * database that is not ready for it.
 */
import { spawnSync } from 'node:child_process'

const COMMANDS = [
  'node scripts/prisma-migrate-recovery.js',
  'prisma migrate deploy',
  'node scripts/prisma-schema-verify.js',
]

const target = process.env.VERCEL_ENV

if (target !== 'production') {
  const found = target === undefined ? 'not set' : JSON.stringify(target)
  console.log(
    `[vercel-db-step] Database step left out. It runs when VERCEL_ENV is exactly "production"; here it is ${found}.`
  )
  process.exit(0)
}

for (const command of COMMANDS) {
  const { status, signal, error } = spawnSync(command, { shell: true, stdio: 'inherit' })
  if (status !== 0) {
    const reason = error?.message ?? signal ?? `exit code ${status}`
    console.error(`[vercel-db-step] The build stops here: "${command}" failed (${reason}).`)
    process.exit(status || 1)
  }
}
