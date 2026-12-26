/**
 * 쉬운 달력 내용 표 — 엔진 행동 풀(dayActions 의 ref)을 쉬운 말 ko/en 쌍으로.
 *
 * 규칙(cal3 clarity · RULES):
 *  - 돈 · 건강 · 법 · 안전 단정은 싣지 않는다 → null(그 항목은 시트에서 빠진다).
 *  - 'Try not to' 뒤에 붙는 동사구(D8) — 'Go easy on broken promises' 처럼 '조금은 괜찮다'로
 *    읽히지 않게.
 *  - 오늘/그날 같은 시제 말을 넣지 않는다 — 같은 문장이 오늘 시트와 다른 날 시트에 다 쓰인다.
 *  - 문장은 엔진 원문의 뜻을 따라간다(새 주장을 만들지 않는다). 원문은 dayActions.ts.
 *
 * energy: 쉬어 가는 날(easy)엔 calm 항목만 Good for 에 남긴다. group: 'Find a good day for'.
 * 서버 전용이 아니어도 되지만 화면(클라이언트)은 이 표를 쓰지 않는다 — 서버가 렌더한 문자열만 받는다.
 */
import { enabledLocale, type AppLocale } from '@/i18n/localeSwitch'
import type { DayActionRef } from '../derivers/dayActions'
import type { ActivityGroup } from './plainTypes'

type Pair = { ko: string; en: string }
export interface DoWords extends Pair {
  energy: 'calm' | 'active'
  group: ActivityGroup | null
}

const d = (
  en: string,
  ko: string,
  energy: 'calm' | 'active',
  group: ActivityGroup | null = null
): DoWords => ({ en, ko, energy, group })
const p = (en: string, ko: string): Pair => ({ en, ko })

/** deriveDayActionRefs().do → 'Good for'. */
export const DO_WORDS: Readonly<Record<DayActionRef, DoWords | null>> = {
  'sib:비견:do:0': d('A task you can finish on your own', '혼자 끝낼 수 있는 일', 'calm', 'work'),
  'sib:비견:do:1': d(
    'Making the calls that are yours',
    '내가 정할 일을 직접 정하기',
    'active',
    'work'
  ),
  'sib:비견:do:2': d(
    'Bringing peers onto your side',
    '동료를 한 팀으로 끌어들이기',
    'active',
    'people'
  ),
  'sib:비견:do:3': d(
    'Sorting out what is yours to handle',
    '내 몫과 내 영역 정리하기',
    'calm',
    'work'
  ),
  'sib:비견:do:4': d(
    'Catching up with an old friend',
    '오랜 친구에게 안부 건네기',
    'calm',
    'people'
  ),
  'sib:겁재:do:0': d(
    'Moving one thing forward in one go',
    '한 가지를 단숨에 밀고 나가기',
    'active',
    'work'
  ),
  'sib:겁재:do:1': d('Finishing a put-off task', '미뤄 둔 일 끝내기', 'active', 'work'),
  'sib:겁재:do:2': d(
    'Teaming up and splitting the work',
    '역할을 나눠 함께 속도 내기',
    'active',
    'people'
  ),
  'sib:겁재:do:3': null, // 지출 계획
  'sib:겁재:do:4': d(
    'Stepping away for a moment when things heat up',
    '열이 오르면 잠깐 자리 비우기',
    'calm'
  ),
  'sib:식신:do:0': d(
    'Making things: writing, planning, cooking',
    '만들고 표현하기: 글 · 기획 · 요리',
    'active',
    'make'
  ),
  'sib:식신:do:1': d('Showing what you can do', '내 솜씨 보여 주기', 'active', 'make'),
  'sib:식신:do:2': d('Keeping up steady work', '꾸준한 작업 이어 가기', 'calm', 'work'),
  'sib:식신:do:3': null, // 몸 · 식사
  'sib:식신:do:4': d('Finishing one open project', '벌여 둔 일 하나 끝내기', 'active', 'work'),
  'sib:상관:do:0': d('Pitching ideas and creating', '아이디어 내기와 창작', 'active', 'make'),
  'sib:상관:do:1': d(
    'Looking at things in a fresh way',
    '새로운 방식으로 다시 짜 보기',
    'active',
    'make'
  ),
  'sib:상관:do:2': d(
    'A fresh angle on a stuck problem',
    '막힌 문제를 다른 각도로 풀기',
    'active',
    'make'
  ),
  'sib:상관:do:3': d(
    'Turning a critique into a suggestion',
    '비판을 제안으로 바꿔 말하기',
    'calm',
    'people'
  ),
  'sib:상관:do:4': d(
    'Polishing an important message',
    '중요한 메시지 한 번 더 다듬기',
    'calm',
    'make'
  ),
  'sib:정재:do:0': null, // 받을 돈 · 계약 · 소비
  'sib:정재:do:1': null, // 지출 점검
  'sib:정재:do:2': d('Steady work that adds up', '차곡차곡 쌓이는 일', 'calm', 'work'),
  'sib:정재:do:3': d('Checking the details carefully', '세부를 꼼꼼히 맞추기', 'calm', 'work'),
  'sib:정재:do:4': d('Keeping small promises', '작은 약속 지키기', 'calm', 'people'),
  'sib:편재:do:0': d('Widening your circle', '만나는 사람 넓히기', 'active', 'people'),
  'sib:편재:do:1': d('Juggling a few things at once', '여러 일을 함께 굴리기', 'active', 'work'),
  'sib:편재:do:2': d(
    'Reaching out to someone new',
    '새로운 사람에게 먼저 연락하기',
    'active',
    'people'
  ),
  'sib:편재:do:3': d(
    'Trying a new idea in a small way',
    '새 아이디어를 작게 시험하기',
    'calm',
    'make'
  ),
  'sib:편재:do:4': null, // 쓸 돈 · 굴릴 돈
  'sib:정관:do:0': d(
    'Owning your part and doing it by the book',
    '맡은 몫을 원칙대로 하기',
    'calm',
    'work'
  ),
  'sib:정관:do:1': d('Finishing your duties cleanly', '맡은 일 깔끔히 마무리하기', 'calm', 'work'),
  'sib:정관:do:2': d('Keeping plans and deadlines', '약속과 마감 지키기', 'calm', 'work'),
  'sib:정관:do:3': d(
    'Updating your boss or team',
    '윗사람이나 팀에 진행 상황 알리기',
    'active',
    'work'
  ),
  'sib:정관:do:4': d('Clearing put-off paperwork', '미뤄 둔 서류 정리하기', 'calm', 'work'),
  'sib:편관:do:0': d('Facing a hard task head-on', '어려운 일에 정면으로 맞서기', 'active', 'work'),
  'sib:편관:do:1': d('Staying steady under pressure', '압박 속에서 중심 잡기', 'calm'),
  'sib:편관:do:2': d('Doing the hardest task first', '가장 무거운 일 먼저 하기', 'active', 'work'),
  'sib:편관:do:3': d('Thinking a plan through first', '밀기 전에 계획 따져 보기', 'calm', 'work'),
  'sib:편관:do:4': d('Hands-on work', '손을 쓰는 일', 'active', 'make'),
  'sib:정인:do:0': d('Studying, or asking a mentor', '공부하기, 멘토에게 묻기', 'calm', 'learn'),
  'sib:정인:do:1': d('Reading things through calmly', '차분히 끝까지 읽기', 'calm', 'learn'),
  'sib:정인:do:2': d(
    'Asking someone experienced for help',
    '경험 많은 사람에게 묻기',
    'calm',
    'learn'
  ),
  'sib:정인:do:3': d('Taking a real break', '제대로 쉬기', 'calm'),
  'sib:정인:do:4': d(
    'Putting what you learned in your own words',
    '배운 것을 내 말로 정리하기',
    'calm',
    'learn'
  ),
  'sib:편인:do:0': d('Research and deep-focus work', '연구와 깊이 파는 일', 'calm', 'learn'),
  'sib:편인:do:1': d('Planning and analysis', '기획과 분석', 'calm', 'learn'),
  'sib:편인:do:2': d('Going deep on one subject', '한 주제를 깊게 파기', 'calm', 'learn'),
  'sib:편인:do:3': d('Some quiet time on your own', '혼자만의 조용한 시간', 'calm'),
  'sib:편인:do:4': d(
    'Noting a hunch, then checking the facts',
    '떠오른 직감을 적고 사실로 확인하기',
    'calm',
    'learn'
  ),
  'lead:good:0': d(
    "Building on what's already working",
    '잘 풀리는 일에 한 걸음 더',
    'active',
    'work'
  ),
  'lead:good:1': d(
    "Taking up a good chance you've put off",
    '미뤄 둔 좋은 기회 잡기',
    'active',
    'work'
  ),
  'lead:good:2': d(
    'Being the first to reach out or pitch an idea',
    '먼저 연락하거나 제안하기',
    'active',
    'people'
  ),
  'lead:mid:0': d('Handling the core tasks first', '핵심 일부터 처리하기', 'calm', 'work'),
  'lead:mid:1': d('Polishing what you already have', '가진 일을 끝까지 다듬기', 'calm', 'work'),
  'lead:mid:2': d('Finishing three small to-dos', '할 일 셋만 골라 끝내기', 'calm', 'work'),
  'lead:low:0': d(
    'Tidying up before starting anything new',
    '새로 벌이기 전에 정리하기',
    'calm',
    'work'
  ),
  'lead:low:1': d('Keeping a slow, steady pace', '천천히 꾸준한 속도로 가기', 'calm'),
  'lead:low:2': d('Looking after what matters most', '꼭 지킬 것만 챙기기', 'calm'),
}

/** deriveDayActionRefs().avoid → 'Try not to …' 동사구. */
export const TRY_NOT_WORDS: Readonly<Record<DayActionRef, Pair | null>> = {
  'sib:비견:avoid:0': null, // 동업 · 보증 · 돈 빌려주기
  'sib:비견:avoid:1': p('get into turf battles', '고집으로 기 싸움 만들기'),
  'sib:비견:avoid:2': p('compare yourself with others', '남과 비교하며 내 속도 흔들기'),
  'sib:비견:avoid:3': p("turn down help that's offered", '도움을 마다하기'),
  'sib:겁재:avoid:0': p('act on impulse', '충동대로 움직이기'),
  'sib:겁재:avoid:1': p('rush things with people on impulse', '욱하는 마음에 사람 일 밀어붙이기'),
  'sib:겁재:avoid:2': null, // 친구와 돈 얽히기
  'sib:겁재:avoid:3': p('make all-or-nothing moves', '한 번에 다 거는 수 두기'),
  'sib:식신:avoid:0': null, // 과식 · 과음
  'sib:식신:avoid:1': p('start many things at once', '여러 일을 한꺼번에 벌이기'),
  'sib:식신:avoid:2': p('let a deadline slide', '마감을 슬쩍 미루기'),
  'sib:식신:avoid:3': p('put fun before must-dos', '해야 할 일보다 재미 먼저 챙기기'),
  'sib:상관:avoid:0': p('criticize people in charge bluntly', '윗사람을 대놓고 비판하기'),
  'sib:상관:avoid:1': p('say more than you need to', '필요 이상으로 말하기'),
  'sib:상관:avoid:2': p('skip the formal steps', '정해진 절차 건너뛰기'),
  'sib:상관:avoid:3': p('post on impulse', '욱한 김에 글 올리기'),
  'sib:정재:avoid:0': p('chase quick wins', '한 방을 노리기'),
  'sib:정재:avoid:1': null, // 돈 묶기
  'sib:정재:avoid:2': p('eyeball details instead of checking', '확인 없이 어림짐작으로 넘기기'),
  'sib:정재:avoid:3': p('bend your own rules for a quick win', '눈앞 이익에 내 원칙 깨기'),
  'sib:편재:avoid:0': p('overreach', '무리하게 욕심내기'),
  'sib:편재:avoid:1': p('take commitments too lightly', '약속을 가볍게 여기기'),
  'sib:편재:avoid:2': null, // 목돈 넣기
  'sib:편재:avoid:3': p('let loose ends slip', '마무리를 놓치기'),
  'sib:정관:avoid:0': p('take shortcuts or break promises', '편법을 쓰거나 약속 어기기'),
  'sib:정관:avoid:1': p('be rigid with people', '사람에게 융통성 없이 굴기'),
  'sib:정관:avoid:2': p('skip steps and procedures', '절차를 가볍게 건너뛰기'),
  'sib:정관:avoid:3': p("put off what you're responsible for", '맡은 일을 미루기'),
  'sib:편관:avoid:0': p('force things or pick fights', '무리하게 밀어붙이거나 부딪히기'),
  'sib:편관:avoid:1': p('make a problem bigger in the heat of the moment', '욱해서 일을 키우기'),
  'sib:편관:avoid:2': p('clash head-on with people in charge', '윗사람과 정면으로 부딪히기'),
  'sib:편관:avoid:3': null, // 몸의 경고
  'sib:정인:avoid:0': p('rush decisions', '서둘러 결정하기'),
  'sib:정인:avoid:1': p('think in circles', '생각만 맴돌다 미루기'),
  'sib:정인:avoid:2': p('skim what needs a close read', '꼼꼼히 읽을 것을 대충 넘기기'),
  'sib:정인:avoid:3': p('lean on others for every choice', '모든 결정을 남에게 기대기'),
  'sib:편인:avoid:0': p('get stuck overthinking', '잡생각에 붙잡히기'),
  'sib:편인:avoid:1': p('doubt people without a reason', '근거 없이 사람을 의심하기'),
  'sib:편인:avoid:2': p('start many things at once', '시작만 여러 개 벌이기'),
  'sib:편인:avoid:3': p('make big calls on gut feeling alone', '직감만 믿고 큰 결정하기'),
  'low:0': p('launch something big', '큰일을 새로 띄우기'),
  'low:1': p('force a heavy decision to close fast', '무거운 결정을 서둘러 끝내기'),
  'low:2': p("push hard when things aren't going your way", '흐름을 거슬러 억지로 밀어붙이기'),
}

/** deriveDayActionRefs().tip → 'Tip:'. */
export const TIP_WORDS: Readonly<Record<DayActionRef, Pair | null>> = {
  'sib:비견:tip:0': p(
    'Keep your pace, but give the other side one more listen.',
    '내 속도대로 가되, 상대 말도 한 번 더 들어 주세요.'
  ),
  'sib:비견:tip:1': p(
    'The more you work on your own terms, the cleaner it tends to go.',
    '혼자 힘으로 움직일수록 일이 깔끔해지기 쉬워요.'
  ),
  'sib:비견:tip:2': p(
    'Use rivalry as fuel to grow, and leave the resentment out.',
    '경쟁은 나를 키우는 자극으로만 쓰고, 미움은 두지 마세요.'
  ),
  'sib:겁재:tip:0': p(
    'Keep your pace, but pause a moment before you react.',
    '속도는 살리되, 반응하기 전에 잠깐 멈춰 보세요.'
  ),
  // 사람 쪽 한 줄(예: 'time with others tends to feel easy')과 같은 시트에 서도 어긋나 읽히지
  // 않게 — 'not into people' 대신 사람과의 시간은 편하게 두라고(review M5).
  'sib:겁재:tip:1': p(
    'Point the competitive edge at tasks, and keep time with people easy.',
    '경쟁심은 일에 쓰고, 사람과의 시간은 편하게 두세요.'
  ),
  'sib:겁재:tip:2': null, // 큰돈 결제
  'sib:식신:tip:0': p(
    'You do best at ease: treat the work like play.',
    '편안할 때 가장 잘 나와요. 즐기듯 해 보세요.'
  ),
  'sib:식신:tip:1': p(
    'What you make now builds toward what comes next.',
    '지금 만든 것이 다음의 밑거름이 돼요.'
  ),
  'sib:식신:tip:2': p('Resting well is part of doing well.', '잘 쉬는 것도 실력이에요.'),
  'sib:상관:tip:0': p(
    'Polish one sentence and your talent shows.',
    '말 한마디만 다듬으면 재능이 빛나요.'
  ),
  'sib:상관:tip:1': p(
    'Pair any critique with a fix, and it lands as strength.',
    '비판은 대안과 함께 하면 힘이 돼요.'
  ),
  'sib:상관:tip:2': p(
    'Bold ideas are fine; just keep the process intact.',
    '튀는 아이디어는 좋지만, 절차는 지키고 가세요.'
  ),
  'sib:정재:tip:0': null, // 지키고 모으기
  'sib:정재:tip:1': p(
    'Small and often: consistency is what adds up.',
    '작게 자주. 꾸준함이 쌓여요.'
  ),
  'sib:정재:tip:2': p(
    'Accuracy counts: check it once more.',
    '정확함이 중요해요. 한 번 더 맞춰 보세요.'
  ),
  'sib:편재:tip:0': p(
    'See the big picture, but start small.',
    '판은 크게 보되 시작은 작게 가세요.'
  ),
  'sib:편재:tip:1': null, // 거는 돈
  'sib:편재:tip:2': null, // 받을 돈
  'sib:정관:tip:0': p(
    'How you carry yourself counts.',
    '바르게 처신하는 모습이 그대로 점수가 돼요.'
  ),
  'sib:정관:tip:1': p(
    'Take on the duty first and the standing tends to follow.',
    '책임을 먼저 지면 자리가 따라오기 쉬워요.'
  ),
  'sib:정관:tip:2': p(
    "Rules aren't a cage here; they work in your favor.",
    '원칙은 가두는 게 아니라 지켜 주는 거예요.'
  ),
  'sib:편관:tip:0': p(
    "It's strong energy: aim it and it carries far.",
    '센 기운이라 방향만 잡으면 멀리 가요.'
  ),
  'sib:편관:tip:1': p('Take one breath before you push.', '밀어붙이기 전에 한 번 숨 고르세요.'),
  'sib:편관:tip:2': p(
    'Start with the task you dread, and the day tends to feel lighter.',
    '두려운 일부터 손대면 하루가 가벼워지기 쉬워요.'
  ),
  'sib:정인:tip:0': p(
    'A good stretch for taking in and learning.',
    '받아들이고 익히기 좋은 때예요.'
  ),
  'sib:정인:tip:1': p(
    'When stuck, ask first instead of grinding alone.',
    '막히면 혼자 끙끙대지 말고 먼저 물어보세요.'
  ),
  'sib:정인:tip:2': p(
    'Resting counts too: refill, then move again.',
    '쉬는 것도 공부예요. 채우고 다시 나가요.'
  ),
  'sib:편인:tip:0': p('Your offbeat angle is your strength here.', '남다른 관점이 무기가 돼요.'),
  'sib:편인:tip:1': p('Dig deep, but into one thing only.', '깊이 파되, 한 가지만 끝까지.'),
  'sib:편인:tip:2': p(
    'Let intuition find the clue, but decide on evidence.',
    '직관은 단서로, 결정은 근거로 내리세요.'
  ),
}

/** 절기(절입) — 사주 달을 여는 지지 → 이름(영문 · 한국어 로마자 · 한글). */
export const TERM_BY_BRANCH: Readonly<Record<string, { en: string; roman: string; ko: string }>> = {
  寅: { en: 'Start of Spring', roman: 'Ipchun', ko: '입춘' },
  卯: { en: 'Awakening of Insects', roman: 'Gyeongchip', ko: '경칩' },
  辰: { en: 'Clear and Bright', roman: 'Cheongmyeong', ko: '청명' },
  巳: { en: 'Start of Summer', roman: 'Ipha', ko: '입하' },
  午: { en: 'Grain in Ear', roman: 'Mangjong', ko: '망종' },
  未: { en: 'Minor Heat', roman: 'Soseo', ko: '소서' },
  申: { en: 'Start of Autumn', roman: 'Ipchu', ko: '입추' },
  酉: { en: 'White Dew', roman: 'Baengno', ko: '백로' },
  戌: { en: 'Cold Dew', roman: 'Hallo', ko: '한로' },
  亥: { en: 'Start of Winter', roman: 'Ipdong', ko: '입동' },
  子: { en: 'Major Snow', roman: 'Daeseol', ko: '대설' },
  丑: { en: 'Minor Cold', roman: 'Sohan', ko: '소한' },
}

/** 배경 층(10년 · 올해) — 부호만 쉬운 말로. 겁주는 말 없음(clarity W9 · W10). */
export const RUNG_WORDS = {
  decade: {
    label: p('This 10-year stretch', '이번 10년'),
    up: p('It tends to come with a tailwind.', '순풍을 받기 쉬운 흐름이에요.'),
    down: p('It takes patience.', '인내가 필요한 흐름이에요.'),
  },
  year: {
    label: p('This year', '올해'),
    up: p('It tends to get some support.', '도움을 받기 쉬운 흐름이에요.'),
    down: p('It asks a bit more of you.', '조금 더 애써야 하는 흐름이에요.'),
  },
  month: { label: p('This month', '이달') },
} as const

/**
 * 등급 줄 — '이달 다른 날과 비교'(W1). best — 그달 최고의 날(시트 머리 'Your top day' 와 같은 말).
 */
export function gradeLine(
  tone: 'positive' | 'mixed' | 'caution',
  monthName: string,
  locale: AppLocale,
  best = false
): string {
  if (locale === 'ko') {
    const where =
      tone === 'positive' && best
        ? `${monthName}의 내 날 가운데 가장 높은 날이에요.`
        : tone === 'positive'
          ? `${monthName}의 내 다른 날보다 좋은 편이에요.`
          : tone === 'caution'
            ? `${monthName}의 내 다른 날보다 느린 편이에요.`
            : `${monthName}의 내 날들 가운데 중간쯤이에요.`
    return `이달 안에서 매긴 등급이에요: ${where} 하루하루를 그달의 다른 날과 비교해서, 어느 달이든 좋은 날과 느린 날이 있어요.`
  }
  const where =
    tone === 'positive' && best
      ? `your top day in ${monthName}.`
      : tone === 'positive'
        ? `one of your better days in ${monthName}.`
        : tone === 'caution'
          ? `one of your slower days in ${monthName}.`
          : `an in-between day for you in ${monthName}.`
  return `Graded on a curve: ${where} Every month has better and slower days, because each day is compared with your other days that month.`
}

/** 짧은 이름 안의 soft hyphen — 좁은 칸(320px)에서만 하이픈을 달고 두 줄로 나뉜다. 화면 읽기용 이름에서는 뺀다. */
const SHY = '\u00AD'

/** US 연방 공휴일 이름(공개 달력 날짜 — 읽기가 아니다). */
export const HOLIDAY_WORDS: Readonly<Record<string, { full: Pair; short: Pair }>> = {
  newYear: { full: p("New Year's Day", '신정'), short: p("New Year's", '신정') },
  mlk: { full: p('Martin Luther King Jr. Day', '마틴 루서 킹 데이'), short: p('MLK Day', 'MLK') },
  presidents: {
    full: p("Presidents' Day", '대통령의 날'),
    short: p(`Presi${SHY}dents'`, '대통령'),
  },
  memorial: { full: p('Memorial Day', '메모리얼 데이'), short: p(`Memo${SHY}rial`, '메모리얼') },
  juneteenth: { full: p('Juneteenth', '준틴스'), short: p(`June${SHY}teenth`, '준틴스') },
  independence: { full: p('Independence Day', '독립기념일'), short: p('July 4th', '7월 4일') },
  labor: { full: p('Labor Day', '노동절'), short: p('Labor Day', '노동절') },
  columbus: { full: p('Columbus Day', '콜럼버스 데이'), short: p(`Colum${SHY}bus`, '콜럼버스') },
  veterans: { full: p('Veterans Day', '재향군인의 날'), short: p(`Vet${SHY}erans`, '재향군인') },
  thanksgiving: {
    full: p('Thanksgiving Day', '추수감사절'),
    short: p(`Thanks${SHY}giving`, '추수감사절'),
  },
  christmas: { full: p('Christmas Day', '크리스마스'), short: p(`Christ${SHY}mas`, '크리스마스') },
  // 한국 고정 공휴일(ko 화면) — 음력 명절(설 · 추석)은 싣지 않는다.
  krSamil: {
    full: p('Independence Movement Day', '삼일절'),
    short: p(`Sam${SHY}il${SHY}jeol`, '삼일절'),
  },
  krChildren: { full: p("Children's Day", '어린이날'), short: p(`Chil${SHY}dren's`, '어린이날') },
  krMemorial: { full: p('Memorial Day (Korea)', '현충일'), short: p(`Memo${SHY}rial`, '현충일') },
  krLiberation: {
    full: p('Liberation Day', '광복절'),
    short: p(`Lib${SHY}er${SHY}ation`, '광복절'),
  },
  krFoundation: {
    full: p('National Foundation Day', '개천절'),
    short: p(`Foun${SHY}da${SHY}tion`, '개천절'),
  },
  krHangul: { full: p('Hangul Day', '한글날'), short: p('Hangul Day', '한글날') },
  // 쉬는 날은 아니지만 누구나 아는 날(publicHolidays.knownDays).
  valentine: {
    full: p("Valentine's Day", '밸런타인데이'),
    short: p("Valentine's Day", '밸런타인데이'),
  },
  mothersDay: { full: p("Mother's Day", '어머니날'), short: p("Mother's Day", '어머니날') },
  fathersDay: { full: p("Father's Day", '아버지날'), short: p("Father's Day", '아버지날') },
  halloween: { full: p('Halloween', '핼러윈'), short: p(`Hallow${SHY}een`, '핼러윈') },
  christmasEve: {
    full: p('Christmas Eve', '크리스마스이브'),
    short: p('Christmas Eve', '크리스마스이브'),
  },
  newYearsEve: {
    full: p("New Year's Eve", '한 해의 마지막 날'),
    short: p("New Year's Eve", '한 해의 마지막 날'),
  },
  krParents: { full: p("Parents' Day (Korea)", '어버이날'), short: p("Parents' Day", '어버이날') },
}

/** 이 모듈의 로케일 입구 — 어떤 입력이 와도 지금 서빙하는 로케일로(EN-only 면 'en'). */
export function plainLocale(raw: unknown): AppLocale {
  return enabledLocale(raw)
}

/**
 * 정직 검사 — 사용자에게 보이는 *내용* 문장(EN)에 쓰지 않는 말. 돈 · 건강 · 법 · 안전 단정,
 * 회피 명령, 약속, 날씨처럼 읽히는 'the sky', 인과 단정. 테스트가 표 · 빌더 출력 전부에 건다.
 * (화면 이름 'Why this day?' 같은 크롬은 검사 대상이 아니다.)
 */
export const HONESTY_BANNED_EN: readonly RegExp[] = [
  /\bmoney\b/i,
  /\bcash\b/i,
  /\bspend(ing|s)?\b/i,
  /\bbuy(ing|s)?\b/i,
  /\binvest(ing|ment|s)?\b/i,
  /\bloans?\b/i,
  /\bdebts?\b/i,
  /\bbets?\b/i,
  /\bcontracts?\b/i,
  /\blegal\b/i,
  /\blawyers?\b/i,
  /\bhealth\b/i,
  /\bill(ness)?\b/i,
  /\bsick\b/i,
  /\bdoctors?\b/i,
  /\bsleep\b/i,
  /\bbody\b/i,
  /\baccidents?\b/i,
  /\bdanger(ous)?\b/i,
  /\bsafe(ty)?\b/i,
  /\bavoid\b/i,
  /\btravel\b/i,
  /\bthe sky\b/i,
  /\bbecause of\b/i,
  /\bwill happen\b/i,
  /\bguarantee/i,
  /\bmarriage\b/i,
  /\bdivorce\b/i,
  /\blucky\b/i,
  /\bunlucky\b/i,
  /\bconfirm/i,
]

export function honestyViolations(text: string): string[] {
  return HONESTY_BANNED_EN.filter((re) => re.test(text)).map((re) => re.source)
}
