// A small made-up repository for the tests of the lane.
import { createHash } from 'node:crypto'
import { expect } from 'vitest'

export const CARD = 'src/components/site/Card.tsx'
export const LOOK = 'src/components/site/Card.module.css'
export const TEST = 'tests/components/card.test.tsx'
export const CLOSED = [
  /^src\/lib\//,
  /^src\/components\/consent\//,
  /^\.github\//,
  /^scripts\//,
  /^prisma\//,
  /^CLAUDE\.md$/,
  /^package/,
]

export const MAIN: Record<string, string> = {
  [CARD]: `import { useState } from 'react'
import Link from 'next/link'
import styles from './Card.module.css'
export function Card({ mode }: { mode: string }) {
  const [open, setOpen] = useState(false)
  return (
    <div className={styles.card} data-mode={mode === 'day' ? 'd' : 'm'}>
      <h2>Your calender for today</h2>
      <Link href="/calendar">Open the calendar</Link>
      <Link href="/calender/how">How it works</Link>
      <Link href="/destiny-counselor" className={styles.buy}>Ask a question now</Link>
      <button onClick={() => setOpen(!open)}>More</button>
      {open ? <p>Details</p> : null}
    </div>
  )
}
`,
  [LOOK]: `.card { padding: 8px; width: 420px; white-space: nowrap; }
.buy { color: #111111; background: #ffffff; height: 48px; }
`,
  [TEST]: `import { it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Card } from '@/components/site/Card'
it('shows the details after the press', () => {
  render(<Card mode="day" />)
  screen.getByText('More').click()
  expect(screen.getByText('Details')).toBeInTheDocument()
  expect(screen.getByText('More')).toBeInTheDocument()
})
`,
  'src/app/calendar/page.tsx': 'export default function Page() { return null }\n',
  'src/app/calendar/how/page.tsx': 'export default function Page() { return null }\n',
  'src/app/pricing/page.tsx': 'export default function Page() { return null }\n',
  'src/app/fortune/[animal]/page.tsx': 'export default function Page() { return null }\n',
  'src/components/site/Row.tsx': 'export const Row = () => null\n',
  'src/lib/credits/price.ts': 'export const PRICE = 1\n',
  'src/components/consent/Banner.tsx': 'export const x = 1\n',
  '.github/workflows/lane.yml': 'name: lane\n',
  'scripts/lane/open.json': '{}\n',
  'package.json': '{ "name": "x" }\n',
  'prisma/schema.prisma': 'model B {}\n',
  'docs/reference/pages.md': 'One page.\n',
}

export type Files = Record<string, string>
export const sha = (text: string) => createHash('sha1').update(text).digest('hex')
export const treeOf = (files: Files, modes: Record<string, string> = {}) =>
  new Map(
    Object.entries(files).map(([file, text]) => [
      file,
      { mode: modes[file] ?? '100644', sha: sha(text) },
    ])
  )

/** Replaces exactly one place, so a case never passes because nothing was changed. */
export const swap = (file: string, from: string, to: string) => (files: Files) => {
  expect(files[file].split(from)).toHaveLength(2)
  files[file] = files[file].replace(from, () => to)
}
export const add = (file: string, text: string) => (files: Files) => {
  files[file] = (files[file] ?? '') + text
}
export const all =
  (...edits: ((files: Files) => void)[]) =>
  (files: Files) =>
    edits.forEach((edit) => edit(files))

export const NEW_TEST = `it('starts open', () => {
  render(<Card mode="day" />)
  expect(screen.getByText('Details')).toBeVisible()
})
`
