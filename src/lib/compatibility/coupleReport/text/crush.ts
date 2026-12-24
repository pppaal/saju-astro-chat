/**
 * For somebody with a crush. The text speaks to the visitor about the other one, {N}. It says how
 * {N} texts and how to ask. It never says how {N} feels, never reads "ok" or silence as a yes, and
 * has a sentence for a no. No line of the couple tables is used here.
 */
import type { Animal } from '../facts/letters'
import type { Sign } from '../facts/sky'
import type { DayPicture } from '../types'
import type { Row } from './fill'

export interface AskBySign {
  /** Opens the report, at most 15 words. */
  lead: Row
  /** To a friend, without the other one's name: "It says I should ... Should I?" */
  friend: Row
  /** What the sign of Mercury is like, for the reason. */
  gloss: Row
  /** The row about the phone. */
  phone: Row
}

export const ASK_BY_MERCURY: Readonly<Record<Sign, AskBySign>> = {
  Aries: {
    lead: [
      'Skip the hint. {N} reads the first four words.',
      '돌려 말하지 마세요. {N}은 앞의 네 마디만 읽어요.',
    ],
    friend: ['skip the hint and just ask', '돌려 말하지 말고 그냥 물어보래'],
    gloss: ['the sign that gets to the point', '바로 본론으로 가는'],
    phone: [
      '{N} sends four words and means all four. Don’t look for a fifth.',
      '{N}은 네 마디를 보내고, 그 네 마디가 전부 진심이에요. 다섯 번째는 찾지 마세요.',
    ],
  },
  Taurus: {
    lead: [
      'Ask {N} once, and don’t count the hours. A real answer takes a day.',
      '{N}에게 한 번만 물어보고 시간을 재지 마세요. 제대로 된 답은 하루가 걸려요.',
    ],
    friend: ['ask once and not count the hours', '한 번만 물어보고 시간은 재지 말래'],
    gloss: ['the sign that takes its time', '천천히 답하는'],
    phone: [
      '{N} answers tomorrow, and it’s a real answer. One question is enough.',
      '{N}은 내일 답해요. 대신 제대로 된 답이에요. 한 번만 물어보면 돼요.',
    ],
  },
  Gemini: {
    lead: [
      'Send the strange question first. {N} can’t leave one alone.',
      '엉뚱한 질문부터 보내세요. {N}은 그런 걸 그냥 못 넘겨요.',
    ],
    friend: ['send the strange question first', '엉뚱한 질문부터 보내래'],
    gloss: ['the sign that likes a question', '질문을 좋아하는'],
    phone: [
      '{N} sends nine messages and a video. Everybody gets that many.',
      '{N}은 메시지 아홉 개와 영상 하나를 보내요. 누구에게나 그만큼 보내요.',
    ],
  },
  Cancer: {
    lead: [
      'Ask how {N}’s day was before you ask about Friday.',
      '금요일 얘기를 꺼내기 전에 {N}의 하루가 어땠는지 물어보세요.',
    ],
    friend: [
      'ask about the day first and about Friday second',
      '하루가 어땠는지부터 묻고, 금요일은 그다음에 물어보래',
    ],
    gloss: ['the sign that listens to the tone', '말투를 듣는'],
    phone: [
      '{N} reads all of it and answers when there’s time to do it well. That can be a no, too.',
      '{N}은 끝까지 읽고, 제대로 답할 수 있을 때 답해요. 그 답이 아니라는 말일 수도 있어요.',
    ],
  },
  Leo: {
    lead: [
      'Say what was good about it. {N} will remember the exact words.',
      '뭐가 좋았는지 말해 주세요. {N}은 그 말을 그대로 기억해요.',
    ],
    friend: ['say what was good about it', '뭐가 좋았는지 말해 주래'],
    gloss: ['the sign that keeps a compliment', '칭찬을 간직하는'],
    phone: [
      '{N} sends voice memos with a good ending. Everybody gets those.',
      '{N}은 마무리가 멋진 음성 메시지를 보내요. 모두에게 그렇게 보내요.',
    ],
  },
  Virgo: {
    lead: [
      'Be on time and get the small thing right. {N} notices.',
      '제때 가고 작은 걸 제대로 하세요. {N}은 알아채요.',
    ],
    friend: ['be on time and get the small thing right', '제때 가고 작은 걸 제대로 하래'],
    gloss: ['the sign that sees the small thing', '작은 걸 보는'],
    phone: [
      '{N} sends a second message to fix the typo in the first. It only means the typo.',
      '{N}은 오타를 고치는 메시지를 한 통 더 보내요. 오타 때문이지, 다른 뜻은 없어요.',
    ],
  },
  Libra: {
    lead: ['Give {N} two options, not twelve.', '{N}에게는 열두 개 말고 두 개만 보여 주세요.'],
    friend: ['offer two options, not twelve', '열두 개 말고 두 개만 보여 주래'],
    gloss: ['the sign that likes to compare', '견줘 보는 걸 좋아하는'],
    phone: [
      '{N} writes “totally” to almost everything. Ask about a day, and you’ll know more.',
      '{N}은 웬만하면 “완전 그렇지”라고 써요. 날짜를 물어보면 더 알 수 있어요.',
    ],
  },
  Scorpio: {
    lead: [
      '{N} will ask you one real question. Have a true answer.',
      '{N}은 진짜 질문 하나를 할 거예요. 솔직한 답을 준비하세요.',
    ],
    friend: ['have a true answer ready', '솔직한 답을 준비해 두래'],
    gloss: ['the sign that wants the real answer', '진짜 답을 원하는'],
    phone: [
      '{N} answers with one question. Answer that one first.',
      '{N}은 질문 하나로 답해요. 그것부터 대답하세요.',
    ],
  },
  Sagittarius: {
    lead: [
      'Ask {N} to go somewhere, not to talk about something.',
      '{N}에게는 얘기하자고 말고 어디 가자고 하세요.',
    ],
    friend: ['ask to go somewhere, not to talk', '얘기하자고 말고 어디 가자고 하래'],
    gloss: ['the sign that would rather go', '일단 나가고 보는'],
    phone: [
      '{N} sends five in a row. The fifth is the point, so read to the end.',
      '{N}은 다섯 개를 연달아 보내요. 다섯 번째가 본론이니 끝까지 읽으세요.',
    ],
  },
  Capricorn: {
    lead: [
      'Name a day, a time and a place. {N} likes a plan.',
      '날짜와 시간과 장소를 말하세요. {N}은 계획을 좋아해요.',
    ],
    friend: ['name a day, a time and a place', '날짜랑 시간이랑 장소를 말하래'],
    gloss: ['the sign that likes a plan', '계획을 좋아하는'],
    phone: [
      '{N} keeps it short. “Ok” only means ok, so ask.',
      '{N}은 짧게 써요. “ㅇㅇ”은 그냥 알았다는 뜻이에요. 그러니 물어보세요.',
    ],
  },
  Aquarius: {
    lead: [
      'Send {N} the odd article, not the good-morning text.',
      '{N}에게는 아침 인사 말고 엉뚱한 기사를 보내세요.',
    ],
    friend: ['send the odd article, not good morning', '아침 인사 말고 엉뚱한 기사를 보내래'],
    gloss: ['the sign that likes an odd idea', '엉뚱한 생각을 좋아하는'],
    phone: [
      '{N} answers with an article. It’s a good article, and neither a yes nor a no.',
      '{N}은 기사 링크로 답해요. 좋은 기사예요. 좋다는 말도 싫다는 말도 아니고요.',
    ],
  },
  Pisces: {
    lead: ['Send {N} a song. Don’t explain it.', '{N}에게 노래를 보내세요. 설명은 하지 말고요.'],
    friend: ['send a song and not explain it', '노래만 보내고 설명은 하지 말래'],
    gloss: ['the sign that hears the song behind it', '말 뒤의 노래를 듣는'],
    phone: [
      '{N} types, deletes, types, and sends a song. Say thanks for the song, then ask.',
      '{N}은 썼다가 지우고, 다시 쓰다가 노래를 보내요. 노래 고맙다고 하고, 그다음에 물어보세요.',
    ],
  },
}

/** Mercury changed signs on that birthday: the first line comes from the picture instead. */
export const ASK_BY_PICTURE: Readonly<Record<DayPicture, { lead: Row; friend: Row }>> = {
  tree: {
    lead: [
      'Ask {N} straight out. One sentence is enough.',
      '{N}에게는 돌리지 말고 물어보세요. 한 문장이면 돼요.',
    ],
    friend: ['ask straight out, in one sentence', '돌리지 말고 한 문장으로 물어보래'],
  },
  flower: {
    lead: [
      'Ask {N} about something small first. Then ask about Friday.',
      '{N}에게는 작은 것부터 물어보세요. 금요일 얘기는 그다음에요.',
    ],
    friend: ['ask about something small first', '작은 것부터 물어보래'],
  },
  sun: {
    lead: [
      'Ask {N} in daylight, and leave out the big speech.',
      '{N}에게는 밝은 낮에 물어보세요. 긴 연설은 빼고요.',
    ],
    friend: ['ask in daylight and leave out the big speech', '밝은 낮에, 긴 연설은 빼고 물어보래'],
  },
  candle: {
    lead: [
      'Ask {N} when it’s quiet, not in the group chat.',
      '{N}에게는 단체 대화방 말고 조용할 때 물어보세요.',
    ],
    friend: ['ask when it’s quiet, not in the group chat', '단체 대화방 말고 조용할 때 물어보래'],
  },
  mountain: {
    lead: [
      'Ask {N} once and give it a day. Nobody hurries a mountain.',
      '{N}에게는 한 번만 묻고 하루를 주세요. 산은 재촉한다고 안 움직여요.',
    ],
    friend: ['ask once and give it a day', '한 번만 묻고 하루를 주래'],
  },
  garden: {
    lead: [
      'Bring {N} something to eat. Then ask.',
      '{N}에게는 먹을 걸 하나 건네고, 그다음에 물어보세요.',
    ],
    friend: ['bring something to eat and then ask', '먹을 걸 하나 건네고 물어보래'],
  },
  steel: {
    lead: [
      'Say it to {N} in one straight sentence. That’s the polite way here.',
      '{N}에게는 한 문장으로 곧게 말하세요. 그게 예의예요.',
    ],
    friend: ['say it in one straight sentence', '한 문장으로 곧게 말하래'],
  },
  jewel: {
    lead: [
      'Get one small detail right. {N} will see it.',
      '작은 것 하나를 제대로 하세요. {N}은 그걸 봐요.',
    ],
    friend: ['get one small detail right', '작은 것 하나를 제대로 하래'],
  },
  river: {
    lead: [
      'Ask {N} to come along somewhere. Sitting still is harder.',
      '{N}에게는 어디 같이 가자고 하세요. 가만히 앉아 있는 걸 힘들어해요.',
    ],
    friend: ['ask to go somewhere together', '어디 같이 가자고 하래'],
  },
  rain: {
    lead: [
      'Mean it when you ask. {N} notices when you don’t.',
      '진심으로 물어보세요. 아니면 {N}이 알아채요.',
    ],
    friend: ['mean it when I ask', '진심으로 물어보래'],
  },
}

export interface MessageBySign {
  message: Row
  /** What the sign of Venus is like, for the reason. */
  gloss: Row
}

/** {D} is the day: Friday, because the days to ask are Fridays when there is a good one. */
export const MESSAGE_BY_VENUS: Readonly<Record<Sign, MessageBySign>> = {
  Aries: {
    message: [
      'Coffee, {D} at six? Yes or no, both are fine.',
      '{D} 여섯 시에 커피 어때? 싫으면 싫다고 해도 돼.',
    ],
    gloss: ['the sign that likes a straight question', '곧은 질문을 좋아하는'],
  },
  Taurus: {
    message: [
      'I know a place with real pie. {D} at two?',
      '파이가 진짜 맛있는 집을 알아. {D} 두 시 어때?',
    ],
    gloss: ['the sign that comes for the pie', '맛있는 걸 좋아하는'],
  },
  Gemini: {
    message: [
      'I have a question that needs a coffee. {D}?',
      '커피가 필요한 질문이 하나 있어. {D} 어때?',
    ],
    gloss: ['the sign that likes to be asked', '물어봐 주는 걸 좋아하는'],
  },
  Cancer: {
    message: [
      'I’m going out for soup on {D}. Want to come along?',
      '{D}에 따뜻한 국물 먹으러 가는데, 같이 갈래?',
    ],
    gloss: ['the sign that likes a warm place', '따뜻한 자리를 좋아하는'],
  },
  Leo: {
    message: [
      'You were the funniest person there last week. Coffee on {D}?',
      '지난주에 거기서 네가 제일 재밌었어. {D}에 커피 어때?',
    ],
    gloss: ['the sign that likes to be seen', '알아봐 주는 걸 좋아하는'],
  },
  Virgo: {
    message: [
      'Coffee on {D}, 6:15, the place by the library. Does that work?',
      '{D} 6시 15분, 도서관 옆 카페에서 커피. 시간 돼?',
    ],
    gloss: ['the sign that likes the details', '자세한 걸 좋아하는'],
  },
  Libra: {
    message: ['Coffee or a walk on {D}? You pick.', '{D}에 커피 아니면 산책? 네가 골라.'],
    gloss: ['the sign that likes to choose', '고르는 걸 좋아하는'],
  },
  Scorpio: {
    message: [
      'I’d like to get to know you better. Coffee on {D}?',
      '너를 좀 더 알고 싶어. {D}에 커피 어때?',
    ],
    gloss: ['the sign that can tell when you mean it', '진심을 알아보는'],
  },
  Sagittarius: {
    message: [
      'Coffee to go and a long walk on {D}. Want to come?',
      '{D}에 커피 들고 길게 걸으려고 해. 같이 갈래?',
    ],
    gloss: ['the sign that would rather walk', '걷는 걸 좋아하는'],
  },
  Capricorn: {
    message: [
      '{D} at six, one coffee, one hour. Does that fit?',
      '{D} 여섯 시, 커피 한 잔, 한 시간. 괜찮아?',
    ],
    gloss: ['the sign that likes to know how long it takes', '얼마나 걸리는지 알고 싶어 하는'],
  },
  Aquarius: {
    message: [
      'What’s one place in town you’ve never been to? Want to go {D}?',
      '이 동네에서 아직 안 가 본 데 있어? {D}에 같이 가 볼래?',
    ],
    gloss: ['the sign that likes something new', '새로운 걸 좋아하는'],
  },
  Pisces: {
    message: [
      'I’ve had one song in my head all week. Coffee on {D}? I’ll play it for you.',
      '일주일째 머리에서 안 떠나는 노래가 있어. {D}에 커피 마시면서 들려줄까?',
    ],
    gloss: ['the sign that likes a song', '노래를 좋아하는'],
  },
}

/** Venus changed signs on that birthday. */
export const MESSAGE_PLAIN: Row = MESSAGE_BY_VENUS.Aries.message
export const FRIDAY: Row = ['Friday', '금요일']

/** When to write, only for hours between 9 am and 9 pm. */
export const WRITE_AT: Partial<Record<Animal, Row>> = {
  snake: [
    'Write around ten in the morning. Before nine {N} isn’t open for questions.',
    '아침 열 시쯤 쓰세요. 아홉 시 전에는 {N}이 질문을 안 받아요.',
  ],
  horse: [
    'Write around noon. That’s when {N} is most awake.',
    '정오쯤 쓰세요. {N}이 제일 또렷한 때예요.',
  ],
  goat: [
    'Write around two. {N} is lying down and thinking.',
    '두 시쯤 쓰세요. {N}은 누워서 생각하고 있어요.',
  ],
  monkey: [
    'Write around four. Between three and five {N} gets everything done.',
    '네 시쯤 쓰세요. {N}은 세 시에서 다섯 시 사이에 뭐든 끝내요.',
  ],
  rooster: [
    'Write around six, when {N} is wrapping up the day.',
    '여섯 시쯤 쓰세요. {N}이 하루를 마무리하는 때예요.',
  ],
  dog: [
    'Write around eight. {N} wakes up after dinner.',
    '여덟 시쯤 쓰세요. {N}은 저녁을 먹어야 깨어나요.',
  ],
}

/** The other animals: no clock time is named, because nobody should text at those hours. */
export const WRITE_BY_DAY: Readonly<Record<'early' | 'late', Row>> = {
  early: [
    'Write around lunch. {N} is most awake when nobody should get a text yet.',
    '점심때쯤 쓰세요. {N}이 제일 또렷한 때는 아직 아무에게도 문자하면 안 되는 이른 시간이에요.',
  ],
  late: [
    'Write in the early evening. {N} is most awake when nobody should get a text anymore.',
    '초저녁에 쓰세요. {N}이 제일 또렷한 때는 이제 아무에게도 문자하면 안 되는 늦은 시간이에요.',
  ],
}

export const CRUSH = {
  underLead: [
    'This can’t tell you if {N} likes you. It can tell you how to ask.',
    '이 글은 {N}의 마음은 몰라요. 어떻게 물어보면 좋은지는 알려 드릴 수 있어요.',
  ],
  closing: [
    'Ask once. If the answer is no, or nothing comes back, leave it there. You asked well.',
    '한 번만 물어보세요. 아니라고 하거나 답이 없으면 거기까지예요. 잘 물어보신 거예요.',
  ],
  phoneTitle: ['The other phone', '상대의 연락'],
  hoursTitle: ['When to write', '언제 쓰면 좋을까'],
  misreadTitle: ['Save this one for later', '이 말은 아껴 두세요'],
  misread: ['You write, “{s}” {N} reads, “{h}”', '“{s}”라고 쓰면 {N}은 “{h}”로 읽어요.'],
  whyLead: [
    'Why: {N}’s Mercury, the planet of messages, is in {S}, {g}.',
    '근거: 연락의 별 수성이 {N}은 {g} {S}에 있어요.',
  ],
  whyLeadPicture: [
    'Why: in saju {N}’s birth day is {P}.',
    '근거: 사주에서 {N}의 태어난 날은 {P|이에요}.',
  ],
  whyPhone: ['Why: Mercury in {S} again.', '근거: 이번에도 {S}의 수성이에요.'],
  whyHours: [
    'Why: {N} was born on {x} day, and {H} is the {X}’s time.',
    '근거: {N}은 {X}의 날에 태어났고, {H}가 {X}의 시간이에요.',
  ],
  whyByDay: [
    'Why: {N} was born on {x} day, and the {X} has its time while most people sleep.',
    '근거: {N}은 {X}의 날에 태어났고, {X}의 시간은 남들이 자는 때예요.',
  ],
  whyMisread: [
    'Why: the planet of temper was in {S} for you and in {T} for {N}.',
    '근거: 욱하는 마음의 별이 나는 {S}, {N}은 {T}에 있었어요.',
  ],
  whyMisreadSame: [
    'Why: the planet of temper was in {S} for you and {N} alike.',
    '근거: 욱하는 마음의 별이 나도 {N}도 {S}에 있었어요.',
  ],
  whyMessage: [
    'Why: {N}’s Venus, the planet of affection, is in {S}, {g}.',
    '근거: 애정의 별 금성이 {N}은 {g} {S}에 있어요.',
  ],
  whyMessagePlain: [
    'Why: a short question with a day in it is easy to answer, and a no is fine.',
    '근거: 날짜가 들어간 짧은 질문은 답하기 쉬워요. 싫다고 해도 괜찮고요.',
  ],
  /** Under "How we know", when the first line comes from the picture. */
  howPicture: [
    'Saju gives every birth day one of ten pictures. What it says about asking is ours.',
    '사주는 태어난 날마다 열 가지 그림 가운데 하나를 줘요. 물어보는 방법은 거기서 저희가 읽었어요.',
  ],
  shortWhy: ['Mercury in {S}, {g}.', '연락의 별 수성이 {g} {S}에 있어요.'],
  shortWhyPicture: [
    'In Korean birthday reading that’s {P}.',
    '사주에서 태어난 날의 그림이 {P|이에요}.',
  ],
  button: ['Ask a friend first', '친구에게 먼저 물어보기'],
  message: ['It says I should {f}. Should I?', '{f}. 나 그렇게 할까?'],
  reply: ['I read it. Call me, we have to talk about {P}.', '읽었어. 전화해, {P} 님 얘기 좀 하자.'],
  linkTop: ['{A} wants your advice about {P}.', '{A}이 {P} 님 일로 조언을 구해요.'],
  linkTopUnnamed: ['A friend wants your advice about {P}.', '친구가 {P} 님 일로 조언을 구해요.'],
} as const satisfies Record<string, Row>
