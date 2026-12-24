// @vitest-environment node
/**
 * docs/CODE_MAP.md is where a newcomer starts, so it must fit the code: every folder of src has
 * an entry, and every path, name, command and scheduled job in an entry exists.
 * The written part is docs/code-map/areas.json. A failure says what to correct.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { AREAS_FILE, loadCodeMap, type CodeMapData } from '../../scripts/docs/codeMap'
import { brokenEntries, foldersWithoutArea } from '../../scripts/docs/codeMapCheck'
import { buildImportGraph, type ImportGraph } from '../../scripts/docs/importGraph'

const root = process.cwd()
let graph: ImportGraph
let data: CodeMapData

beforeAll(() => {
  graph = buildImportGraph(root)
  data = loadCodeMap(root)
}, 120_000)

/** Fails with the sentences themselves, not with a comparison of two lists. */
const expectNone = (problems: string[]) => expect(problems, problems.join('\n')).toEqual([])

describe('code map', () => {
  it('has an entry for every folder of src', () => {
    expectNone(foldersWithoutArea(data, graph))
  })

  it('names only what exists', () => {
    expectNone(brokenEntries(root, data, graph))
  }, 60_000)
})

describe('the check itself finds', () => {
  const withArea = (change: Partial<CodeMapData['areas'][number]>): CodeMapData => ({
    ...data,
    areas: [{ ...data.areas[0], ...change }, ...data.areas.slice(1)],
  })
  const problems = (changed: CodeMapData) => brokenEntries(root, changed, graph).join('\n')

  it('a new folder nobody described', () => {
    const files = [...graph.files, 'src/lib/brandNew/thing.ts', 'src/app/api/brand-new/route.ts']
    const found = foldersWithoutArea(data, { ...graph, files }).join('\n')
    expect(found).toContain(`src/lib/brandNew has no entry in ${AREAS_FILE}`)
    expect(found).toContain('src/app/api/brand-new')
  })

  it('a new page beside the home page', () => {
    const files = [...graph.files, 'src/app/(main)/brand-new/page.tsx', 'src/app/(main)/helper.ts']
    expect(foldersWithoutArea(data, { ...graph, files })).toEqual([
      expect.stringContaining(`src/app/(main)/brand-new has no entry in ${AREAS_FILE}`),
    ])
  })

  it('a folder, a file or a name that is gone', () => {
    expect(problems(withArea({ paths: ['src/lib/gone'] }))).toContain('covers src/lib/gone')
    expect(problems(withArea({ start: ['src/lib/gone.ts what it does'] }))).toContain(
      'points to src/lib/gone.ts, which does not exist'
    )
    const renamed = withArea({ start: ['src/lib/config/pricing.ts#noSuchName the prices'] })
    expect(problems(renamed)).toContain('src/lib/config/pricing.ts holds noSuchName')
  })

  it('a command that cannot run', () => {
    const wrong = withArea({
      check: ['`npm run no:such:command`', '`npx vitest run tests/no/such/folder`'],
    })
    expect(problems(wrong)).toContain('package.json has no such script')
    expect(problems(wrong)).toContain('no test file fits "tests/no/such/folder"')
  })

  it('an entry that would hide new folders', () => {
    expect(problems(withArea({ paths: ['src/lib'] }))).toContain('too wide')
  })

  it('a scheduled job without a description', () => {
    expect(problems({ ...data, jobs: data.jobs.slice(1) })).toContain(
      `${data.jobs[0].route} runs by itself (vercel.json)`
    )
  })
})
