/**
 * 저장소가 공개라, 사이트가 스스로 GitHub 에 글(이슈·댓글)을 쓰면 회원 번호나 오류 원문이
 * 그대로 공개된다. 예전 자동 이슈 기능을 없앴고, 다시 들어오지 않게 여기서 막는다.
 * 관리자에게 알릴 일은 @/lib/admin/adminAlert(폰 알림)로 보낸다.
 */
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, it, expect } from 'vitest'

const WRITES_TO_GITHUB =
  /api\.github\.com|octokit|GITHUB_TOKEN|AUTOFIX_GITHUB|ANOMALY_GITHUB|createGithubIssue|github\.com\/[\w.-]+\/[\w.-]+\/issues/i

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((f) => f.isFile() && /\.(?:[cm]?[jt]sx?|json)$/.test(f.name))
    .map((f) => path.join(f.parentPath, f.name))
}

describe('the site never writes to GitHub', () => {
  it('no source file knows the address, a token or the old function', () => {
    const all = files('src')
    expect(all.length).toBeGreaterThan(500)
    const hits = all.filter((file) => WRITES_TO_GITHUB.test(readFileSync(file, 'utf8')))
    expect(hits).toEqual([])
  })

  it('no setting and no package for it is left', () => {
    expect(readFileSync('.env.example', 'utf8')).not.toMatch(WRITES_TO_GITHUB)
    const { dependencies, devDependencies } = JSON.parse(readFileSync('package.json', 'utf8'))
    expect(Object.keys({ ...dependencies, ...devDependencies }).join(' ')).not.toMatch(/octokit/i)
  })
})
