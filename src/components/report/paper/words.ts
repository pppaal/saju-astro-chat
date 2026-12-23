import type { SiteLocale } from '@/components/site/links'
import type { Point } from '@/components/site/Points'
import type { AspectGroup } from '@/lib/report/facts/skyFacts'

interface ReportWords {
  /** Before there is a birthday: the button, and what comes out of it. */
  start: { button: string; points: readonly Point[] }
  title: string
  lead: string
  noTime: { title: string; text: string; twoSigns: (planets: readonly string[]) => string }
  type: {
    title: (name: string) => string
    style: string
    first: string
    strong: string
    match: string
    agree: string
    differ: string
  }
  short: {
    title: string
    layers: (outside: string, inside: string) => string
    /** Before the count of things on which the two agree. */
    tally: (all: number) => string
    watch: string
    need: string
    color: string
    direction: string
    activity: string
  }
  themes: {
    title: string
    lead: string
    more: (name: string) => string
    saju: string
    stars: string
  }
  live: {
    title: string
    you: { title: string; text: string }
    balance: { title: string; text: string }
    lifelong: { title: string; text: string }
  }
  /** The first question to the counselor. */
  question: string
  behind: { title: string; lead: string }
  birth: {
    title: string
    date: string
    time: string
    unknown: string
    place: string
    spot: string
    spotNote: string
    zone: string
    houses: string
    chart: string
    byDay: string
    byNight: string
  }
  pillars: {
    title: string
    lead: string
    you: string
    roles: string
    hidden: string
    weights: Record<'main' | 'mid' | 'sub', string>
    stage: string
    noHour: string
    characters: string
    rolesMean: string
    stagesMean: string
  }
  stars: { title: string; lead: string; none: string; ties: string; tiesLead: string }
  elements: {
    title: string
    lead: string
    needed: string
    heavy: string
    missing: string
    strength: string
    strong: string
    balanced: string
    weak: string
    roots: string
    rooted: string
    unrooted: string
    empty: string
    emptyNote: string
    season: string
    seasonNote: (rating: number) => string
    urgent: string
    first: string
    second: string
    avoid: string
  }
  kind: {
    title: string
    careers: string
    strength: string
    weakness: string
    love: string
    personality: string
    advice: string
    tentative: string
    day: string
    chart: string
    close: string
    minor: { connect: { title: string; text: string }; talent: { title: string; text: string } }
  }
  sky: {
    title: string
    lead: string
    wheel: string
    noRising: string
    house: (n: number) => string
    backwards: string
    backwardsNote: string
    others: string
    areas: string
    areasLead: string
    quiet: string
    unknown: string
  }
  aspects: {
    title: string
    lead: string
    groups: Record<AspectGroup, string>
    conditions: string
    tiers: Record<string, string>
    neutral: string
  }
  words: { title: string }
  disclaimer: string
}

const ordinal = (n: number) => {
  const teen = n % 100 >= 11 && n % 100 <= 13
  return `${n}${(!teen && { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10]) || 'th'}`
}

export const REPORT_WORDS: Record<SiteLocale, ReportWords> = {
  en: {
    start: {
      button: 'See my reading',
      points: [
        {
          art: 'key',
          title: 'Who you are, in one line',
          text: 'Your type, your strong points, and what to watch for.',
        },
        {
          art: 'rings',
          title: 'Your life, theme by theme',
          text: 'Love, work, money and growth. You see what saju and the stars each say, and whether they agree.',
        },
        {
          art: 'book',
          title: 'Where it comes from',
          text: 'Your four pillars and your birth chart, explained in plain words.',
        },
      ],
    },
    title: 'Your report',
    lead: 'Your saju and your birth chart, read together on one page.',
    noTime: {
      title: 'We left out what needs your birth time',
      text: 'We don’t know when you were born that day, so we worked with noon. Who you are holds as it stands. Your rising sign, your hour pillar and the 12 areas of life need the exact time.',
      twoSigns: (planets) =>
        `One more thing depends on the hour: your ${new Intl.ListFormat('en').format(planets)} changed sign on the day you were born, so we show both signs instead of picking one.`,
    },
    type: {
      title: (name) => `Your type: ${name}`,
      style: 'Style',
      first: 'First impression',
      strong: 'Strong points',
      match: 'You click with',
      agree: 'Both agree on',
      differ: 'They differ on',
    },
    short: {
      title: 'In short',
      layers: (outside, inside) =>
        `On the outside you come across as “${outside}.” Underneath, you move like “${inside}.” Both are you.`,
      tally: (all) =>
        `Saju and the stars looked at you separately. On ${all} things they compare like this:`,
      watch: 'Watch for',
      need: 'What you need most',
      color: 'Colors',
      direction: 'Direction',
      activity: 'Things to do',
    },
    themes: {
      title: 'Your life, theme by theme',
      lead: 'What the two of them see in each part of your life. Open the themes you’re curious about.',
      more: (name) => `More on ${name.charAt(0).toLowerCase()}${name.slice(1)}`,
      saju: 'Saju says',
      stars: 'The stars say',
    },
    live: {
      title: 'How to live with it',
      you: {
        title: 'The real you',
        text: 'Both ways of reading you say the same here. These are among your steadiest parts, so lean on them in what you do and how you show up.',
      },
      balance: {
        title: 'Balance',
        text: 'Here you pull two ways. Use each side in its turn instead of holding one down.',
      },
      lifelong: {
        title: 'Lifelong work',
        text: 'Nobody is handed this one. You make it by hand, in small, steady steps over the years.',
      },
    },
    question: 'Show me how my report plays out in this season, and what to do first.',
    behind: {
      title: 'Where this comes from',
      lead: 'Everything above is worked out from these facts. Open what you’d like to look into.',
    },
    birth: {
      title: 'Your birth details',
      date: 'Date',
      time: 'Time',
      unknown: 'Not known',
      place: 'Place',
      spot: 'On the map',
      spotNote: 'We turned your birthplace into a point on the map, so that the sky is exact.',
      zone: 'Time zone',
      houses: 'House method',
      chart: 'Day or night',
      byDay: 'Born by day',
      byNight: 'Born by night',
    },
    pillars: {
      title: 'Your four pillars',
      lead: 'Saju writes your birth year, month, day and hour as eight characters, two for each. The top one of the day is you.',
      you: 'You',
      roles: 'Roles',
      hidden: 'Hidden inside',
      weights: { main: 'main', mid: 'mid', sub: 'sub' },
      stage: 'Life stage',
      noHour: 'The hour pillar needs your birth time.',
      characters: 'What the characters mean',
      rolesMean: 'What the roles mean',
      stagesMean: 'What the life stages mean',
    },
    stars: {
      title: 'Your stars and ties',
      lead: 'Old names for patterns between the characters. They add color. None of them decides anything by itself.',
      none: 'There are none in your chart.',
      ties: 'How the characters get along',
      tiesLead: 'Some join hands, some bump into each other.',
    },
    elements: {
      title: 'Your five elements',
      lead: 'Each of the eight characters belongs to one of five elements. This is how many of each you have.',
      needed: 'You need this most',
      heavy: 'Weighs on you',
      missing: 'You have none, so you build it yourself over the years. Signs to watch',
      strength: 'Your strength',
      strong: 'Strong',
      balanced: 'Balanced',
      weak: 'Gentle',
      roots: 'Roots',
      rooted: 'Rooted. Your day character finds its own element below, and that holds it up.',
      unrooted:
        'Not rooted. Your day character finds none of its own element below, so it tires sooner.',
      empty: 'Empty places',
      emptyNote: 'These two characters carry little weight in your chart.',
      season: 'Season',
      seasonNote: (rating) =>
        `evens out the season you were born in. How much it matters: ${rating} of 5.`,
      urgent: 'It matters a lot.',
      first: 'Add this',
      second: 'This helps',
      avoid: 'This weighs on you',
    },
    kind: {
      title: 'Your chart type',
      careers: 'Work that suits you',
      strength: 'Strong side',
      weakness: 'Weak side',
      love: 'In love',
      personality: 'What you’re like',
      advice: 'What helps',
      tentative:
        'This one is an estimate from your birth month. Read it as a direction, not as settled.',
      day: 'By the day you were born',
      chart: 'By your whole chart',
      close: 'Up close, in your relationships',
      minor: {
        connect: {
          title: 'How you connect',
          text: 'Right now is a time for making friends and learning to express your feelings. Topics like romance and marriage are best explored when you are older.',
        },
        talent: {
          title: 'Natural talents',
          text: 'Right now is a time to try many things and discover what you love and do well. Grow your natural strengths through play. Specific careers can wait until you are older.',
        },
      },
    },
    sky: {
      title: 'Your birth sky',
      lead: 'A round map of the sky when you were born. The outer ring holds the 12 signs, the dots are the planets, and the lines join planets that affect each other.',
      wheel: 'Your birth chart as a wheel',
      noRising: 'This sign needs your birth time. Add the exact time and it will show up here.',
      house: (n) => `${ordinal(n)} house`,
      backwards: 'moving backward',
      backwardsNote:
        'A planet that seems to move backward works more inward, going over things again, than outward.',
      others: 'The slower planets',
      areas: 'The 12 areas of life',
      areasLead:
        'Astrology sorts life into 12 houses. An area without a planet is quiet, not unimportant.',
      quiet: 'quiet',
      unknown: 'Which planet stands in which area needs your birth time and place.',
    },
    aspects: {
      title: 'How your planets get along',
      lead: 'Planets at certain angles affect each other. The closer the number is to 0°, the stronger it works.',
      groups: {
        together: 'Work as one',
        flows: 'Flow easily',
        helps: 'Lend a hand',
        clashes: 'Clash',
        faces: 'Face off',
      },
      conditions: 'How comfortable each planet is',
      tiers: {
        domicile: 'At home',
        exaltation: 'An honored guest',
        triplicity: 'On friendly ground',
        term: 'In a corner it knows',
        face: 'With a faint footing',
        detriment: 'On foreign ground',
        fall: 'On low ground',
        peregrine: 'Neutral',
      },
      neutral: 'None stands out. Every planet is in a neutral place.',
    },
    words: { title: 'The words, explained' },
    disclaimer:
      'This report is for self-reflection only and is not a substitute for professional medical, legal, or financial advice.',
  },
  ko: {
    start: {
      button: '내 풀이 보기',
      points: [
        {
          art: 'key',
          title: '한 줄로 보는 나',
          text: '나의 유형과 강점, 그리고 조심할 점을 알려 드려요.',
        },
        {
          art: 'rings',
          title: '테마별 풀이',
          text: '사랑, 일, 돈, 성장. 사주와 별자리가 각각 뭐라고 하는지, 서로 같은 말을 하는지 볼 수 있어요.',
        },
        {
          art: 'book',
          title: '풀이의 근거',
          text: '나의 네 기둥과 출생 차트를 쉬운 말로 풀어 드려요.',
        },
      ],
    },
    title: '나의 리포트',
    lead: '사주와 별자리를 한 화면에서 함께 봐요.',
    noTime: {
      title: '태어난 시각이 필요한 부분은 뺐어요',
      text: '태어난 시각을 몰라서 낮 12시를 기준으로 계산했어요. 내가 어떤 사람인지는 그대로 맞아요. 첫인상 별자리와 시(時) 기둥, 삶의 12가지 영역은 정확한 시각이 있어야 볼 수 있어요.',
      twoSigns: (planets) =>
        `시각에 따라 달라지는 것이 하나 더 있어요. 그날 별자리를 옮겨 간 별이 있어서(${planets.join(', ')}), 하나로 정하지 않고 두 별자리를 함께 보여 드려요.`,
    },
    type: {
      title: (name) => `나의 유형: ${name}`,
      style: '결',
      first: '첫인상',
      strong: '강점',
      match: '잘 맞는 사람',
      agree: '둘 다 같게 보는 것',
      differ: '다르게 보는 것',
    },
    short: {
      title: '한눈에 보기',
      layers: (outside, inside) =>
        `겉으론 ‘${outside}’처럼 보이고, 속은 ‘${inside}’ 쪽이에요. 둘 다 나예요.`,
      tally: (all) => `사주와 별자리가 따로따로 본 ${all}가지를 맞대 보면 이래요.`,
      watch: '조심할 점',
      need: '가장 필요한 기운',
      color: '색',
      direction: '방향',
      activity: '하면 좋은 것',
    },
    themes: {
      title: '테마별 풀이',
      lead: '삶의 각 부분을 사주와 별자리가 어떻게 보는지 모았어요. 궁금한 테마를 펼쳐 보세요.',
      more: (name) => `${name} 더 보기`,
      saju: '사주가 보는 나',
      stars: '별자리가 보는 나',
    },
    live: {
      title: '이렇게 살면 좋아요',
      you: {
        title: '진짜 나다운 점',
        text: '따로따로 봤는데 똑같이 나온 부분이에요. 좀처럼 흔들리지 않는 가장 나다운 점이니, 무언가 할 때나 나를 드러낼 때 믿고 살려 보세요.',
      },
      balance: {
        title: '다루는 법',
        text: '두 결이 서로 다르게 당겨요. 한쪽을 누르기보다 상황에 따라 번갈아 쓰면 오히려 강점이 돼요.',
      },
      lifelong: {
        title: '평생 숙제',
        text: '타고나는 게 아니라 직접 만들어 가는 자리예요. 조급해 말고 해마다 조금씩 채워 보세요.',
      },
    },
    question: '지금 시기에 제 리포트가 어떻게 작동하는지, 무엇부터 하면 좋을지 짚어주세요.',
    behind: {
      title: '이 풀이의 근거',
      lead: '위의 풀이는 모두 아래 내용에서 나왔어요. 궁금한 것만 펼쳐 보세요.',
    },
    birth: {
      title: '출생 정보',
      date: '날짜',
      time: '시각',
      unknown: '모름',
      place: '장소',
      spot: '지도 위치',
      spotNote: '하늘을 정확히 계산하려고 출생지를 지도 위의 점으로 바꿨어요.',
      zone: '시간대',
      houses: '하우스 계산법',
      chart: '낮과 밤',
      byDay: '낮에 태어남',
      byNight: '밤에 태어남',
    },
    pillars: {
      title: '나의 네 기둥',
      lead: '사주는 태어난 연·월·일·시를 두 글자씩, 여덟 글자로 적어요. 태어난 날의 위 글자가 바로 나예요.',
      you: '나',
      roles: '역할',
      hidden: '속에 숨은 기운',
      weights: { main: '본', mid: '중', sub: '여' },
      stage: '생애 단계',
      noHour: '시 기둥은 태어난 시각이 있어야 볼 수 있어요.',
      characters: '글자의 뜻',
      rolesMean: '역할의 뜻',
      stagesMean: '생애 단계의 뜻',
    },
    stars: {
      title: '나의 별과 글자 사이',
      lead: '글자의 조합에 붙은 옛 이름이에요. 색을 더해 줄 뿐, 이것만으로 정해지는 건 없어요.',
      none: '내 사주에는 없어요.',
      ties: '글자끼리 지내는 모습',
      tiesLead: '손을 잡기도 하고 부딪히기도 해요.',
    },
    elements: {
      title: '나의 다섯 기운',
      lead: '여덟 글자는 저마다 다섯 기운 중 하나에 속해요. 각각 몇 개인지 보여 드려요.',
      needed: '가장 필요해요',
      heavy: '부담돼요',
      missing: '하나도 없어서 살면서 스스로 채워 가요. 살펴볼 신호',
      strength: '내 힘의 세기',
      strong: '힘이 센 편',
      balanced: '균형',
      weak: '힘이 여린 편',
      roots: '뿌리',
      rooted: '있어요. 나를 뜻하는 글자가 아래 글자에서 같은 기운을 만나 든든해요.',
      unrooted: '없어요. 나를 뜻하는 글자가 아래 글자에서 같은 기운을 만나지 못해 쉽게 지쳐요.',
      empty: '빈 자리',
      emptyNote: '이 두 글자는 내 사주에서 힘이 잘 안 실려요.',
      season: '계절 온도',
      seasonNote: (rating) =>
        `기운이 태어난 계절의 균형을 맞춰 줘요. 중요한 정도는 5점 중 ${rating}점.`,
      urgent: '꽤 급해요.',
      first: '채우면 좋아요',
      second: '도와줘요',
      avoid: '부담돼요',
    },
    kind: {
      title: '내 사주의 큰 틀',
      careers: '어울리는 일',
      strength: '강한 면',
      weakness: '약한 면',
      love: '연애',
      personality: '성향',
      advice: '도움이 되는 것',
      tentative: '태어난 달로 추정한 틀이에요. 확정이라기보다 대략의 방향으로 봐 주세요.',
      day: '태어난 날로 본 나',
      chart: '사주 전체로 본 나',
      close: '가까운 관계에서의 나',
      minor: {
        connect: {
          title: '관계 성향',
          text: '지금은 친구·가족과 어울리며 마음을 표현하는 법을 배우는 시기예요. 연애나 결혼 같은 주제는 더 자란 뒤에 살펴보는 게 좋아요.',
        },
        talent: {
          title: '타고난 재능',
          text: '지금은 여러 가지를 해보며 좋아하고 잘하는 걸 찾아가는 시기예요. 타고난 강점을 놀이처럼 즐겁게 키워가면 돼요. 구체적인 직업은 더 자란 뒤에 천천히 골라도 늦지 않아요.',
        },
      },
    },
    sky: {
      title: '태어난 순간의 하늘',
      lead: '태어난 순간의 하늘을 둥글게 그린 지도예요. 바깥 고리는 12별자리, 점은 행성, 선은 서로 영향을 주는 행성을 이은 거예요.',
      wheel: '둥근 하늘 지도',
      noRising: '태어난 시각이 있어야 볼 수 있는 별자리예요. 정확한 시각을 넣으면 나타나요.',
      house: (n) => `${n}번째 영역`,
      backwards: '역행',
      backwardsNote:
        '뒤로 가는 것처럼 보이는 행성은 밖으로 뻗기보다 안으로, 되짚는 쪽으로 작동해요.',
      others: '느리게 도는 행성들',
      areas: '삶의 12가지 영역',
      areasLead:
        '점성술은 삶을 12개의 하우스로 나눠요. 행성이 없는 영역은 조용할 뿐, 중요하지 않은 게 아니에요.',
      quiet: '조용함',
      unknown: '어느 행성이 어느 영역에 있는지는 태어난 시각과 장소가 있어야 알 수 있어요.',
    },
    aspects: {
      title: '행성끼리 지내는 모습',
      lead: '행성들은 특정한 각도에서 서로 영향을 줘요. 숫자가 0°에 가까울수록 더 강해요.',
      groups: {
        together: '함께 움직여요',
        flows: '잘 흘러요',
        helps: '서로 도와요',
        clashes: '부딪혀요',
        faces: '맞서요',
      },
      conditions: '행성마다 자리가 편한 정도',
      tiers: {
        domicile: '고향 같은 자리',
        exaltation: '환영받는 자리',
        triplicity: '기질이 맞는 자리',
        term: '실력 발휘 자리',
        face: '겨우 발 붙인 자리',
        detriment: '낯선 자리',
        fall: '기죽는 자리',
        peregrine: '중립',
      },
      neutral: '눈에 띄는 차이가 없어요. 모든 행성이 중립 자리예요.',
    },
    words: { title: '낱말 풀이' },
    disclaimer:
      '이 리포트는 자기 이해를 돕는 참고용이에요. 의료·법률·재무 같은 전문적인 판단을 대신하지 않으니 참고로만 봐 주세요.',
  },
}
