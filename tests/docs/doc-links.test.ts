// @vitest-environment node
/**
 * A document that names a file which is gone sends the next reader into a dead end.
 * Every living document may link and name (`src/lib/foo.ts`, `tests/foo`) only what exists.
 * docs/archive tells the past, and the blog links to addresses of the site: both are left out.
 */
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const root = process.cwd()
const PLACES = ['docs', 'src', 'tests', 'e2e', 'scripts', 'prisma', '.github']
const LEFT_OUT = /^(docs\/archive|src\/data\/blog)\//

/** They name files that are gone, or that an open branch takes away: repaired after the merges. */
const REPAIRED_LATER = [
  'docs/DESTINY_ENGINE_ARCHITECTURE.md',
  'docs/DESTINY_MATRIX.md',
  'docs/DOCS_INDEX.md',
  'docs/REFACTOR_PLAN.md',
  'docs/RUNBOOK.md',
  'docs/SOLAR_TIME_CONVENTION.md',
]

function livingDocuments(): string[] {
  const inside = PLACES.flatMap((place) =>
    fs
      .readdirSync(path.join(root, place), { recursive: true, encoding: 'utf8' })
      .map((name) => `${place}/${name.split(path.sep).join('/')}`)
  )
  return [...fs.readdirSync(root), ...inside].filter(
    (file) => file.endsWith('.md') && !LEFT_OUT.test(file) && !REPAIRED_LATER.includes(file)
  )
}

/** Links relative to the document, and paths of the repository in backticks. */
function deadReferences(file: string, text: string): string[] {
  const prose = text.replace(/```[\s\S]*?```/g, '')
  const links = [...prose.matchAll(/\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)]
    .map((match) => decodeURIComponent(match[1].split('#')[0]))
    .filter((link) => link && !/^(https?:|mailto:|tel:)/.test(link))
    .map((link) =>
      link.startsWith('/') ? link.slice(1) : path.posix.join(path.posix.dirname(file), link)
    )
  const named = [
    ...prose.matchAll(
      /`((?:src|tests|e2e|scripts|docs|prisma|public|\.github)\/[^`\s*{}<>…]+?)(?:[:#][^`]*)?`/g
    ),
  ].map((match) => match[1])
  return [...new Set([...links, ...named])].filter((name) => !fs.existsSync(path.join(root, name)))
}

describe('living documents', () => {
  it('name and link only what exists', () => {
    const problems = livingDocuments().flatMap((file) =>
      deadReferences(file, fs.readFileSync(path.join(root, file), 'utf8')).map(
        (name) =>
          `${file} names ${name}, which does not exist. Correct it, or move the document to docs/archive when it tells the past.`
      )
    )
    expect(problems, problems.join('\n')).toEqual([])
  })

  it('are really read, also those next to the code', () => {
    expect(livingDocuments()).toEqual(
      expect.arrayContaining(['README.md', 'docs/CODE_MAP.md', 'src/lib/api/README.md'])
    )
  })

  it('are reported when a link or a path is dead', () => {
    const text = [
      'See [the map](CODE_MAP.md), [old](GONE.md#top) and [site](https://example.com/x).',
      '`src/lib/gone/old.ts:12`, `src/lib/config/pricing.ts#CREDIT_PACKS`, `tests/gone`, `src/lib/*.ts`',
      '```\nsrc/in/an/example.ts\n```',
    ].join('\n')
    expect(deadReferences('docs/some.md', text)).toEqual([
      'docs/GONE.md',
      'src/lib/gone/old.ts',
      'tests/gone',
    ])
  })
})
