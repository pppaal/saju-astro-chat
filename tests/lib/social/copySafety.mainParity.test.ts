import { describe, it, expect } from 'vitest'

import { copySafetyHits } from '@/lib/social/publicTextRules'
import MAIN_FLAGGED from './copySafety.mainParity.json'

// 문구 안전 검사는 main 보다 약해지면 안 된다(r6). 이 브랜치의 검증 라운드(r3~r5)에서 프로브가 쓴 모든
// 문장 + copySafety 골든 문장(1,398개) 가운데 origin/main(3e873506d)의 copySafetyHits 가 막은 516개와 그때
// 걸린 규칙 이름이 copySafety.mainParity.json 이다. 지금 코드는 그 문장을 전부, 같은 규칙 이름으로도 막아야
// 한다 — 부정·신화 깨기 예외를 넓히다 main 이 막던 돈 약속이 새던 일(r5: 18문장 + 이중 부정 3개)이 다시
// 생기면 여기서 걸린다. 더 막는 것(main 이 통과시킨 문장을 막는 것)은 괜찮다.
const ROWS = MAIN_FLAGGED as Array<{ text: string; main: string[] }>

describe('copySafetyHits — never weaker than main (property over the probe corpus)', () => {
  it('the corpus is the one main was run on', () => {
    expect(ROWS.length).toBe(516)
    expect(new Set(ROWS.map((r) => r.text)).size).toBe(ROWS.length)
  })

  it('every sentence main flags is flagged here too, by every rule main used', () => {
    const weaker: string[] = []
    for (const { text, main } of ROWS) {
      const head = copySafetyHits(text)
      const lost = main.filter((name) => !head.includes(name))
      if (lost.length) weaker.push(`${lost.join(',')}: ${text}`)
    }
    expect(weaker).toEqual([])
  })
})
