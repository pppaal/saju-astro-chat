/**
 * The person to meet. The face comes from the sign opposite the rising sign, the build and the manner
 * from the animal of the birth day, the work from a planet. Those three are old rules. The questions
 * to ask, the first minutes and the single job are our own examples.
 *
 * Never here: the person's sex, skin, race, weight, exact age or height.
 */
import type { Bi, SignId } from '../types'
import type { ClassicPlanet, Introducer, PillarId } from '../facts/partner'
import { b } from '../words'

export interface FaceWords {
  /** Follows the manner: "Quiet, with a strong brow and chin." */
  short: Bi
  full: Bi
}

export const FACES: Readonly<Record<SignId, FaceWords>> = {
  aries: {
    short: b('with a strong brow and chin', '눈썹뼈와 턱이 또렷해요'),
    full: b('A strong brow and a strong chin.', '눈썹뼈와 턱이 또렷한 얼굴.'),
  },
  taurus: {
    short: b('with a broad forehead and large, calm eyes', '이마가 넓고 눈이 크고 차분해요'),
    full: b(
      'Square or oval, with a broad forehead and large, calm eyes.',
      '네모지거나 계란형, 넓은 이마, 크고 차분한 눈.'
    ),
  },
  gemini: {
    short: b('with a lively, alert face', '표정이 생기 있고 반응이 빨라요'),
    full: b(
      'Lively and alert. You see the answer before you hear it.',
      '생기 있고 반응이 빠른 얼굴. 대답이 표정에 먼저 보여요.'
    ),
  },
  cancer: {
    short: b('with a round, soft face', '얼굴이 둥글고 부드러워요'),
    full: b('Round and soft, with a round chin.', '둥글고 부드러운 얼굴, 둥근 턱.'),
  },
  leo: {
    short: b('with a wide forehead and a big smile', '이마가 넓고 크게 웃어요'),
    full: b(
      'A wide forehead, strong features, a big smile, full hair.',
      '넓은 이마, 시원한 이목구비, 큰 웃음, 숱 많은 머리.'
    ),
  },
  virgo: {
    short: b('with a neat face and clear, bright eyes', '얼굴이 단정하고 눈이 맑아요'),
    full: b('Neat and quiet, with clear, bright eyes.', '단정하고 수수한 얼굴, 맑고 밝은 눈.'),
  },
  libra: {
    short: b('with an oval face and even features', '계란형 얼굴에 이목구비가 고르게 생겼어요'),
    full: b('Oval, with fine, even features.', '계란형 얼굴, 곱고 고른 이목구비.'),
  },
  scorpio: {
    short: b('with a square face and intense eyes', '얼굴선이 네모지고 눈빛이 강해요'),
    full: b(
      'Square and clear-cut, with intense eyes and defined lips.',
      '네모지고 선이 또렷한 얼굴, 강한 눈빛, 뚜렷한 입술.'
    ),
  },
  sagittarius: {
    short: b('with an open smile and full hair', '시원하게 웃고 머리숱이 많아요'),
    full: b(
      'Oval and open, quick to smile, with full hair.',
      '시원하게 웃는 계란형 얼굴, 숱 많은 머리.'
    ),
  },
  capricorn: {
    short: b('with fine features and deep-set eyes', '이목구비가 섬세하고 눈이 깊어요'),
    full: b(
      'Fine, clear-cut features and deep-set, serious eyes.',
      '깎은 듯 섬세한 이목구비, 깊고 진지한 눈.'
    ),
  },
  aquarius: {
    short: b('with bright, alert eyes and full hair', '눈이 반짝이고 머리숱이 많아요'),
    full: b('Bright, alert eyes and full hair.', '반짝이고 깨어 있는 눈, 숱 많은 머리.'),
  },
  pisces: {
    short: b('with large, dreamy eyes and soft features', '눈이 크고 이목구비가 부드러워요'),
    full: b('Large, dreamy eyes and soft features.', '크고 꿈꾸는 듯한 눈, 부드러운 이목구비.'),
  },
}

export interface SeatWords {
  /** One or two words for screen 1. The Korean form leads into the next clause. */
  manner: Bi
  /** "that is a quiet partner" */
  partner: Bi
  /** Null where the old books say nothing. */
  build: Bi | null
  /** Second half of the scene: what they do when you meet. */
  enter: Bi
  /** Leads to the question. */
  cue: Bi
  say: Bi
  sign: { lead: Bi; rest: Bi }
  /** Headline of the part about the person. */
  headline: Bi
  trips: Bi
  works: Bi
}

export const SEATS: Readonly<Record<string, SeatWords>> = {
  子: {
    manner: b('Quick and funny', '재치 있고 말이 빠르고'),
    partner: b('a quick, funny partner', '재치 있고 말이 빠른 짝'),
    build: b(
      'Light on their feet, not especially tall.',
      '몸놀림이 가볍고, 키가 아주 크지는 않아요.'
    ),
    enter: b('They make you laugh inside the first minute.', '1분 안에 한 번은 웃게 돼요.'),
    cue: b('Then ask this:', '그다음엔 이렇게 물어보세요.'),
    say: b('"What would you do with a whole week off?"', '"일주일을 통째로 쉬면 뭐 하고 싶어요?"'),
    sign: {
      lead: b('Listen for the second answer.', '두 번째 대답을 들어 보세요.'),
      rest: b(
        'The first one is a joke. If a serious one follows, ask one more thing.',
        '첫 대답은 농담이에요. 진지한 대답이 따라오면 하나만 더 물어보세요.'
      ),
    },
    headline: b('Jokes first, the real answer second.', '농담이 먼저, 진짜 대답은 그다음이에요.'),
    trips: b(
      'You take the jokes as proof they are not serious, so the real question never gets asked.',
      '농담이 많아서 진심이 아니라고 넘겨짚고, 정작 궁금한 건 못 물어봐요.'
    ),
    works: b(
      'Joke back once, then ask one straight question.',
      '한 번 받아치고, 솔직한 질문을 하나만 하세요.'
    ),
  },
  丑: {
    manner: b('Quiet', '조용하고'),
    partner: b('a quiet partner', '조용한 짝'),
    build: b('Solid and fit, not especially tall.', '단단하고 탄탄해요. 키가 아주 크지는 않아요.'),
    enter: b('They say hello, and not much else.', '인사만 하고 말이 적어요.'),
    cue: b('Ask them this:', '이렇게 물어보세요.'),
    say: b('"What\'s the hardest part of your job?"', '"하시는 일에서 뭐가 제일 어려워요?"'),
    sign: {
      lead: b(
        'Look for a pause, then a real answer.',
        '잠깐 멈췄다가 진짜 대답이 나오는지 보세요.'
      ),
      rest: b(
        "That pause is your sign to stay for one more question. Don't fill it for them.",
        '그러면 하나만 더 물어보세요. 침묵을 대신 채우지 마세요.'
      ),
    },
    headline: b(
      'Slow to answer, because they are thinking.',
      '대답이 늦는 건 생각하고 있어서예요.'
    ),
    trips: b('You read a slow reply as no interest.', '늦은 답장을 관심이 없다는 뜻으로 읽어요.'),
    works: b(
      'Offer a day and a place, then give them a day to answer.',
      '날짜와 장소를 정해서 말하고, 답은 하루 기다려 주세요.'
    ),
  },
  寅: {
    manner: b('Responsible', '책임감이 강하고'),
    partner: b('a partner who takes charge', '먼저 나서는 짝'),
    build: b('Tall and straight.', '키가 크고 자세가 곧아요.'),
    enter: b(
      'Somebody needs a hand, and they are there before you have thought about it.',
      '누가 곤란해하는데, 내가 생각하는 사이에 벌써 돕고 있어요.'
    ),
    cue: b('Give them a hand and ask:', '같이 거들면서 물어보세요.'),
    say: b(
      '"Do you always end up being the one who does it?"',
      '"늘 이렇게 먼저 나서는 편이에요?"'
    ),
    sign: {
      lead: b('See if they let you help.', '내 도움을 받는지 보세요.'),
      rest: b(
        'Someone like this rarely hands over a job. If they hand you half, that means something.',
        '이런 사람은 일을 잘 안 넘겨요. 절반을 맡기면 그건 신호예요.'
      ),
    },
    headline: b(
      'The one who gets up when nobody else does.',
      '아무도 안 나설 때 일어나는 사람이에요.'
    ),
    trips: b(
      'You let them plan everything, and a month later you mind it.',
      '다 맡겨 두다가 한 달쯤 지나면 그게 불편해져요.'
    ),
    works: b(
      'Plan the second meeting yourself, down to the time and the place.',
      '두 번째 만남은 시간과 장소까지 내가 정하세요.'
    ),
  },
  卯: {
    manner: b('Kind', '다정하고'),
    partner: b('a kind, sincere partner', '다정하고 진심인 짝'),
    build: b('Tall, with a straight back.', '키가 크고 등이 곧아요.'),
    enter: b(
      'They are nice to everybody, so you nearly miss it.',
      '모두에게 친절해서 하마터면 못 알아챌 뻔해요.'
    ),
    cue: b('Ask for something small:', '작은 부탁을 하나 해 보세요.'),
    say: b(
      '"You mentioned a good place to eat. Could you send me the name?"',
      '"아까 맛있다고 한 집, 이름 좀 보내 줄래요?"'
    ),
    sign: {
      lead: b('Check your phone that evening.', '그날 저녁 휴대폰을 보세요.'),
      rest: b(
        'If the name is there without a reminder, answer it with a day.',
        '다시 말 안 했는데 와 있으면, 날짜를 하나 답으로 보내세요.'
      ),
    },
    headline: b(
      'Nice to everyone, and a bit nicer to you.',
      '모두에게 친절하고, 나한테는 조금 더 친절해요.'
    ),
    trips: b(
      'You wait for a clearer sign. So do they.',
      '나는 더 확실한 신호를 기다리고, 그 사람도 똑같이 기다려요.'
    ),
    works: b(
      'Say it first and plainly: you would like to see them again.',
      '또 보고 싶다고, 내가 먼저 담백하게 말하세요.'
    ),
  },
  辰: {
    manner: b('Strong-minded', '주관이 뚜렷하고'),
    partner: b('a strong-minded partner', '주관이 뚜렷한 짝'),
    build: b('Medium to sturdy.', '보통이거나 듬직한 체격이에요.'),
    enter: b(
      'You say something that everyone agrees with, and they say no, in a friendly way.',
      '내가 뻔한 얘기를 했는데, 웃으면서 아니라고 해요.'
    ),
    cue: b("Don't argue. Ask:", '맞서지 말고 물어보세요.'),
    say: b('"Okay, how would you do it?"', '"그럼 어떻게 하면 좋겠어요?"'),
    sign: {
      lead: b('Look for the long answer.', '대답이 길어지는지 보세요.'),
      rest: b(
        'They have thought about it for years. If they ask what you think, sit down.',
        '오래 생각해 온 사람이에요. 내 생각도 물어보면 자리에 앉으세요.'
      ),
    },
    headline: b(
      'Says no to the whole table, and stays friendly.',
      '모두에게 아니라고 해도 표정은 부드러워요.'
    ),
    trips: b(
      'You push for a fixed plan, and they step back.',
      '계획을 못 박으려 하면 한 걸음 물러나요.'
    ),
    works: b('Give two options and let them pick one.', '두 가지를 내밀고 고르게 하세요.'),
  },
  巳: {
    manner: b('Guarded at first', '처음엔 조심스럽고'),
    partner: b('a partner who watches first', '먼저 지켜보는 짝'),
    build: b('Tall and strong.', '키가 크고 힘 있어 보여요.'),
    enter: b(
      'You get three short answers and one long look.',
      '짧은 대답 세 번, 그리고 한참 보는 눈이 있어요.'
    ),
    cue: b('Ask about one thing they like:', '좋아하는 걸 하나 물어보세요.'),
    say: b('"What are you really into at the moment?"', '"요즘 제일 빠져 있는 게 뭐예요?"'),
    sign: {
      lead: b('Wait for the fourth answer.', '네 번째 대답을 기다리세요.'),
      rest: b(
        'If it is longer than the first three together, ask when you can hear the rest.',
        '앞의 셋을 합친 것보다 길면, 나머지는 언제 들을 수 있는지 물어보세요.'
      ),
    },
    headline: b('Three short answers, then a real one.', '짧은 대답 세 번, 그다음이 진짜예요.'),
    trips: b(
      'You decide after one meeting that they are not interested.',
      '한 번 만나고 관심 없는 사람이라고 결론 내려요.'
    ),
    works: b('Give it three meetings before you decide.', '세 번은 만나 보고 정하세요.'),
  },
  午: {
    manner: b('Cheerful', '밝고 쾌활하고'),
    partner: b('a cheerful, well-liked partner', '밝고 인기 있는 짝'),
    build: b('Tall and athletic.', '키가 크고 운동한 듯한 체격이에요.'),
    enter: b(
      'They talk to you as if you had known each other for years.',
      '몇 년 알던 사이처럼 말을 걸어와요.'
    ),
    cue: b('Enjoy it, then ask:', '즐기다가 이렇게 물어보세요.'),
    say: b('"What do you do when nobody else is around?"', '"혼자 있을 땐 뭐 하세요?"'),
    sign: {
      lead: b('See if the jokes stop for a moment.', '농담이 잠깐 멈추는지 보세요.'),
      rest: b(
        'Only their friends know that side. Stay for it.',
        '친한 사람만 아는 모습이에요. 그때 조금 더 있으세요.'
      ),
    },
    headline: b(
      'Always in a group, so ask for one hour alone.',
      '늘 여럿 속에 있으니, 둘이서 볼 시간을 청하세요.'
    ),
    trips: b('You only ever see them with ten other people.', '늘 여럿이서만 보게 돼요.'),
    works: b(
      'Within a week, suggest something for just the two of you.',
      '일주일 안에 둘이서 할 걸 하나 제안하세요.'
    ),
  },
  未: {
    manner: b('Considerate', '배려가 깊고'),
    partner: b('a considerate partner', '배려 깊은 짝'),
    build: b('Fit and compact, not especially tall.', '탄탄하고 아담한 편이에요.'),
    enter: b(
      'The first thing they ask is whether you need anything.',
      '제일 먼저 묻는 말이, 뭐 필요한 거 없냐는 거예요.'
    ),
    cue: b('Say thanks and turn it around:', '고맙다고 하고 되물어 보세요.'),
    say: b('"I\'m fine. What about you?"', '"전 괜찮아요. 그쪽은요?"'),
    sign: {
      lead: b('Watch for a small surprise.', '조금 놀라는지 보세요.'),
      rest: b(
        'Few people ask them that. If they say it really is fine, ask a second time.',
        '그렇게 물어보는 사람이 드물어요. 괜찮다고 하면 한 번 더 물어보세요.'
      ),
    },
    headline: b('Sees what you need before you say it.', '말하기 전에 필요한 걸 먼저 알아채요.'),
    trips: b(
      'They do not tell you when something bothers them, so you find out late.',
      '불편한 게 있어도 말을 안 해서 늦게 알게 돼요.'
    ),
    works: b(
      'Ask twice whether a plan is really good for them.',
      '약속이 정말 괜찮은지 두 번 물어보세요.'
    ),
  },
  申: {
    manner: b('Clever', '영리하고'),
    partner: b('a clever partner', '영리한 짝'),
    build: b('Light build, strong bones.', '몸이 가볍고 뼈대가 좋아요.'),
    enter: b(
      'Something is stuck or broken, and they fix it in front of you, enjoying it.',
      '뭔가 고장 났는데, 눈앞에서 신나게 고쳐요.'
    ),
    cue: b('Ask for a lesson:', '하나만 배워 보세요.'),
    say: b('"Can you show me how you did that?"', '"방금 어떻게 한 거예요? 저도 알려 주세요."'),
    sign: {
      lead: b('Look for patience.', '차근차근 알려 주는지 보세요.'),
      rest: b(
        'If they show you twice without a joke about it, say you owe them a coffee.',
        '농담 없이 두 번 보여 주면, 커피 한 잔 사겠다고 하세요.'
      ),
    },
    headline: b('Fixes it first, explains it second.', '먼저 고치고, 설명은 나중에 해요.'),
    trips: b(
      'It turns into a contest over who is quicker.',
      '누가 더 똑똑한지 겨루는 분위기가 돼요.'
    ),
    works: b(
      'Let them win one round, and ask what they are bad at.',
      '한 번은 져 주고, 잘 못하는 게 뭔지 물어보세요.'
    ),
  },
  酉: {
    manner: b('Warm but impatient', '따뜻한데 성격이 급하고'),
    partner: b('a neat, proud partner', '단정하고 자부심 있는 짝'),
    build: b('A light, neat build.', '가볍고 깔끔한 체격이에요.'),
    enter: b(
      "They straighten something small while they talk, and don't notice it.",
      '말하면서 무심코 작은 걸 가지런히 맞춰 놓아요.'
    ),
    cue: b('Say something true about it:', '본 대로 말해 보세요.'),
    say: b('"You like it done properly, don\'t you?"', '"뭐든 제대로 하는 걸 좋아하시죠?"'),
    sign: {
      lead: b('See if they laugh at themselves.', '스스로 웃는지 보세요.'),
      rest: b(
        'If they do, ask about the last thing they made properly.',
        '웃으면, 요즘 제대로 해낸 게 뭔지 물어보세요.'
      ),
    },
    headline: b('Notices the crooked picture, and you.', '삐뚤어진 액자도, 나도 알아봐요.'),
    trips: b(
      'A small correction sounds like criticism, and you go quiet.',
      '사소한 지적이 비난처럼 들려서 내가 입을 닫아요.'
    ),
    works: b(
      'Be on time twice, and ask how they would do it.',
      '두 번은 시간을 꼭 지키고, 어떻게 하면 좋을지 물어보세요.'
    ),
  },
  戌: {
    manner: b('Gentle and loyal', '순하고 의리 있고'),
    partner: b('a gentle, loyal partner', '순하고 의리 있는 짝'),
    build: b('Medium height, sturdy.', '보통 키에 듬직해요.'),
    enter: b(
      'There is no show. What they say is what they think.',
      '꾸미는 게 없어요. 하는 말이 곧 생각이에요.'
    ),
    cue: b('Keep it just as simple:', '나도 간단하게 물어보세요.'),
    say: b('"Do you have time for a coffee this week?"', '"이번 주에 커피 한잔할 시간 있어요?"'),
    sign: {
      lead: b('Listen for a plan with a day in it.', '날짜가 들어간 대답인지 들어 보세요.'),
      rest: b(
        '"Sure, sometime" is politeness. "Thursday works" is a yes.',
        '"언제 한번요"는 예의예요. "목요일 돼요"는 좋다는 뜻이에요.'
      ),
    },
    headline: b(
      'So quiet about it that you could miss it.',
      '티를 안 내서 모르고 지나치기 쉬워요.'
    ),
    trips: b(
      'It moves so calmly that you file it under friendship.',
      '너무 잔잔해서 그냥 친구로 넣어 두게 돼요.'
    ),
    works: b(
      'Join their routine, then add one thing of your own.',
      '그 사람 루틴에 끼었다가, 내 것을 하나 더하세요.'
    ),
  },
  亥: {
    manner: b('Gentle, a homebody', '온순하고 집을 좋아하고'),
    partner: b('a gentle partner who likes home', '온순하고 집을 좋아하는 짝'),
    build: null,
    enter: b(
      'They would rather talk to one person than to ten.',
      '열 명보다 한 사람과 얘기하는 게 편한 사람이에요.'
    ),
    cue: b('Be that one person and ask:', '그 한 사람이 돼서 물어보세요.'),
    say: b('"What do you do on a really good Sunday?"', '"일요일을 제일 좋게 보내면 뭘 해요?"'),
    sign: {
      lead: b(
        'Listen for the kitchen, the couch or the garden.',
        '부엌, 소파, 마당 얘기가 나오는지 들어 보세요.'
      ),
      rest: b(
        'If you would like that Sunday too, say so.',
        '나도 그런 일요일이 좋으면 그렇다고 말하세요.'
      ),
    },
    headline: b('Happiest at home, so keep it small.', '집에서 제일 편한 사람이니 작게 만나세요.'),
    trips: b(
      'You wait for them to plan a night out, and it does not come.',
      '나가자고 하길 기다리는데 그 말이 안 나와요.'
    ),
    works: b(
      'Suggest something small and calm, a walk or an early dinner.',
      '산책이나 이른 저녁처럼 작고 조용한 걸 제안하세요.'
    ),
  },
}

export interface WorkWords {
  /** What the planet stands for in the old lists of trades. */
  list: Bi
  /** One of them as a person: our example. Picked by the animal of the birth day. */
  who: readonly [Bi, Bi, Bi, Bi]
}
export const WORK_OF_PLANET: Readonly<Record<ClassicPlanet, WorkWords>> = {
  Sun: {
    list: b('leading, managing, public office', '이끌고 관리하는 일, 공직'),
    who: [
      b('a store manager', '매장 매니저'),
      b('a project manager', '프로젝트 매니저'),
      b('someone from city hall', '시청 직원'),
      b('a team leader', '팀장'),
    ],
  },
  Moon: {
    list: b('hotels, travel, nursing, drinks', '접객, 여행, 간호, 음료'),
    who: [
      b('a nurse', '간호사'),
      b('a hotel manager', '호텔 매니저'),
      b('a travel planner', '여행 기획자'),
      b('a barista', '바리스타'),
    ],
  },
  Mercury: {
    list: b('writing, sales, accounts, teaching', '글, 영업, 회계, 교육'),
    who: [
      b('an editor', '편집자'),
      b('an accountant', '회계사'),
      b('a copywriter', '카피라이터'),
      b('a sales rep', '영업 담당자'),
    ],
  },
  Venus: {
    list: b('music, art, fashion, beauty', '음악, 미술, 패션, 뷰티'),
    who: [
      b('a musician', '연주자'),
      b('a designer', '디자이너'),
      b('a hairstylist', '헤어 디자이너'),
      b('a jewelry maker', '주얼리 작가'),
    ],
  },
  Mars: {
    list: b('kitchens, metal, tools, uniforms', '주방, 금속, 공구, 제복을 입는 일'),
    who: [
      b('a chef', '요리사'),
      b('a baker', '제빵사'),
      b('a firefighter', '소방관'),
      b('a mechanic', '정비사'),
    ],
  },
  Jupiter: {
    list: b('law, teaching, advising, public service', '법, 교육, 자문, 공공 일'),
    who: [
      b('a teacher', '교사'),
      b('a lawyer', '변호사'),
      b('a consultant', '컨설턴트'),
      b('a social worker', '사회복지사'),
    ],
  },
  Saturn: {
    list: b('building, farming, pottery, old trades', '건축, 농사, 도예, 오래된 업종'),
    who: [
      b('a carpenter', '목수'),
      b('an architect', '건축가'),
      b('a gardener', '정원사'),
      b('a potter', '도예가'),
    ],
  },
}
export const NO_WORK_KNOWN = b('someone new', '처음 보는 사람')

/** Who makes the introduction, for the list of facts. */
export const INTRODUCER: Readonly<Record<Introducer, Bi>> = {
  older: b('A relative, an older friend or an old boss.', '친척이나 나이 많은 친구, 예전 상사.'),
  friend: b('A close friend, a brother or a sister.', '친한 친구나 형제자매.'),
  self: b('Nobody. You speak first.', '아무도 아니에요. 말은 내가 먼저 꺼내요.'),
  newer: b('A newer co-worker or a younger cousin.', '새로 온 동료나 사촌 동생.'),
  nobody: b(
    'No one stands out, so tell two friends you are looking.',
    '눈에 띄는 사람이 없어요. 친구 둘에게 말해 두세요.'
  ),
}

export const DISTANCE: Readonly<Record<PillarId, Bi>> = {
  year: b(
    'Not from your daily life: another town or another circle.',
    '매일 보는 사람은 아니에요. 다른 동네나 다른 모임 쪽이에요.'
  ),
  month: b(
    'Near: work, school friends or your own part of town.',
    '가까운 데 있어요. 직장, 학교 친구, 같은 동네 쪽이에요.'
  ),
  day: b(
    'Very near: your street, your building, the places you go every week.',
    '아주 가까워요. 같은 동네, 같은 건물, 매주 가는 곳 쪽이에요.'
  ),
  time: b('Through a hobby or a side project.', '취미나 부업 쪽에서 이어져요.'),
}

export const AGE: Readonly<Record<'older' | 'same' | 'younger', Bi>> = {
  older: b('Probably a little older than you.', '나보다 조금 위일 가능성이 커요.'),
  same: b('Probably close to your age.', '나와 비슷한 나이일 가능성이 커요.'),
  younger: b('Probably a little younger than you.', '나보다 조금 아래일 가능성이 커요.'),
}
/** For readers under thirty: "a little younger" never means somebody who is not grown up yet. */
export const YOUNGER_ADULT: Bi = b(
  'Probably a little younger than you, and an adult.',
  '나보다 조금 아래, 성인일 가능성이 커요.'
)
