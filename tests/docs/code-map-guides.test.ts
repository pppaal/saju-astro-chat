// @vitest-environment node
/**
 * The guides in docs/code-map/guides are read before every change in their area. They stay useful
 * only while they are short, can be found from the map, and say how to check the change.
 */
import { describe, expect, it } from 'vitest'
import { loadCodeMap } from '../../scripts/docs/codeMap'
import { guideProblems } from '../../scripts/docs/codeMapCheck'

const data = loadCodeMap(process.cwd())
const known = data.areas.find((area) => area.guide)!.guide!
const text = '# Guide\n\nCheck with `npx vitest run tests/lib/credits`.\n'

describe('a guide', () => {
  it('that is short, linked and names its check is fine', () => {
    expect(guideProblems(data, known, text)).toEqual([])
  })

  it('may not grow beyond forty lines', () => {
    const [problem] = guideProblems(data, known, text + '- one more rule\n'.repeat(38))
    expect(problem).toContain(`${known} has 41 lines, at most 40`)
  })

  it('needs an area that leads to it', () => {
    const [problem] = guideProblems(data, 'docs/code-map/guides/new.md', text)
    expect(problem).toContain('No area leads to docs/code-map/guides/new.md')
  })

  it('says how to check a change', () => {
    const [problem] = guideProblems(data, known, '# Guide\n\nBe careful.\n')
    expect(problem).toContain('does not name the command')
  })
})
