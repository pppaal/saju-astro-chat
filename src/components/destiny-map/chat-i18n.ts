export type LangKey = 'en' | 'ko'

/** What useChatApi and CrisisWindow say. All other words of the chat are in counselor/chat/words.ts. */
export type Copy = {
  error: string
  fallbackNote: string
  noResponse: string
  crisisTitle: string
  crisisMessage: string
  crisisHotline: string
  /** One tap each: call or text. Same lines and order as crisisMessage, then a further one. */
  crisisLines: { label: string; href: string }[]
  crisisClose: string
  groundingTip: string
}

export const CHAT_I18N: Record<LangKey, Copy> = {
  en: {
    error: 'Something went wrong. Please ask again.',
    fallbackNote: 'This answer is simpler than usual.',
    noResponse: 'No answer came back. Please ask again.',
    crisisTitle: "We're Here For You",
    crisisMessage:
      'It sounds like you are going through a very difficult time. Support is available.',
    crisisHotline: 'Crisis Hotline',
    crisisLines: [
      { label: 'Call 988 (US)', href: 'tel:988' },
      { label: 'Text 988 (US)', href: 'sms:988' },
      { label: 'Call 109 (Korea)', href: 'tel:109' },
      { label: 'Call 116 123 (UK)', href: 'tel:116123' },
    ],
    crisisClose: 'I understand',
    groundingTip: 'Take a deep breath and notice 5 things you can see around you.',
  },
  ko: {
    error: '문제가 생겼어요. 다시 물어봐 주세요.',
    fallbackNote: '평소보다 간단한 답이에요.',
    noResponse: '답이 오지 않았어요. 다시 물어봐 주세요.',
    crisisTitle: '지금 바로 도움을 받을 수 있어요',
    crisisMessage:
      '지금 많이 힘드시죠. 혼자 버티지 않아도 됩니다. 전문 상담과 긴급 도움을 받을 수 있어요.',
    crisisHotline: '위기 상담 전화',
    crisisLines: [
      { label: '988 전화 (미국)', href: 'tel:988' },
      { label: '988 문자 (미국)', href: 'sms:988' },
      { label: '109 전화 (한국)', href: 'tel:109' },
      { label: '1577-0199 전화 (한국 정신건강)', href: 'tel:15770199' },
    ],
    crisisClose: '확인했어요',
    groundingTip: '잠시 숨을 고르고, 지금 눈에 보이는 것 다섯 가지를 천천히 짚어보세요.',
  },
}

export const CRISIS_KEYWORDS: Record<string, string[]> = {
  ko: ['죽고 싶', '자살', '끝내고 싶', '사라지고 싶', '자해', '삶이 싫'],
  en: ['kill myself', 'suicide', 'end it all', 'want to die', 'self harm'],
}

export function detectCrisis(text: string, lang: LangKey): boolean {
  const keywords = CRISIS_KEYWORDS[lang] || CRISIS_KEYWORDS.en
  const lowerText = text.toLowerCase()
  return keywords.some((kw) => lowerText.includes(kw.toLowerCase()))
}
