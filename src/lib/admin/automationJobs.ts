// src/lib/admin/automationJobs.ts
//
// 사이트가 정해진 시간에 스스로 하는 일 — 자동화 상태 화면(/admin/automation)의 이름·시간·설명.
//
// vercel.json 의 crons 와 똑같아야 한다. 작업을 더하거나, 시간을 바꾸거나, 없애면 여기도 고친다.
// 잊으면 tests/lib/admin/automationJobs.test.ts 가 실패한다. 새 작업의 지금 상태는
// automationRows.ts 에 적는다(빠지면 타입 오류).
//
// crons 는 vercel.json 그대로(UTC) 적고, 화면의 한국시간은 계산한다 — 옮겨 적다 틀리지 않게.
// what 에는 그 라우트가 정말 하는 일만 적는다. 화면에 그대로 나가므로 쉬운 말로 쓴다.

import { KST_OFFSET_MS } from './businessDay'

interface AutomationJob {
  /** vercel.json 경로의 끝 이름 — /api/cron/{id} */
  id: string
  label: string
  /** vercel.json 의 schedule (UTC) */
  crons: readonly string[]
  /** 하는 일 */
  what: string
}

export const AUTOMATION_JOBS = [
  // 회원에게 보내는 알림
  {
    id: 'daily-fortune',
    label: '오늘의 운세 알림',
    crons: ['0 13 * * *'],
    what: '알림을 켠 모든 기기에 오늘의 운세 한 줄을 보내요.',
  },
  {
    id: 'keyday-push',
    label: '큰 날 알림',
    crons: ['10 13 * * *'],
    what: '오늘이 큰 날인 회원에게 알려요. 생년월일과 태어난 곳을 저장한 회원만 받아요.',
  },
  {
    id: 'winback-push',
    label: '다시 찾아오게 하는 알림',
    crons: ['0 17 * * *'],
    what: '마지막으로 크레딧을 쓴 지 14일이 넘은 회원에게 무료 운세를 권해요. 한 사람에게 21일에 한 번까지만 보내요.',
  },

  // 소셜
  {
    id: 'social-drafts',
    label: '소셜 글 만들기',
    crons: ['35 8 * * *', '5 9 * * *', '35 9 * * *', '5 10 * * *', '35 10 * * *'],
    what: '그날 올릴 글과 사진, 영상을 만들어요. 이미 있는 글은 그대로 두고 빠진 것만 채워요.',
  },
  {
    id: 'social-publish',
    label: '소셜 글 올리기',
    crons: [
      '5 12 * * *',
      '5 13 * * *',
      '5 15 * * *',
      '5 17 * * *',
      '5 19 * * *',
      '5 21 * * *',
      '5 23 * * *',
      '5 1 * * *',
      '5 3 * * *',
    ],
    what: '반려하지 않은 글을 하루 동안 나눠서 올려요.',
  },
  {
    id: 'social-replies',
    label: '댓글에 답글 달기',
    crons: [
      '40 13 * * *',
      '40 15 * * *',
      '40 17 * * *',
      '40 19 * * *',
      '40 21 * * *',
      '40 23 * * *',
      '40 1 * * *',
      '40 3 * * *',
    ],
    what: '우리 글에 달린 새 댓글을 읽고 답글을 달아요. 위급해 보이는 댓글은 폰으로 알려요.',
  },
  {
    id: 'social-insights',
    label: '글 반응 모으기',
    crons: ['30 22 * * *'],
    what: '최근 7일 동안 올린 글의 조회수와 좋아요를 새로 읽어 와요.',
  },
  {
    id: 'social-learn',
    label: '잘된 글에서 배우기',
    crons: ['20 10 * * 1', '20 10 * * 4'],
    what: '최근 14일 글의 반응을 보고 다음 글에 쓸 요령을 정리해요. 목요일에는 AI 비용이 넉넉할 때만 해요.',
  },
  {
    id: 'threads-token-refresh',
    label: '쓰레드 연결 늘리기',
    crons: ['30 20 * * 1'],
    what: '쓰레드 연결은 60일이 지나면 끊겨요. 끊기지 않게 매주 늘려요.',
  },
  {
    id: 'ig-token-refresh',
    label: '인스타그램 연결 늘리기',
    crons: ['40 20 * * 1'],
    what: '인스타그램 연결은 60일이 지나면 끊겨요. 끊기지 않게 매주 늘려요.',
  },

  // 살펴보기 · 정리
  {
    id: 'anomaly-check',
    label: '크레딧 이상 알림',
    crons: ['0 6 * * *'],
    what: '크레딧을 아주 많이 쓰거나 무료로 많이 받은 회원이 있으면 폰으로 알려요. 누구인지는 이상징후 화면에 있어요.',
  },
  {
    id: 'reconcile-activity',
    label: '크레딧만 나간 일 찾기',
    crons: ['0 17 * * *'],
    what: '크레딧은 나갔는데 결과가 저장되지 않은 일이 있는지 최근 이틀을 살펴봐요. 찾으면 오류 기록에 남겨요. Stripe 결제는 보지 않아요.',
  },
  {
    id: 'year-report-settle',
    label: '멈춘 2027 리포트 정리',
    crons: ['50 0 * * *', '50 6 * * *', '50 12 * * *', '50 18 * * *'],
    what: '만들다가 멈춘 2027 리포트를 찾아서 받은 크레딧을 한 번 돌려줘요.',
  },
  {
    id: 'reset-credits',
    label: '기한 지난 크레딧 정리',
    crons: ['0 15 * * *'],
    what: '쓸 수 있는 기간이 지난 크레딧을 없애요. 180일이 지난 방문 기록 같은 오래된 기록도 지워요.',
  },
  {
    id: 'indexnow',
    label: '검색 사이트에 알리기',
    crons: ['30 22 * * *'],
    what: '매일 바뀌는 운세 페이지를 빙과 네이버 같은 검색 사이트에 알려요. 구글에는 알리지 않아요.',
  },
] as const satisfies readonly AutomationJob[]

export type AutomationJobId = (typeof AUTOMATION_JOBS)[number]['id']

const DAY_MINUTES = 24 * 60
const KST_OFFSET_MINUTES = KST_OFFSET_MS / 60_000
const DAY_NAMES = ['일', '월', '화', '수', '목', '금', '토'] as const

const pad2 = (n: number): string => String(n).padStart(2, '0')

interface KstTime {
  /** 한국시간 하루 중 몇 분째 */
  minute: number
  /** 0(일)~6(토), 매일이면 null */
  day: number | null
}

/**
 * '분 시 * * 요일' (UTC) → 한국시간. 자정을 넘기면 요일도 하루 밀린다. 분·시가 숫자 하나이고
 * 요일이 '*' 또는 숫자 하나인 것만 받는다(tests/config/vercelCrons.test.ts 의 규칙과 같다) —
 * 그 밖의 모양은 틀린 시각을 보여 주는 대신 throw.
 */
function toKst(cron: string): KstTime {
  const m = /^(\d{1,2}) (\d{1,2}) \* \* (\*|[0-6])$/.exec(cron)
  const utc = m ? Number(m[2]) * 60 + Number(m[1]) : NaN
  if (!m || Number(m[1]) > 59 || !(utc < DAY_MINUTES)) {
    throw new Error(`unsupported schedule: ${cron}`)
  }
  const kst = utc + KST_OFFSET_MINUTES
  return {
    minute: kst % DAY_MINUTES,
    day: m[3] === '*' ? null : (Number(m[3]) + Math.floor(kst / DAY_MINUTES)) % 7,
  }
}

/** UTC 일정 → '매일 22:00 (한국 시간)' · '매주 월·목요일 19:20 (한국 시간)'. */
export function cronTimesKst(crons: readonly string[]): string {
  const times = crons.map(toKst)
  const minutes = [...new Set(times.map((t) => t.minute))].sort((a, b) => a - b)
  const clock = minutes.map((n) => `${pad2(Math.floor(n / 60))}:${pad2(n % 60)}`).join(' · ')
  const days = times.flatMap((t) => (t.day === null ? [] : [t.day]))
  if (days.length === 0 && minutes.length > 0) {
    const often = minutes.length > 1 ? `매일 ${minutes.length}번, ` : '매일 '
    return `${often}${clock} (한국 시간)`
  }
  // 요일이 있는 일정은 전부 같은 시각일 때만 한 줄로 쓸 수 있다.
  if (days.length !== times.length || minutes.length !== 1) {
    throw new Error(`unsupported schedule: ${crons.join(', ')}`)
  }
  // 한국 달력처럼 월요일부터.
  const names = [...new Set(days)]
    .sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))
    .map((d) => DAY_NAMES[d])
  return `매주 ${names.join('·')}요일 ${clock} (한국 시간)`
}
