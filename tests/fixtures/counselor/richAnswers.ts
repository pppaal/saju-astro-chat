/**
 * 풍부한 풀이판 답의 모양 — 굵은 한 줄로 열고, 굵은 짧은 제목 줄 아래 짧은 문단, 따옴표 안 굵은 말 하나,
 * 맨 끝 FOLLOWUP 줄 없음(앱이 떼어 낸 뒤). 프롬프트에서 예시 답을 뺀 뒤 말풍선 렌더 테스트가 쓰는 고정
 * 표본(지어낸 차트, ko/en 짝). 전체 풀이 한 토막, 초점 질문, 하루 질문.
 */
import type { PromptLang } from '@/lib/prompts/destinyCounselorPrompt'

export const RICH_ANSWERS: Record<PromptLang, string[]> = {
  en: [
    [
      "**You're deep, fertile ground with still water under it: quiet on the surface, feeling everything.**",
      '',
      '**Who you are underneath**',
      '',
      'You were born as soft, cultivated earth, the soil of a garden more than a mountain. You take things in, hold them and help them grow.',
      '',
      'Your Moon, the part of you that handles feelings, sits in Cancer, its own home. What you feel and who you are agree, so your instincts are worth trusting.',
      '',
      '**How you love**',
      '',
      "You love generously and forgive early. The hard part is that you keep carrying while hoping the other person will simply sense what you need; they often won't.",
      '',
      "Try saying one need out loud this week, in a plain sentence. Both sides of your chart point to '**let yourself be held**'.",
    ].join('\n'),
    [
      '**Yes, but not until spring: early April to early August is your warmest stretch for love next year.**',
      '',
      'The year as a whole asks a lot of your work life, and love sits a little in its shadow until the season turns.',
      '',
      'Early February to early March is a heavy stretch for love, and so is early September to early October; keep big talks out of those weeks.',
      '',
      'This week, reach out to one person you already like talking to.',
    ].join('\n'),
    [
      '**A steady day: good for finishing, not for starting.**',
      '',
      'The morning carries a little pressure at work, so clear one small task before noon. By evening things ease, and a short call with a friend lands well.',
    ].join('\n'),
  ],
  ko: [
    [
      '**겉은 고요하고 속은 다 느끼는, 아래로 물이 흐르는 기름진 흙 같은 사람이에요.**',
      '',
      '**타고난 모습**',
      '',
      '산보다는 정원의 흙으로 태어났어요. 받아들이고, 품고, 자라게 하는 사람이에요.',
      '',
      '마음을 다루는 달이 제집인 게자리에 있어요. 느끼는 것과 나 자신이 어긋나지 않으니 직감을 믿어도 좋아요.',
      '',
      '**사랑하는 방식**',
      '',
      '넉넉하게 사랑하고 일찍 용서해요. 힘든 건, 계속 짐을 지면서도 상대가 알아서 알아주길 바란다는 점이에요.',
      '',
      "이번 주엔 바라는 것 하나를 쉬운 말로 소리 내어 말해 보세요. 두 쪽 모두 '**기대어도 된다**'를 가리켜요.",
    ].join('\n'),
    [
      '**네, 다만 봄이 지나서요. 내년 연애는 4월 초부터 8월 초까지가 가장 따뜻해요.**',
      '',
      '한 해 전체는 일 쪽을 많이 요구해서, 계절이 바뀌기 전까지 연애는 조금 그늘에 있어요.',
      '',
      '2월 초부터 3월 초까지, 그리고 9월 초부터 10월 초까지는 연애가 무거운 구간이라 큰 대화는 피하는 게 좋아요.',
      '',
      '이번 주엔 이미 이야기하기 편한 사람 한 명에게 먼저 연락해 보세요.',
    ].join('\n'),
    [
      '**잔잔한 날이에요. 새로 시작하기보다 마무리하기 좋아요.**',
      '',
      '오전엔 일 쪽에 작은 압박이 있으니 점심 전에 작은 일 하나를 끝내 두세요. 저녁엔 풀려서 친구와의 짧은 통화가 잘 맞아요.',
    ].join('\n'),
  ],
}
