import type { SiteLocale } from '@/components/site/links'
import type { Point } from '@/components/site/Points'
import type { CurveFacts, LifeFacts, Talent, When } from '@/lib/report/facts/lifeFacts'

type Slope = NonNullable<CurveFacts['slope']>
type Lot = LifeFacts['lots'][number]['key']

interface LifeWords {
  /** Before there is a birthday. */
  start: { title: string; subtitle: string; button: string; points: readonly Point[] }
  title: string
  lead: string
  tooMany: { title: string; text: string; action: string }
  curve: {
    titles: Record<Slope | 'none', string>
    /** What the drawing shows, for a screen reader. */
    alt: (lastAge: number, now: number | null) => string
    birth: string
    age: (age: number) => string
    now: string
    you: string
    here: (age: number, stage: string) => string
    nextHigh: string
    nextLow: string
    around: (at: When) => string
    climbs: string
    nextTurn: string
    at: (at: When) => string
    all: string
    highs: string
    lows: string
    list: (all: readonly When[]) => string
    made: string
    madeText: readonly string[]
  }
  pattern: { title: (name: string) => string; tagline: (tagline: string, name: string) => string }
  share: {
    text: string
    linkTitle: string
    linkText: (type: string) => string
    pictureTitle: string
    label: string
    invite: string
    curve: string
  }
  decades: {
    title: string
    lead: string
    levels: readonly [string, string, string, string, string]
    here: string
    ages: string
    years: (from: number, to: number, name: string) => string
    later: string
    behind: string
  }
  overlap: { title: string; lead: string; good: string; hard: string }
  turns: { title: string; lead: string; now: string; later: string; behind: string }
  year: {
    title: string
    text: (name: string, area: string) => string
    calendar: string
    next: (year: number) => string
  }
  help: {
    title: string
    colors: string
    direction: string
    numbers: string
    people: string
    born: (animals: readonly string[]) => string
    peopleNote: string
    money: string
    watch: string
    watchAt: (all: readonly When[]) => string
    watchNote: string
  }
  strengths: {
    title: string
    strongest: (names: readonly string[]) => string
    count: string
    about: Record<Talent, string>
  }
  behind: { title: string; lead: string }
  day: {
    title: string
    strength: string
    weakness: string
    career: string
    love: string
    /** Instead of work and love, for somebody who is still a child. */
    young: string
  }
  structure: { title: string; personality: string; advice: string; holds: string }
  force: { title: string }
  chart: {
    title: string
    lead: string
    you: string
    structure: string
    strength: string
    strengths: Record<LifeFacts['chart']['strength'], string>
    needs: string
    most: string
  }
  chapters: {
    title: string
    lead: string
    path: string
    body: string
    until: (year: number) => string
    ruled: (sign: string, ruler: string) => string
    now: string
    /** Without a birth time there are no chapters and no points. */
    noTime: string
  }
  lots: {
    title: string
    lead: string
    place: (place: string, house: number, area: string) => string
    about: Record<Lot, string>
  }
  question: string
  notFixed: string
}

const lower = (word: string) => word.charAt(0).toLowerCase() + word.slice(1)

const ordinal = (n: number) => {
  const teen = n % 100 >= 11 && n % 100 <= 13
  return `${n}${(!teen && { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10]) || 'th'}`
}

/** 'Fire', 'Fire and Water', 'Fire, Water and Earth' */
const join = (names: readonly string[], last: string) =>
  names.length < 2
    ? names.join('')
    : `${names.slice(0, -1).join(', ')} ${last} ${names[names.length - 1]}`

/** The age and its year stay on one line. */
const atEn = ({ age, year }: When) => `${age}\u00a0(${year})`
const atKo = ({ age, year }: When) => `${age}세(${year}년)`

export const LIFE_WORDS: Record<SiteLocale, LifeWords> = {
  en: {
    start: {
      title: 'Your life on one curve',
      subtitle:
        'A destiny timeline from your birth date: 10-year cycles and your next turning point, by Korean saju and Western astrology. Free, no sign-in.',
      button: 'See my life curve',
      points: [
        {
          art: 'waves',
          title: 'Your highs and lows',
          text: 'One line from birth to age 90, with a mark for today and the next high.',
        },
        {
          art: 'wheel',
          title: 'Your ten-year cycles',
          text: 'What each ten years is about, and which ones carry you.',
        },
        {
          art: 'key',
          title: 'Your pattern',
          text: 'Late bloomer, steady rise, ups and downs: how your life tends to run.',
        },
      ],
    },
    title: 'Your life on one curve',
    lead: 'Your highs, your lows and your ten-year cycles, read from your birth date by Korean saju and Western astrology.',
    tooMany: {
      title: 'One moment, please',
      text: 'A lot of charts were asked for from your connection just now. Please try again in a few minutes.',
      action: 'Try again',
    },
    curve: {
      titles: {
        rising: 'Right now, your curve is rising',
        falling: 'Right now, your curve is easing off',
        plateau: 'Right now, your curve is even',
        none: 'The curve of your life',
      },
      alt: (lastAge, now) =>
        `A line from birth to age ${lastAge}. It shows the highs and lows of your life${
          now === null ? '' : `, with a mark at age ${now}, where you are now`
        }.`,
      birth: 'Birth',
      age: (age) => `Age ${age}`,
      now: 'Now',
      you: 'Your age',
      here: (age, stage) => (stage ? `${age}, ${lower(stage)}` : `${age}`),
      nextHigh: 'Next high',
      nextLow: 'Next low',
      around: (at) => `Around age ${atEn(at)}`,
      climbs: 'After that it climbs again.',
      nextTurn: 'Next big turn',
      at: (at) => `Age ${atEn(at)}`,
      all: 'Every high and low',
      highs: 'Highs, around age',
      lows: 'Lows, around age',
      list: (all) => all.map(atEn).join(', '),
      made: 'What the line is made of',
      madeText: [
        'It adds up two things: your ten-year and yearly cycles in saju, and the slow planets, from Jupiter outward, as they move across your birth chart.',
        'High means that more goes your way. Low means that more takes effort. The line compares the years of your own life with each other, not your life with anybody else’s.',
      ],
    },
    pattern: {
      title: (name) => `Your pattern: ${lower(name)}`,
      tagline: (tagline) => `${tagline}.`,
    },
    share: {
      text: 'How does your friend’s life run? Behind the link they see your curve, without your birthday, and can draw their own.',
      linkTitle: 'My life on one curve',
      linkText: (type) => `My life pattern: ${lower(type)}. What’s yours?`,
      pictureTitle: 'My life on one curve',
      label: 'My life pattern, by saju and the stars',
      invite: 'What’s your pattern?',
      curve: 'The highs and lows of a life, as a line',
    },
    decades: {
      title: 'Ten years at a time',
      lead: 'Saju gives every ten years a theme of their own. The dots show how high those years lie on your curve.',
      levels: ['Low', 'Fairly low', 'Even', 'Fairly high', 'High'],
      here: 'You are here',
      ages: 'Ages',
      years: (from, to, name) => `${from} to ${to}, ${name} cycle`,
      later: 'Later in life',
      behind: 'The years behind you',
    },
    overlap: {
      title: 'Where both agree on these ten years',
      lead: 'You only see this when your saju cycle and the slow planets point the same way.',
      good: 'Helps you along',
      hard: 'Asks more of you',
    },
    turns: {
      title: 'Big turns ahead',
      lead: 'Points where one part of life closes and the next one opens.',
      now: 'This year',
      later: 'Further ahead',
      behind: 'Turns behind you',
    },
    year: {
      title: 'This year',
      text: (name, area) =>
        `In saju, this year is called ${name}.${area ? ` For you, it leans toward ${area}.` : ''}`,
      calendar: 'See this year day by day',
      next: (year) => `When does your ${year} start? See the free preview`,
    },
    help: {
      title: 'What is on your side',
      colors: 'Colors',
      direction: 'Direction',
      numbers: 'Numbers',
      people: 'People',
      born: (animals) => `Born in a year of the ${animals.join(' or the ')}`,
      peopleNote: 'In saju, these are the people who tend to show up when it counts.',
      money: 'Money',
      watch: 'Slower years',
      watchAt: (all) => `Around age ${join(all.map(atEn), 'and')}`,
      watchNote: 'The curve dips here. Better for keeping what you have than for big bets.',
    },
    strengths: {
      title: 'What comes naturally',
      strongest: (names) =>
        names.length === 1
          ? `${names[0]} is your strongest thread. Plans that use it come easier to you.`
          : `${join(
              names.map((name, i) => (i ? lower(name) : name)),
              'and'
            )} are your strongest threads. Plans that use them come easier to you.`,
      count: 'The dots count the characters in your birth chart that stand for each.',
      about: {
        재성: 'money and results',
        관성: 'work and standing',
        인성: 'learning, and people who help you',
        식상: 'talent and expression',
        비겁: 'your own will and independence',
      },
    },
    behind: {
      title: 'Where this comes from',
      lead: 'Everything above is worked out from your birth chart. Open what you’d like to look into.',
    },
    day: {
      title: 'You, by the day you were born',
      strength: 'Strong side',
      weakness: 'Weak side',
      career: 'Work that suits you',
      love: 'In love',
      young: 'Work and love can wait. For now, try many things and see what you enjoy.',
    },
    structure: {
      title: 'You, by your whole chart',
      personality: 'What you’re like',
      advice: 'What helps',
      holds: 'How steady it is',
    },
    force: { title: 'What your chart has most of' },
    chart: {
      title: 'Your chart in saju words',
      lead: 'The character of the day you were born on stands for you. The rest of the chart says how much it can carry and what helps it.',
      you: 'Your character',
      structure: 'Structure',
      strength: 'Strength',
      strengths: { strong: 'Strong', balanced: 'Balanced', weak: 'Gentle' },
      needs: 'What helps it',
      most: 'Strongest element',
    },
    chapters: {
      title: 'The chapters of your life, by astrology',
      lead: 'A method from ancient Greece, called zodiacal releasing, splits a life into chapters: one row for your path, one for your body and means.',
      path: 'Your path',
      body: 'Your body and means',
      until: (year) => `to ${year}`,
      ruled: (sign, ruler) => `${sign}, ruled by ${ruler}`,
      now: 'You are here',
      noTime:
        'Two more parts need your exact birth time: the chapters of your life by astrology, and seven points in your birth chart. Add the time and they show up here.',
    },
    lots: {
      title: 'Seven points in your birth chart',
      lead: 'Old astrology works out seven points from the sun, the moon and the planets. Each stands for one thing. The house it falls in says where in life you meet it.',
      place: (place, house, area) => `${place}, ${ordinal(house)} house (${lower(area)})`,
      about: {
        Fortune: 'Body, health and what luck brings.',
        Spirit: 'Will, work and what you do on purpose.',
        Eros: 'Desire, and what draws you to people.',
        Necessity: 'Limits, and what you can’t avoid.',
        Courage: 'Boldness, and what you fight for.',
        Victory: 'Trust, help and success.',
        Nemesis: 'Loose ends, and what catches up with you.',
      },
    },
    question: 'Walk me through my life’s larger flow and luck cycles.',
    notFixed:
      'None of this is fixed. Read it like a forecast of the seasons in your life: you still choose the way.',
  },
  ko: {
    start: {
      title: '내 인생을 한 곡선으로',
      subtitle:
        '생년월일로 그리는 인생 흐름이에요. 10년 단위 큰 흐름과 다음 전환점을 사주와 서양 점성술로 보여 드려요. 무료이고 로그인은 필요 없어요.',
      button: '내 인생 곡선 보기',
      points: [
        {
          art: 'waves',
          title: '나의 높고 낮은 때',
          text: '태어나서 90세까지를 한 줄로 그리고, 지금과 다음 높은 때를 표시해 드려요.',
        },
        {
          art: 'wheel',
          title: '10년마다 바뀌는 흐름',
          text: '10년마다 무엇이 중심이 되는지, 어느 때가 나를 밀어 주는지 알려 드려요.',
        },
        {
          art: 'key',
          title: '나의 인생 유형',
          text: '대기만성형, 꾸준상승형, 굴곡형. 내 인생이 어떤 결로 흐르는지 볼 수 있어요.',
        },
      ],
    },
    title: '내 인생을 한 곡선으로',
    lead: '생년월일로 읽은 나의 높은 때와 낮은 때, 그리고 10년마다 바뀌는 흐름이에요. 사주와 서양 점성술을 함께 봤어요.',
    tooMany: {
      title: '잠시만 기다려 주세요',
      text: '방금 같은 인터넷 연결에서 차트 요청이 많이 들어왔어요. 몇 분 뒤에 다시 시도해 주세요.',
      action: '다시 시도하기',
    },
    curve: {
      titles: {
        rising: '지금은 흐름이 차오르는 중이에요',
        falling: '지금은 흐름이 한 박자 가라앉는 구간이에요',
        plateau: '지금은 흐름이 고른 구간이에요',
        none: '내 인생의 곡선',
      },
      alt: (lastAge, now) =>
        `태어나서 ${lastAge}세까지 인생의 높고 낮은 때를 그린 선이에요.${
          now === null ? '' : ` 지금 나이 ${now}세에 표시가 있어요.`
        }`,
      birth: '태어난 때',
      age: (age) => `${age}세`,
      now: '지금',
      you: '지금 나이',
      here: (age, stage) => (stage ? `${age}세, ${stage}` : `${age}세`),
      nextHigh: '다음 높은 때',
      nextLow: '다음 낮은 때',
      around: (at) => `${atKo(at)} 무렵`,
      climbs: '지나면 다시 올라가요.',
      nextTurn: '다음 큰 마디',
      at: atKo,
      all: '높은 때와 낮은 때 모두 보기',
      highs: '높은 때',
      lows: '낮은 때',
      list: (all) => all.map(atKo).join(', '),
      made: '이 선은 무엇으로 그렸나요',
      madeText: [
        '두 가지를 겹쳐 봤어요. 사주의 대운·세운과 충·합, 그리고 목성부터 바깥쪽의 느린 행성들이 내 출생 차트를 지나는 움직임이에요.',
        '높으면 일이 수월하게 풀리는 때, 낮으면 힘이 더 드는 때예요. 내 인생 안에서 때와 때를 견준 것이지, 다른 사람과 견준 게 아니에요.',
      ],
    },
    pattern: {
      title: (name) => `나의 인생 유형: ${name}`,
      // Every name ends in '형', and every tagline describes it: '오르내림이 무기인 굴곡형'.
      tagline: (tagline, name) => `${tagline} ${name}이에요.`,
    },
    share: {
      text: '친구의 인생은 어떻게 흐를까요? 링크를 열면 내 곡선이 보이고(생일은 보이지 않아요), 친구도 자기 곡선을 그려 볼 수 있어요.',
      linkTitle: 'DestinyPal 인생유형',
      linkText: (type) => `나 ‘${type}’이래. 너는 무슨 인생유형이야?`,
      pictureTitle: 'DestinyPal 인생유형',
      label: '사주 × 별자리로 본 나의 인생 유형',
      invite: '너는 무슨 인생유형이야?',
      curve: '한 사람의 높고 낮은 때를 그린 선',
    },
    decades: {
      title: '10년씩 보기',
      lead: '사주에서는 10년마다 중심이 되는 주제가 바뀌어요. 점은 그 10년이 내 곡선에서 얼마나 높은지를 보여 줘요.',
      levels: ['낮음', '조금 낮음', '고름', '조금 높음', '높음'],
      here: '지금 여기',
      ages: '나이',
      years: (from, to, name) => `${from}~${to}년, ${name} 대운`,
      later: '더 먼 10년들',
      behind: '지나온 10년들',
    },
    overlap: {
      title: '이 10년, 둘이 같게 보는 것',
      lead: '사주 대운과 느린 행성이 같은 방향을 가리킬 때만 여기 나와요.',
      good: '밀어 주는 힘',
      hard: '힘이 더 드는 쪽',
    },
    turns: {
      title: '앞으로 올 큰 마디',
      lead: '삶의 한 부분이 닫히고 다음이 열리는 때예요.',
      now: '올해',
      later: '더 먼 마디',
      behind: '지나온 마디',
    },
    year: {
      title: '이 흐름에서, 올해',
      text: (name, area) =>
        `올해는 사주로 ${name}년이에요.${area ? ` 나에게는 ‘${area}’ 쪽으로 기운이 실려요.` : ''}`,
      calendar: '올해를 하루하루 보기',
      next: (year) => `나의 ${year}년은 언제 시작할까요? 무료 미리보기`,
    },
    help: {
      title: '나를 도와주는 것',
      colors: '색',
      direction: '방향',
      numbers: '숫자',
      people: '사람',
      born: (animals) => animals.join(', '),
      peopleNote: '사주에서는 이 띠의 사람이 결정적일 때 힘이 된다고 봐요.',
      money: '재물',
      watch: '천천히 갈 때',
      watchAt: (all) => `${all.map(atKo).join(', ')} 무렵`,
      watchNote: '곡선이 낮아지는 때예요. 큰 결단보다 지키고 다지는 데 좋아요.',
    },
    strengths: {
      title: '타고난 강점',
      strongest: (names) =>
        `가장 두드러진 건 ${names.join(', ')} 쪽이에요. 이 강점을 살리면 일이 수월해요.`,
      count: '점은 내 사주에서 그 힘을 뜻하는 글자가 몇 개인지를 보여 줘요.',
      about: {
        재성: '돈과 결과',
        관성: '일과 자리',
        인성: '배움과 도와주는 사람',
        식상: '재능과 표현',
        비겁: '내 의지와 독립심',
      },
    },
    behind: {
      title: '풀이의 근거',
      lead: '위 내용은 모두 내 출생 차트에서 나왔어요. 궁금한 것만 열어 보세요.',
    },
    day: {
      title: '태어난 날로 본 나',
      strength: '강점',
      weakness: '약점',
      career: '잘 맞는 일',
      love: '사랑',
      young:
        '일과 사랑 이야기는 조금 더 큰 다음에 봐도 돼요. 지금은 이것저것 해 보며 좋아하는 걸 찾는 때예요.',
    },
    structure: {
      title: '전체 사주로 본 나',
      personality: '성격',
      advice: '도움이 되는 것',
      holds: '틀의 상태',
    },
    force: { title: '내 사주에 가장 많은 힘' },
    chart: {
      title: '사주 용어로 본 내 차트',
      lead: '태어난 날의 글자가 바로 나예요. 나머지는 그 글자가 얼마나 버틸 수 있는지, 무엇이 도와주는지를 말해 줘요.',
      you: '일간',
      structure: '격국',
      strength: '강약',
      strengths: { strong: '강(强)', balanced: '중화(中和)', weak: '약(弱)' },
      needs: '용신',
      most: '가장 많은 오행',
    },
    chapters: {
      title: '점성술로 본 인생의 장',
      lead: '고대 그리스에서 온 방법(조디아컬 릴리징)으로 인생을 여러 장으로 나눠 봤어요. 한 줄은 진로와 방향, 한 줄은 몸과 살림이에요.',
      path: '진로와 방향',
      body: '몸과 살림',
      until: (year) => `${year}까지`,
      ruled: (sign, ruler) => `${sign}, ${ruler}`,
      now: '지금 여기',
      noTime:
        '점성술로 본 인생의 장과 출생 차트의 일곱 점은 정확한 태어난 시각이 있어야 볼 수 있어요. 시각을 넣으면 여기에 나와요.',
    },
    lots: {
      title: '출생 차트의 일곱 점',
      lead: '옛 점성술은 해와 달, 행성에서 일곱 점을 계산해요. 점마다 뜻이 하나씩 있고, 어느 하우스에 있느냐가 삶의 어디에서 만나는지를 말해 줘요.',
      place: (place, house, area) => `${place}, ${house}하우스(${area})`,
      about: {
        Fortune: '몸과 건강, 운이 가져다주는 것.',
        Spirit: '의지와 일, 스스로 해내는 것.',
        Eros: '욕망, 사람에게 끌리는 마음.',
        Necessity: '한계, 피할 수 없는 것.',
        Courage: '용기, 싸워서라도 지키는 것.',
        Victory: '믿음과 도움, 성공.',
        Nemesis: '남은 숙제, 언젠가 돌아오는 것.',
      },
    },
    question: '제 인생 큰 흐름(대운)을 더 깊이 짚어주세요.',
    notFixed:
      '정해진 운명이 아니에요. 인생의 계절을 미리 보는 일기예보처럼 읽어 주세요. 길은 내가 골라요.',
  },
}
