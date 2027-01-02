#!/usr/bin/env node
/**
 * The database step of `npm run vercel-build`, called before `next build`.
 *
 * A test build never changes the database: with any VERCEL_ENV other than exactly "production" the
 * build says in one line that it leaves the step out, and goes on. The host must hand over VERCEL_ENV
 * (project settings, "Automatically expose System Environment Variables").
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

if (!target) {
  console.warn(
    '[vercel-db-step] VERCEL_ENV is not set. Switch on "Automatically expose System Environment Variables" in the project settings. The database step runs.'
  )
} else if (target !== 'production') {
  console.log(
    `[vercel-db-step] Database step left out. It runs when VERCEL_ENV is exactly "production"; here it is ${JSON.stringify(target)}.`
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
