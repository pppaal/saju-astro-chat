/**
 * The words of the sheet: old rules in everyday language, short, because the AI builds its own sentences out
 * of them. Nothing here is printed on a page.
 */
import type { SignId, Bi } from '../../types'
import type { LinkArea, RoleGroup, RoleId } from '../../facts/months'
import { b } from '../../words'

/** What a planet stands for. */
export const STANDS_FOR: Readonly<Record<string, Bi>> = {
  Sun: b('attention on you', '나에게 눈길이 가는 일'),
  Moon: b('home and mood', '집과 기분'),
  Mercury: b('talks, messages, papers', '말, 연락, 서류'),
  Venus: b('liking and being liked, nice things', '호감, 좋아하는 것'),
  Mars: b('push, first steps, a short temper', '밀어붙이기, 먼저 나서기, 급한 성미'),
  Jupiter: b('more room, help, goodwill', '여유, 도움, 호의'),
  Saturn: b('duties, limits, patience', '책임, 한계, 참을성'),
  Uranus: b('change without notice', '예고 없는 변화'),
  Neptune: b('unclear details, wishful thinking', '흐릿한 내용, 바라는 대로 믿기'),
  Pluto: b('one matter that takes up all the space', '한 가지 일이 자리를 다 차지함'),
}

/** The planets and corners of the birth chart, each with what it stands for. */
export const NATAL: Readonly<Record<string, Bi>> = {
  Sun: b('your Sun (you and your plans)', '태어날 때의 태양(나와 내 계획)'),
  Moon: b('your Moon (home and mood)', '태어날 때의 달(집과 기분)'),
  Mercury: b('your Mercury (talks, messages, decisions)', '태어날 때의 수성(말, 연락, 결정)'),
  Venus: b('your Venus (closeness, what you like)', '태어날 때의 금성(가까운 사이, 좋아하는 것)'),
  Mars: b('your Mars (drive and patience)', '태어날 때의 화성(추진력과 참을성)'),
  Jupiter: b('your Jupiter (big plans)', '태어날 때의 목성(크게 벌이는 계획)'),
  Saturn: b('your Saturn (old duties and promises)', '태어날 때의 토성(오래된 책임과 약속)'),
  Ascendant: b('your rising point (how you come across)', '상승점(남에게 보이는 모습)'),
  MC: b('your career point (what people at work think of you)', '직업 지점(일에서 듣는 평)'),
}

/** The angle between two planets, in words that hold for the angle itself. */
export const ANGLE: Readonly<Record<string, Bi>> = {
  conjunction: b('exactly on', '정확히 겹침'),
  sextile: b('at a helpful angle to', '도와주는 각도'),
  trine: b('at a helpful angle to', '도와주는 각도'),
  square: b('at a hard angle to', '부딪히는 각도'),
  opposition: b('directly opposite', '정반대 자리'),
}

/** The twelve parts of the Western chart. */
export const PART: Readonly<Record<number, Bi>> = {
  1: b('you, your looks and first impressions', '나, 겉모습과 첫인상'),
  2: b('your own money and things you pay for', '내 돈, 사고 내는 것'),
  3: b(
    'messages, short trips, brothers and sisters, the neighborhood',
    '연락, 짧은 이동, 형제자매, 동네'
  ),
  4: b('home and family', '집과 가족'),
  5: b('fun, dating, hobbies, children', '놀이, 연애, 취미, 자녀'),
  6: b('daily work and routine', '매일의 일과 생활 습관'),
  7: b('one-to-one ties: a partner, a close contract', '일대일 사이: 짝, 가까운 계약'),
  8: b(
    "shared money: loans, taxes, insurance, a partner's money",
    '같이 쓰는 돈: 대출, 세금, 보험, 상대의 돈'
  ),
  9: b('travel, study, people from elsewhere', '여행, 공부, 먼 곳 사람'),
  10: b('career and what people at work think of you', '직업과 일에서 듣는 평'),
  11: b('friends and groups', '친구와 모임'),
  12: b('quiet, private time, things not yet said', '조용한 혼자만의 시간, 아직 말하지 않은 일'),
}

/** The part of life a letter of the birth chart stands for. */
export const AREA: Readonly<Record<LinkArea, Bi>> = {
  year: b('family', '가족'),
  month: b('work', '일'),
  day: b('the person closest to you', '가장 가까운 사람'),
  time: b('your own plans and side projects', '내 계획과 따로 하는 일'),
  self: b('you yourself', '나 자신'),
}

/** What a letter means for somebody, by the ten roles. */
export const ROLE_MEANS: Readonly<Record<RoleId, Bi>> = {
  비견: b('people on your level, doing your own thing', '나와 비슷한 위치의 사람, 내 방식'),
  겁재: b(
    'friends who also compete with you; shared bills',
    '친구이면서 경쟁하는 사람, 나눠 내는 돈'
  ),
  식신: b('making things without hurry', '서두르지 않고 만드는 일'),
  상관: b('saying what you think', '생각을 말로 꺼내는 일'),
  편재: b(
    'money that comes and goes: new contacts, quick chances',
    '들고 나는 돈: 새로 아는 사람, 금방 지나가는 기회'
  ),
  정재: b('steady money and kept promises', '꾸준한 돈과 지킨 약속'),
  편관: b('pressure and hard deadlines', '압박과 빡빡한 마감'),
  정관: b('rules, bosses, an official role', '규칙, 윗사람, 공식적인 자리'),
  편인: b('experts, unusual ideas, time alone', '전문가, 색다른 생각, 혼자 있는 시간'),
  정인: b('people who help and teach you, papers, rest', '도와주고 가르쳐 주는 사람, 서류, 쉼'),
}

/** The same letters as a reason to ask for something: what helps a request, not what weighs. */
export const ASK_MEANS: Readonly<Partial<Record<RoleId, Bi>>> = {
  편관: b('people who decide, and decide fast', '결정하는 사람, 결정이 빠름'),
  정관: b('bosses and official answers', '윗사람과 공식적인 대답'),
  편인: b('experts who listen to an unusual idea', '색다른 생각도 들어 주는 전문가'),
  정인: b('people who help and teach you', '도와주고 가르쳐 주는 사람'),
}

/** The same ten in five groups, for an element. */
export const GROUP_MEANS: Readonly<Record<RoleGroup, Bi>> = {
  companion: b('friends, equals, sharing', '친구, 동료, 나누기'),
  output: b('making things and saying what you think', '만들기와 생각을 말하기'),
  wealth: b('money and practical things', '돈과 생활'),
  officer: b('work, rules, duty', '일, 규칙, 책임'),
  resource: b('learning, papers, rest, being looked after', '배움, 서류, 쉼, 보살핌 받기'),
}

/** Traits by sign: rising sign, Sun, Moon (when upset or at home), Mercury (talk), Venus (likes), Mars (acts). */
export type TraitId = 'asc' | 'sun' | 'moon' | 'mercury' | 'venus' | 'mars'
export const TRAIT: Readonly<Record<SignId, Readonly<Record<TraitId, Bi>>>> = {
  aries: {
    asc: b('direct, quick, speaks first', '직설적이고 빠르고 먼저 말함'),
    sun: b('wants to go first and try it', '먼저 해 보고 싶어 함'),
    moon: b('anger comes fast and passes fast', '화가 빨리 나고 빨리 가라앉음'),
    mercury: b('says it short and straight', '짧고 곧게 말함'),
    venus: b('shows interest early and openly', '좋아하면 일찍, 드러나게 표현함'),
    mars: b('starts at once, dislikes waiting', '바로 시작하고 기다리기를 싫어함'),
  },
  taurus: {
    asc: b('calm, unhurried', '차분하고 서두르지 않음'),
    sun: b('keeps going at one pace, wants it solid', '같은 속도로 꾸준하고 튼튼한 걸 원함'),
    moon: b('needs quiet, food and no rush', '조용함과 맛있는 것, 재촉 없는 시간이 필요함'),
    mercury: b('thinks slowly and remembers', '천천히 생각하고 오래 기억함'),
    venus: b(
      'loyal, loves comfort and touchable things',
      '한결같고 편안하고 손에 잡히는 걸 좋아함'
    ),
    mars: b('slow to start, hard to stop', '시작은 느린데 멈추지 않음'),
  },
  gemini: {
    asc: b('chatty, curious', '말이 많고 궁금한 게 많음'),
    sun: b('curious, does two things at once', '호기심 많고 두 가지를 동시에 함'),
    moon: b('talks it over to understand it', '말하면서 마음을 정리함'),
    mercury: b('quick with words, jumps between topics', '말이 빠르고 화제를 넘나듦'),
    venus: b('falls for good conversation', '대화가 잘 통하면 끌림'),
    mars: b('argues with words, starts several things', '말로 다투고 여러 개를 벌임'),
  },
  cancer: {
    asc: b('careful at first, then warm', '처음엔 조심스럽고 나중에 다정함'),
    sun: b('looks after people, holds on to the past', '사람을 챙기고 지난 일을 간직함'),
    moon: b('goes home, wants one person to ask', '집으로 들어가고 한 사람이 물어봐 주길 바람'),
    mercury: b('remembers how things were said', '말투까지 기억함'),
    venus: b('shows love by looking after someone', '챙겨 주는 걸로 좋아함을 보임'),
    mars: b('takes the side road, avoids open fights', '정면으로 다투지 않고 돌아서 감'),
  },
  leo: {
    asc: b('noticed on entering a room', '들어서면 눈에 띔'),
    sun: b('wants to be seen for good work', '잘한 일을 알아봐 주길 바람'),
    moon: b(
      'acts as if nothing happened, hopes somebody notices',
      '아무 일 없는 척하고 누가 알아주길 바람'
    ),
    mercury: b('tells it with drama', '이야기를 크게 풀어냄'),
    venus: b('generous, praises in public', '인심이 좋고 남들 앞에서 칭찬함'),
    mars: b('works best with an audience', '보는 사람이 있을 때 제일 잘함'),
  },
  virgo: {
    asc: b('neat, careful', '단정하고 꼼꼼함'),
    sun: b('sees the mistake first, wants to be useful', '틀린 곳이 먼저 보이고 쓸모 있고 싶어 함'),
    moon: b('calms down by tidying and lists', '정리하고 목록을 쓰면서 가라앉음'),
    mercury: b('exact, checks twice', '정확하고 두 번 확인함'),
    venus: b('shows love by fixing something', '뭔가 고쳐 주는 걸로 좋아함을 보임'),
    mars: b('works in small exact steps', '작고 정확하게 한 단계씩 함'),
  },
  libra: {
    asc: b('friendly, polite, opinion comes late', '상냥하고 예의 바르고 의견은 늦게 나옴'),
    sun: b('weighs both sides, wants it fair', '양쪽을 재 보고 공평한 걸 원함'),
    moon: b('says "it\'s fine" and thinks about it for days', '괜찮다고 하고 며칠을 생각함'),
    mercury: b('hears both sides, decides late', '양쪽 말을 다 듣고 늦게 정함'),
    venus: b('charming, leaves the choice to the other', '매력 있고 고르는 건 상대에게 맡김'),
    mars: b('avoids open conflict, then gives way', '다툼을 피하다가 져 줌'),
  },
  scorpio: {
    asc: b('says little, looks closely', '말은 적고 유심히 봄'),
    sun: b('all or nothing, keeps secrets well', '전부 아니면 전무, 비밀을 잘 지킴'),
    moon: b(
      'tells nobody and remembers the exact words',
      '아무에게도 말하지 않고 들은 말을 그대로 기억함'
    ),
    mercury: b('asks the one question that matters', '핵심을 찌르는 질문 하나를 함'),
    venus: b('loves one person deeply, tests first', '한 사람을 깊이 좋아하고 먼저 떠봄'),
    mars: b('works long and silently toward one goal', '한 목표를 두고 말없이 오래 함'),
  },
  sagittarius: {
    asc: b('open, jokes with strangers', '시원하고 처음 본 사람과도 농담함'),
    sun: b('needs a far goal and open space', '먼 목표와 트인 자리가 필요함'),
    moon: b('walks it off, then jokes', '한참 걷고 와서 농담함'),
    mercury: b('big picture first, details later', '큰 그림 먼저, 세부는 나중'),
    venus: b('likes people who widen the view', '시야를 넓혀 주는 사람을 좋아함'),
    mars: b(
      'jumps in, loses interest in the last ten percent',
      '뛰어들고 마지막 마무리에 흥미를 잃음'
    ),
  },
  capricorn: {
    asc: b('serious at first, dry humor later', '처음엔 엄해 보이고 농담은 나중'),
    sun: b('long goals, keeps promises', '목표가 길고 약속을 지킴'),
    moon: b('works more when sad', '속상하면 일을 더 함'),
    mercury: b('plain, practical, no small talk', '담백하고 실용적이고 빈말이 없음'),
    venus: b('careful in love, plans it', '사랑에 신중하고 계획함'),
    mars: b('steady climber, finishes', '꾸준히 올라가고 끝을 냄'),
  },
  aquarius: {
    asc: b('friendly but hard to place', '친절한데 어떤 사람인지 바로는 모름'),
    sun: b(
      'thinks for themself, dislikes rules without reason',
      '스스로 생각하고 이유 없는 규칙을 싫어함'
    ),
    moon: b("explains feelings like somebody else's problem", '내 감정을 남의 일처럼 설명함'),
    mercury: b('unusual ideas, argues for the principle', '생각이 색다르고 원칙을 따짐'),
    venus: b('starts as a friend, needs freedom', '친구처럼 시작하고 자유가 필요함'),
    mars: b('does it their own way', '자기 방식대로 함'),
  },
  pisces: {
    asc: b('gentle, strangers confide', '순해서 모르는 사람도 털어놓음'),
    sun: b(
      'feels what others feel, drifts without a plan',
      '남의 마음을 잘 느끼고 계획이 없으면 흐트러짐'
    ),
    moon: b("takes in everybody's mood", '주변 사람 기분을 다 받음'),
    mercury: b('thinks in pictures, forgets the list', '그림으로 생각하고 목록은 잊음'),
    venus: b('gives a lot, sees the best in people', '많이 주고 좋은 면만 봄'),
    mars: b('works by mood, avoids direct fights', '기분에 따라 일하고 정면 다툼을 피함'),
  },
}

/** Manner of the partner by the animal of the birth day, the rule of the table SEATS in theme words. */
export const SEAT_MANNER: Readonly<Record<string, Bi>> = {
  子: b('quick, funny, hides the serious part behind jokes', '재치 있고 진지한 건 농담 뒤에 숨김'),
  丑: b('quiet, slow to answer, reliable', '조용하고 대답이 느리고 믿음직함'),
  寅: b('responsible, takes charge', '책임감이 강하고 먼저 나섬'),
  卯: b(
    'kind, sincere, waits for the other to say it first',
    '다정하고 진심이고 상대가 먼저 말하길 기다림'
  ),
  辰: b('strong-minded, likes to decide', '주관이 뚜렷하고 정하는 걸 좋아함'),
  巳: b('guarded at first, watches, keeps things in', '처음엔 조심스럽고 지켜보고 담아 둠'),
  午: b('cheerful, always with people', '밝고 늘 사람들과 있음'),
  未: b('considerate, does not say when something bothers them', '배려가 깊고 불편해도 말을 안 함'),
  申: b('clever, fixes things, competes', '영리하고 뭐든 고치고 겨루기를 좋아함'),
  酉: b(
    'neat, warm but impatient, corrects small things',
    '단정하고 따뜻한데 급하고 작은 걸 지적함'
  ),
  戌: b('gentle, loyal, never shows off', '순하고 의리 있고 티 내지 않음'),
  亥: b(
    'gentle, a homebody, prefers one person to ten',
    '온순하고 집을 좋아하고 여럿보다 한 사람이 편함'
  ),
}
