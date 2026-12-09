/**
 * 휴대폰(390px)에서 어드민 표가 잘리지 않도록 — 표를 감싼 박스가
 * overflow-hidden 이면 넘친 열(크레딧·결제일시·실패·오류·상세·결과 등)을
 * 스크롤로도 볼 수 없다. 표 래퍼는 overflow-x-auto 여야 한다.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'fs'
import path from 'path'

const ADMIN_DIR = path.resolve(__dirname, '../../../src/app/admin')
// 다른 브랜치에서 수정 중인 파일은 이 가드에서 제외.
const SKIP = new Set(['social'])

function clientFiles(dir: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name)
    if (statSync(full).isDirectory()) {
      if (!SKIP.has(name)) out.push(...clientFiles(full))
    } else if (name.endsWith('.tsx')) {
      out.push(full)
    }
  }
  return out
}

describe('admin tables scroll horizontally on phones', () => {
  const files = clientFiles(ADMIN_DIR)

  it('finds the admin clients', () => {
    expect(files.length).toBeGreaterThan(10)
  })

  it.each(files.map((f) => [path.relative(ADMIN_DIR, f), f]))(
    '%s wraps every <table> in an overflow-x-auto box',
    (_rel, file) => {
      const src = readFileSync(file as string, 'utf8')
      // <table 바로 앞의 래퍼 div className
      const re = /<div className="([^"]*)">\s*<table/g
      let m: RegExpExecArray | null
      while ((m = re.exec(src))) {
        expect(m[1]).not.toMatch(/\boverflow-hidden\b/)
        expect(m[1]).toMatch(/\boverflow-x-auto\b/)
      }
    }
  )
})
