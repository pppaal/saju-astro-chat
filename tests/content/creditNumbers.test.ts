/**
 * 손님이 읽는 글 속의 크레딧 숫자 — 설정과 같은가.
 *
 * 팩의 크레딧 수, 가입하면 받는 크레딧, 유효 기간, 드는 크레딧은 설정 한 곳이 정한다(pricing.ts ·
 * signupBonus.ts · creditCosts.ts). 글에 숫자를 직접 적으면 설정이 바뀐 뒤에도 옛 숫자가 남는다. 이 검사는
 * 화면·사전·글 파일을 훑어, 그런 문장 속의 숫자가 설정과 다르면 어느 파일의 어떤 문장인지 알려
 * 준다. 숫자를 설정에서 가져온 문장(`${…}`)은 애초에 걸리지 않는다.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { CREDIT_COSTS } from '@/lib/config/creditCosts'
import { BONUS_CREDIT_EXPIRATION_MONTHS, CREDIT_PACKS } from '@/lib/config/pricing'
import { SIGNUP_BONUS_CREDITS, SIGNUP_BONUS_VALID_DAYS } from '@/lib/config/signupBonus'
import { REFEREE_CREDITS, REFERRER_CREDITS } from '@/lib/referral/rewards'

const ROOT = path.resolve(__dirname, '../..')

/** 관리자 화면·API 라우트·소셜 글감은 손님 화면이 아니다. */
const SKIP = /(?:^|\/)(?:admin|api|social)(?:\/|$)/

function files(dir: string): string[] {
  return readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
    const rel = `${dir}/${entry.name}`
    if (SKIP.test(rel)) return []
    if (entry.isDirectory()) return files(rel)
    return /\.(?:tsx?|json)$/.test(entry.name) ? [rel] : []
  })
}

/** 주석은 손님이 읽는 글이 아니다. */
const withoutComments = (source: string) =>
  source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1')

const texts = ['src/app', 'src/components', 'src/i18n/locales', 'src/lib']
  .flatMap(files)
  .map((file) => [file, withoutComments(readFileSync(path.join(ROOT, file), 'utf8'))] as const)

const PACKS = {
  starter: CREDIT_PACKS.starter.credits,
  mini: CREDIT_PACKS.mini.credits,
  미니: CREDIT_PACKS.mini.credits,
  standard: CREDIT_PACKS.standard.credits,
  기본: CREDIT_PACKS.standard.credits,
  스탠다드: CREDIT_PACKS.standard.credits,
  plus: CREDIT_PACKS.plus.credits,
  플러스: CREDIT_PACKS.plus.credits,
  mega: CREDIT_PACKS.mega.credits,
  메가: CREDIT_PACKS.mega.credits,
  ultimate: CREDIT_PACKS.ultimate.credits,
  얼티밋: CREDIT_PACKS.ultimate.credits,
} as const

interface Rule {
  what: string
  /** 잡은 숫자 묶음들 순서대로. */
  pattern: RegExp
  expected: (match: RegExpMatchArray) => Array<number | undefined>
}

const packSize = (name: string) => PACKS[name.toLowerCase() as keyof typeof PACKS]

const RULES: Rule[] = [
  {
    what: 'pack size (en)',
    pattern: /(\d+)-credit (Starter|Mini|Standard|Plus|Mega|Ultimate) Pack/gi,
    expected: (m) => [packSize(m[2])],
  },
  {
    what: 'pack size (ko)',
    pattern: /(\d+) ?크레딧 (미니|기본|스탠다드|플러스|메가|얼티밋) ?팩/g,
    expected: (m) => [packSize(m[2])],
  },
  {
    what: 'free sign-up credits (en)',
    pattern: /(\d+) free (?:sign-?up )?credits/gi,
    expected: () => [SIGNUP_BONUS_CREDITS],
  },
  {
    what: 'free sign-up credits (ko)',
    pattern: /(?:가입 보너스|무료 크레딧) ?(\d+) ?(?:크레딧|개)/g,
    expected: () => [SIGNUP_BONUS_CREDITS],
  },
  {
    what: 'days the sign-up credits last (en)',
    pattern: /sign-?up credits are valid for (\d+) days/gi,
    expected: () => [SIGNUP_BONUS_VALID_DAYS],
  },
  {
    what: 'days the sign-up credits last (ko)',
    pattern: /가입 보너스 \d+크레딧은 (?:가입일로부터 )?(\d+)일/g,
    expected: () => [SIGNUP_BONUS_VALID_DAYS],
  },
  {
    what: 'months bought credits last (en)',
    pattern: /(?:Valid for|credits (?:are |stay )?valid(?: for)?) (\d+) months/gi,
    expected: () => [BONUS_CREDIT_EXPIRATION_MONTHS],
  },
  {
    what: 'months bought credits last (ko)',
    pattern: /(?:구매일로부터|구매 후) (\d+)개월/g,
    expected: () => [BONUS_CREDIT_EXPIRATION_MONTHS],
  },
  {
    what: 'referral credits (en)',
    pattern: /you get (\d+) credits and your friend gets (\d+) credits/gi,
    expected: () => [REFERRER_CREDITS, REFEREE_CREDITS],
  },
  {
    what: 'referral credits (ko)',
    pattern: /회원님은 (\d+) 크레딧, 친구는 (\d+) 크레딧/g,
    expected: () => [REFERRER_CREDITS, REFEREE_CREDITS],
  },
  {
    what: 'credits for a counselor question (en)',
    pattern: /Counselor(?: question)? uses (\d+) credits?/g,
    expected: () => [CREDIT_COSTS.counselorTurn],
  },
  {
    what: 'credits for a counselor question (ko)',
    pattern: /상담사는 질문 (?:1개|하나)에 (\d+) ?크레딧/g,
    expected: () => [CREDIT_COSTS.counselorTurn],
  },
  {
    what: 'credits for the 2027 calendar (en)',
    pattern: /2027 calendar uses (\d+) credits/gi,
    expected: () => [CREDIT_COSTS.yearReport],
  },
  {
    what: 'credits for the 2027 calendar (ko)',
    pattern: /2027 달력 전체는 (\d+)크레딧/g,
    expected: () => [CREDIT_COSTS.yearReport],
  },
]

/** 상담과 타로 말고도 크레딧이 드는 것(2027 달력)이 있는 동안에는 거짓인 문장. '이 리포트는 무료'는 참이다. */
const ONLY_CHATS_COST = [
  /credits are used only for/gi,
  /credits work across all features/gi,
  /(?:all )?reports (?:are free|need no credits)/gi,
  /크레딧은 AI 채팅 답변[^.]*에만/g,
  /(?<!이 |그 )리포트는 (?:모두 )?(?:무료|크레딧이 들지)/g,
]

describe('손님 글의 크레딧 숫자는 설정과 같다', () => {
  it('훑을 글이 있다', () => {
    expect(texts.length).toBeGreaterThan(500)
  })

  for (const rule of RULES) {
    it(rule.what, () => {
      const wrong = texts.flatMap(([file, text]) =>
        [...text.matchAll(rule.pattern)]
          .filter((m) => {
            const found = m.slice(1).filter((g) => /^\d+$/.test(g ?? ''))
            return rule.expected(m).some((n, i) => String(n) !== found[i])
          })
          .map((m) => `${file}: "${m[0]}"`)
      )
      expect(wrong).toEqual([])
    })
  }

  it('크레딧이 드는 리포트를 무료라고 하지 않는다', () => {
    expect(CREDIT_COSTS.yearReport).toBeGreaterThan(0)
    const wrong = texts.flatMap(([file, text]) =>
      ONLY_CHATS_COST.flatMap((pattern) => [...text.matchAll(pattern)]).map(
        (m) => `${file}: "${m[0]}"`
      )
    )
    expect(wrong).toEqual([])
  })
})
