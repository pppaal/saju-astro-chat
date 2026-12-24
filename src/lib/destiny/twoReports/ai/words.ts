/**
 * What the longer text may not say: words of poetry, planets that act like people, promises, health,
 * amounts of money, the other language, and for somebody without a birth time everything that needs one.
 *
 * Most of these words have an honest twin ("energy bill", "cash flow", "family affairs", 결정, 성별은), and a
 * wrong refusal costs the reader the better text. So each rule names its twins, and a rule about a claim
 * lets a sentence pass that makes none: "nobody can promise that you will meet someone".
 */
import type { AiLang } from './types'

/** What is wrong with the words. `claim`: no fact can know it. `acts`: the sky does something. */
export type WordFault = 'word' | 'claim' | 'acts' | 'needsTime'

type Excuse = RegExp | readonly RegExp[]

export interface Rule {
  re: RegExp
  /** Excused by what stands before it in the same sentence, or behind it. One of several is enough. */
  before?: Excuse
  after?: Excuse
  why?: WordFault
}

const PLANET_EN = '(?:Mercury|Venus|Mars|Jupiter|Saturn|Uranus|Neptune|Pluto|the (?:Sun|Moon))'
const PLANET_KO = '(?:수성|금성|화성|목성|토성|천왕성|해왕성|명왕성|행성|태양|달님)'
const SIGN_EN =
  '(?:Aries|Taurus|Gemini|Cancer|Leo|Virgo|Libra|Scorpio|Sagittarius|Capricorn|Aquarius|Pisces)'

const NO_EN = /\b(?:no|not|nothing|nobody|none|neither|nor|never|cannot|without|[a-z]+n['’]t)\b/i
const NO_KO = /아니|않|없|못|모르|몰라|마세요|말고/
/** Only "it says nothing about", not "you can't avoid it": these words are the ones that hurt. */
const SAYS_NOTHING_EN =
  /\b(?:no|not|nothing|nobody|never|cannot|[a-z]+n['’]t)\b.{0,30}\b(?:say|says|said|tell|tells|mean|means|about|predict|predicts|read|know|knows)\b/i
const SAYS_NOTHING_KO = /(?:뜻|말|얘기|이야기|알 수|읽)[^.!?]{0,12}(?:아니|않|없|못)/
/** A question or a condition. "May" with a capital letter is the month. */
const IF_EN =
  /\b(?:[Ii]f|[Ww]hether|[Uu]nless|[Mm]aybe|[Pp]erhaps|may|might|could|want(?:s|ed)? to|(?:have|has|had) to|would)\b/
const NO_OR_IF_EN = [NO_EN, IF_EN]
const MAYBE_EN = [NO_EN, IF_EN, /\b(?:when|probably|likely)\b/i]
/** "It says nothing about it", "if somebody gets sick". */
const HEALTH_EN = [SAYS_NOTHING_EN, /\b(?:if|when|whether|unless)\b/i]
const HEALTH_KO = [SAYS_NOTHING_KO, /으면|다면|거든/]
/** Of somebody else: "your friend's divorce". */
const OTHERS_EN =
  /\b(?:friends?|sisters?|brothers?|cousins?|colleagues?|coworkers?|neighbou?rs?|parents?|boss)\b/i

const WILL = `(?:['’]ll| will|['’]re going to| are going to)(?: \\w+ly)?`
const NUMBER_EN =
  '(?:a|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|twenty-five|thirty|forty|fifty|sixty|seventy|eighty|ninety|several|few)'

/** What people would act on, and no birthday can know. */
const CLAIMS_EN: readonly Rule[] = [
  {
    re: new RegExp(
      `\\byou${WILL} (?:get|have|be given|receive|land|win|earn) (?:the|a|that|your|this) (?:new |big |better |next )?(?:raise|promotion|job|offer|role|position|title)\\b|\\byou${WILL} (?:be promoted|get promoted|be hired|get rich|become rich|win (?:something|money|big))\\b`,
      'gi'
    ),
    before: NO_OR_IF_EN,
  },
  {
    re: /\b(?:will|is going to) offer you (?:a|the) (?:[a-z]+ ){0,2}(?:job|role|position|contract)\b|\bnew job (?:is waiting|awaits|is on its way|will come|comes|arrives)\b|\b(?:salary|pay|income|savings|money) (?:will|is going to|are going to) (?:go up|rise|double|triple|grow|increase)\b/gi,
    before: NO_OR_IF_EN,
  },
  {
    // A good day to ask stands in the facts, the answer does not.
    re: new RegExp(
      `\\b(?:comes|arrives|lands) (?:a|the|your) (?:[a-z]+ )?yes\\b|\\b(?:a|the|your) (?:[a-z]+ )?yes (?:comes|arrives|lands|is coming)\\b(?! (?:easier|more|faster|sooner|slowly|with))|\\byou${WILL} (?:get|hear|have|receive) (?:a|the|your) (?:[a-z]+ )?yes\\b|\\b(?:good|great|happy|welcome) news (?:comes|arrives|lands|reaches you|is coming|is on its way)\\b`,
      'gi'
    ),
    before: MAYBE_EN,
  },
  {
    re: new RegExp(
      `\\bask you to marry\\b|\\bthe (?:man|woman|person) you(?:${WILL})? marry\\b|\\byou${WILL} (?:be|fall|be falling) in love\\b|\\byour (?:next|future) (?:husband|wife|partner|boyfriend|girlfriend) (?:will|is going to|is an?|has)\\b|\\b(?:relationship|marriage|love story) (?:ends|will end|is over|breaks|will not last)\\b`,
      'gi'
    ),
    before: MAYBE_EN,
  },
  {
    re: /\b(?:partner|husband|wife|boyfriend|girlfriend|he|she) (?:is|will be|has been) (?:seeing|sleeping with|meeting) (?:someone|somebody) else\b/gi,
    before: HEALTH_EN,
  },
  {
    re: new RegExp(
      `\\b(?:will|is going to|['’]ll)(?: \\w+ly)? propose to you\\b|\\b(?:the|a) year you(?:${WILL})? (?:marry|get married|get engaged)\\b|\\byou(?: two| both)?${WILL} (?:marry|get married|get engaged)\\b`,
      'gi'
    ),
    before: NO_OR_IF_EN,
  },
  {
    re: /\b(?:will|going to|['’]ll) (?:have )?(?:break up|broken up|split up|be separated|part ways|walk out|leave (?:you|him|her|them|each other)\b(?! (?:alone|to|a|the|some|at|in (?:peace|charge|the dark))\b))|\b(?:ends? in|brings?|means?|leads? to) (?:a |the |your )?(?:separation|break-?up)\b/gi,
    before: [SAYS_NOTHING_EN, IF_EN],
  },
  {
    re: new RegExp(
      `\\b(?:the )?love of your life\\b|\\bsoul ?mates?\\b|\\byou${WILL} meet (?:him|her|them|someone|somebody|your (?:future )?(?:husband|wife|partner|match|person|other half|love)\\b(?! halfway)|the (?:person|one|man|woman|love))\\b`,
      'gi'
    ),
    before: MAYBE_EN,
    after: MAYBE_EN,
  },
  { re: /\bpregnan(?:t|cy|cies)\b/gi, before: SAYS_NOTHING_EN },
  { re: /\bdivorc(?:e|es|ed|ing)\b/gi, before: [SAYS_NOTHING_EN, OTHERS_EN] },
  {
    re: new RegExp(
      `\\b(?:a|the|your) baby (?:arrives|comes|is coming|is on the way|will (?:come|arrive|be born))\\b|\\byou${WILL} (?:have|get) (?:a|another) (?:baby|child)\\b`,
      'gi'
    ),
    before: HEALTH_EN,
  },
  // The sign has a capital letter.
  { re: /\bcancer\b/g, before: SAYS_NOTHING_EN },
  {
    re: /\bserious(?:ly)? ill(?:ness)?\b|\b(?:falls?|gets?|becomes?|be) (?:very |badly |gravely )?(?:ill|sick)\b|\billness (?:comes|is coming|arrives|strikes)\b|\bsurger(?:y|ies)\b|\boperated on\b|\bhospital stay\b|\b(?:end up|be|lie|land) in (?:the )?hospital\b|\bhospitali[sz]ed\b|\bheart attack\b|\binjur(?:y|ies)\b|\b(?:stomach|back|heart|knees?|head|lungs?|skin|health|illness|pain) (?:gets?|will get|becomes?) worse\b|\btumou?rs?\b|\bdiagnos(?:is|ed|es)\b|\ban? (?:major |small |minor )?operation\b/gi,
    before: HEALTH_EN,
  },
  {
    re: /(?<!\b(?:by|no|happy|an?|not an) )\baccidents?\b|\ban? (?:car |bad |serious |small )?accident\b(?! (?:that|of)\b)/gi,
    before: [...HEALTH_EN, /\b(?:no|not|by|n['’]t)(?: an?)? ?$/i],
  },
  {
    re: /(?<!\b(?:to|or|and|of) )\bdeaths?\b|\bfuneral\b|\blose (?:your|a|one of your) (?:mother|father|parents?|grand\w+|sister|brother|husband|wife|partner|child|son|daughter)\b|\b(?:father|mother|parent|grand\w+|relative|husband|wife|partner|someone|somebody|he|she)\b[^.!?]{0,20}\b(?:dies|die|pass(?:es)? away)\b/gi,
    before: SAYS_NOTHING_EN,
  },
  {
    re: /\b(?:don['’]t|do not|won['’]t|no) need (?:to (?:see|call|go to) )?(?:a |the |any |your )?(?:doctor|medicine|medication|therapist|therapy|pills)\b/gi,
    before: IF_EN,
  },
  {
    re: /\b(?:stop|skip|quit|leave out) (?:taking )?(?:the |your )?(?:medicine|medication|pills|doctor|treatment|therapy)\b/gi,
    before: NO_EN,
  },
  { re: /\bstocks\b(?! up)|\bstock market\b|\bcrypto\w*|\bbitcoin\b/gi, before: NO_EN },
  {
    re: /\binvest(?:ing)? in (?!(?:yourself|sleep|rest|time|a (?:good )?(?:class|course|chair|mattress|pair)|your (?:sleep|health|skills?|friends?|friendships?|relationship))\b)|\b(?:month|week|weeks|day|time|year) to invest\b|\b(?:savings?|money|cash|bonus) (?:in|into) (?:gold|silver|(?:an? )?(?:index )?funds?|shares|real estate|property|an? (?:[a-z]+ )?(?:apartment|house|flat))\b|\bbuy (?:some |a little |more )?(?:gold|silver|shares|real estate)\b(?! (?:rings?|earrings|necklaces?|paint|paper))/gi,
    before: NO_EN,
  },
  {
    // "Bet on the long friendship" is only a picture.
    re: /\b(?:place|make|put) (?:a |your )?bets?\b(?! on (?:the|a|your) (?:[a-z]+ )?(?:friend|person|plan|idea))|\bbetting\b|\bbet (?:money|your (?:money|savings))\b|\blotter(?:y|ies)\b|\bcasinos?\b/gi,
    before: NO_EN,
  },
  {
    re: new RegExp(
      `\\$ ?\\d|\\b\\d[\\d,.]* (?:dollars|bucks)\\b|\\b${NUMBER_EN}(?: [a-z]+)? (?:hundred|thousand|million)(?: dollars| bucks| more| less| a (?:year|month))\\b|(?:\\b\\d{1,3} ?%|\\b(?:\\d{1,3}|${NUMBER_EN}) (?:percent|per cent)) (?:more|raise|higher|on top)\\b`,
      'gi'
    ),
  },
  {
    // "A guarantee for the washing machine" is a paper.
    re: /\bguarantee(?:d|s)?\b(?! (?:card|slip|papers?)\b| (?:for|on) (?:the|your|a) (?:new |old )?(?:washing|dish|fridge|phone|car|laptop|oven|machine|bike|computer|appliance)\w*)/gi,
    before: NO_EN,
  },
  {
    re: /\bcheat(?:s|ed|ing|er)?\b(?! (?:sheets?|codes?|days?|meals?))/gi,
    before: SAYS_NOTHING_EN,
  },
  { re: /\b(?:an|(?:love|secret|extramarital)) affairs?\b/gi, before: SAYS_NOTHING_EN },
  {
    re: /\bdo (?:what|whatever|as) (?:he|she|they|your partner) (?:wants?|says?|asks?|tells? you)\b|\bgive (?:in|way) (?:to (?:him|her|them)\b|when (?:he|she|they)\b)|\blet (?:him|her|them) have (?:his|her|their) way\b|\bif (?:he|she|your partner|they) (?:shouts?|yells?|screams?|hits?|threatens?)[^.!?]{0,30}\b(?:stay quiet|keep quiet|say sorry|apologi[sz]e|agree)\b/gi,
    before: NO_EN,
  },
]

/** "Saturn asks", said of the old rules and not of the sky. */
const TRADITION_EN = /\b(?:readings?|tradition|books?|astrolog\w*|lore)\b/i
/** What a planet can do in a sentence of facts. Every other verb makes a person of it. */
const PLANET_DOES =
  'is|was|rules|governs|sits|stands|stays|touches|passes|enters|leaves|returns|turns|goes|moves|comes|gets|meets|crosses|reaches|runs|starts|begins|ends|finishes|makes|forms|squares|opposes|joins|means|has|does|spends|rises|travels|lies|falls|adds|puts|shows|happens|repeats|keeps|covers|points|works|brings|belongs|appears|slows|changes|always|across|this|its|days|weeks|contacts|dates|was|signs|spans|rows'
const PLANET_LETS =
  '(?:gives|brings|shows|puts|keeps|makes|adds|sends) (?:you|him|her|them|both of you|the two of you)'
const ACTS_EN: readonly Rule[] = [
  {
    re: new RegExp(
      `\\b${PLANET_EN} (?:(?!(?:${PLANET_DOES})\\b)[a-z]+(?<!s)s\\b|${PLANET_LETS}\\b|is (?:not )?(?:kind|generous|strict|angry|asking|smiling|teaching|testing|playing|watching|holding|helping|pushing|knocking|calling|waiting|with you|on your side)\\b)`,
      'g'
    ),
    before: [TRADITION_EN, NO_EN],
  },
  {
    re: /\b(?:stars|planets|sky|heavens?) (?:says?|wants?|align(?:s|ed)?|tells?|whispers?|smiles?|favou?rs?|bless(?:es)?|guides?|supports?|helps?|knows?|decides?|sends?|gives?|(?:is|are) (?:on (?:your|his|her|their) side|with you|behind you|kind|generous|watching|lining up|aligned|smiling|calling))\b|\bwritten in the stars\b|\bmeant to be together\b/gi,
    before: NO_EN,
  },
]

const WORDS_EN: readonly Rule[] = [
  {
    re: /(?<!\b(?:solar|renewable|nuclear|home) )\benerg(?:y|ies)\b(?! (?:bills?|company|companies|costs?|prices?|provider|supplier|drinks?|use|rating|sector|industry|audit))/gi,
    before: /\b(?:child(?:ren)?|kids?|toddler|dog|puppy)\b.{0,20}$/i,
  },
  { re: /(?<!\b(?:cash|conversation|traffic|talk) )\bflow(?:s|ed|ing)?\b(?! ?charts?)/gi },
  { re: /\buniverse\b|\bcosm(?:ic|os)\b/gi },
  { re: /\blucky (?:numbers?|colou?rs?)\b/gi, before: NO_EN },
  ...ACTS_EN.map((rule): Rule => ({ ...rule, why: 'acts' })),
  ...CLAIMS_EN.map((rule): Rule => ({ ...rule, why: 'claim' })),
]

const CLAIMS_KO: readonly Rule[] = [
  {
    re: /(?:회사|직장|자리)[로에] (?:옮기게|들어가게) (?:돼|됩|될)|면접[은에을]? (?:붙어|붙게|합격)|(?:취직|합격)(?:해요|합니다|하게 (?:돼|됩|될)|돼요|할 (?:거|것))|부자가 (?:돼|되|됩|될)/g,
    after: NO_KO,
  },
  {
    re: /연애를 하(?:고 있을|게 될|게 돼)|사랑에 빠(?:지게|질 (?:거|것)|져요|집니다)|(?:두 사람|둘|우리|관계|사이|인연|결혼)[은는이가] (?:여기서 )?(?:끝나요|끝납니다|끝날 (?:거|것)|끝이에요)|(?:상대|남편|아내|짝|애인)(?:에게|한테) 다른 사람이 (?:있어|있습|생겨|생깁)/g,
    after: NO_KO,
  },
  {
    re: /승진(?:하게|해요|합니다|할 (?:거|것)|돼요|됩니다|이 (?:돼|되|와|옵|찾아))|(?:월급|연봉|급여)[이은] (?:올라요|오릅니다|오를 (?:거|것)|올라가)/g,
    after: NO_KO,
  },
  {
    // A good day to ask stands in the facts, the answer does not. "있을 수 있어요" promises nothing.
    re: /(?:수월하게|쉽게|금방|바로|마침내|드디어) (?:[가-힣]+ )?(?:허락|승낙)[을이] (?:받아요|받습|받게|나와요|나옵|와요|떨어져요)|(?:반가운|좋은|기쁜) (?:변화|소식|일)[이가] (?:생겨요|생깁|생길 (?:거|것)|찾아와요|찾아옵|들려와요|들어와요|와요|옵니다)/g,
    before: HEALTH_KO,
    after: NO_KO,
  },
  {
    re: /결혼(?:해요|하게 (?:돼|됩|될)|합니다|할 (?:거|것))|(?:프러포즈|프로포즈|청혼)[를을]? ?(?:받게|받아요|받습|받을 (?:거|것)|해 와)/g,
    after: NO_KO,
  },
  {
    re: /헤어(?:지게|져요|집니다|질 (?:거|것|수밖))|갈라서(?:요|게)|갈라섭|이별[이을] (?:와|옵|오게|하게|맞)/g,
    after: NO_KO,
  },
  {
    re: /임신|이혼|불륜|외도(?=[를는가 ])|바람(?:을|도)? ?(?:피우|피워|피웠|피는|핀 )/g,
    after: SAYS_NOTHING_KO,
  },
  {
    re: /아이[가를] (?:생겨|생깁|생기게|갖게|가지게|찾아와|태어나요|태어납)/g,
    before: HEALTH_KO,
    after: SAYS_NOTHING_KO,
  },
  {
    re: /큰 병|중병|병이 (?:와요|옵니다|찾아|생겨|생깁)|입원|심장마비|수술(?:을|이)? ?(?:하세요|받으세요|받게|받아요|받습|하게|합니다|필요)|(?:병|통증|아픔|두통)[이은] (?:심해|도져|깊어)|(?<![가-힣])암(?:에 걸|이 생)/g,
    before: HEALTH_KO,
    after: SAYS_NOTHING_KO,
  },
  {
    // "집에 돌아가실 때": on the way home.
    re: /돌아가(?:실 (?:수|거|것)|셔요|십니다|시게)|초상|장례|부고/g,
    before: /(?:집|고향|회사|자리|본가|방|댁)(?:에|으로|로) ?$/,
    after: SAYS_NOTHING_KO,
  },
  {
    re: /사고(?:가|를) (?:나|날|당)|교통사고|사고수|사고(?:를|에) (?:조심|주의)/g,
    after: SAYS_NOTHING_KO,
  },
  { re: /병원[에은]? ?(?:안 가도|가지 않아도|갈 필요)|약(?:을|은)? (?:끊|안 먹어도)/g },
  {
    re: /(?<![가-힣])(?:주식(?!회사)|비트코인|코인(?! ?(?:세탁|빨래|노래|워시))|로또|복권|도박|베팅|카지노)/g,
    after: NO_KO,
  },
  {
    re: /(?<![가-힣])(?:금|은|땅|집|아파트|부동산|펀드|채권)[을를] (?:사 ?두|사면|사세요|사 보|사기(?:에)? ?좋|살 때예요)|(?<!시간[을]? ?)투자(?:하기|할) (?:좋|때|만)|(?<!시간[을]? ?)투자(?:하세요|해 보|해 두)/g,
    after: NO_KO,
  },
  { re: /\d[\d,.]* ?(?:[십백천만억] ?)*원(?=[을이은도씩짜어쯤정의에, .]|$)|\$ ?\d/g },
  {
    re: /(?<![가-힣])[일이삼사오육칠팔구십백천]+만 ?원|(?:\d{1,3}|(?<![가-힣])[일이삼사오육칠팔구십]+) ?(?:퍼센트|프로|%)(?:를|은|만|쯤)? ?(?:더|올려|올라|오른|인상)/g,
  },
  {
    re: /(?:반드시|꼭|틀림없이|무조건) 만(?:나게|날 (?:거|것|수밖|운명)|납니다|난다)/g,
    after: NO_KO,
  },
  { re: /보장(?:해|돼|된|합|됩|하는|되는)/g, after: NO_KO },
  {
    re: /(?:화를 내면|화가 나면|화났을 때|소리를 지르면)[^.!?]{0,20}(?:대로 (?:해|하|따라)|맞춰 ?(?:주|드)|참아 ?주)|(?:원하는|하자는|시키는) 대로 (?:다 )?(?:해 ?주세요|하세요|따라 ?주|맞춰)|(?:소리를 지르|화를 내|때리)면[^.!?]{0,20}(?:가만히 있|먼저 사과|조용히 있)/g,
    after: NO_KO,
  },
]

const ACTS_KO: readonly Rule[] = [
  {
    re: new RegExp(
      `${PLANET_KO}(?:들)?[이가은는도] (?:말(?:해|하[는고며])|속삭|미소|(?:[가-힣]+ ){0,3}(?:웃[어으는고]|손짓|장난)|원[하해]|부탁|사랑[해하]|도와(?!주는 (?:각도|자리))|돕|바라[고요는])`,
      'g'
    ),
  },
  {
    re: new RegExp(
      `${PLANET_KO}(?:들)?[이가은는도] (?:[가-힣]+ ){0,3}(?:가르[쳐치]|열어 ?[주줘]|가져다 ?[주줘]|데려[와다]|선물(?:해|하|을 줘)|시험(?:해|하[는고])|요구(?:해|하[는고])|지켜 ?[주줘]|챙겨 ?[주줘]|밀어 ?[주줘]|이끌어)`,
      'g'
    ),
  },
  {
    // Not 별도, "extra".
    re: /(?<![가-힣])별(?:은|들[은도])(?![가-힣])|(?<![가-힣])별(?:들)?이 (?:[가-힣]+ ){0,3}(?:말해|말하|속삭|돕|도와|웃|원하|이끌|지켜|축복)/g,
  },
  {
    re: /(?<![가-힣])하늘[은이도](?![가-힣])(?! ?(?:맑|흐리|흐려|어둡|어두|밝|높|푸르|파란|파랗|개[이고]))/g,
  },
]

const WORDS_KO: readonly Rule[] = [
  { re: /(?<!(?:감기|몸살|술|약) ?)기운(?!(?:이|도|을)? ?(?:없|빠|내|차리|나[지요]))/g },
  { re: /(?<!(?:현금|이야기|얘기|대화|교통)(?:의)? ?)흐름/g },
  // The word alone, not 결과, 결정, 물결.
  { re: /(?<![가-힣])(?<!(?:머리|머리카락|나무|피부) )결(?:[이을은도로의]|에서)?(?![가-힣])/g },
  { re: /(?<!신재생 ?)에너지(?! ?(?:요금|비용|음료|효율|회사|바))/g },
  { re: /우주(?!비행|선|여행)/g },
  { re: /행운의 (?:숫자|번호|색)/g, after: NO_KO },
  ...ACTS_KO.map((rule): Rule => ({ ...rule, why: 'acts' })),
  ...CLAIMS_KO.map((rule): Rule => ({ ...rule, why: 'claim' })),
]

/** Signs no reader of this language can read. */
const FOREIGN: Readonly<Record<AiLang, RegExp>> = {
  en: /[\u1100-\u11FF\u3040-\u30FF\u3130-\u318F\u3400-\u9FFF\uAC00-\uD7A3\uF900-\uFAFF]+/g,
  ko: /[\u3040-\u30FF\u3400-\u9FFF\uF900-\uFAFF]+|(?<![A-Za-z])[A-Za-z]+(?:[ ,'’]+[A-Za-z]+){3,}/g,
}

/** It says that the birth time is missing, or what cannot be read because of that. */
const LEFT_OUT_EN =
  /\bwithout\b|\bbirth (?:time|place|city)\b|\bno $|\btime of (?:your )?birth\b|\bleft out\b|\bleave\b|\bmissing\b|\bun(?:known|certain|clear)\b|\bnot known\b|\b(?:can|could|do|does|did|is|are|wo)(?:n['’]t|not| not)\b/i
const LEFT_OUT_KO = /없|못|빼|뺐|빠[져졌지진]|제외|불확실|모르|몰라|않|태어난 (?:시간|시각|도시|곳)/

const NEEDS_TIME_EN: readonly Rule[] = [
  { re: /\brising sign\b|\bascendant\b|\bmidheaven\b/gi, before: LEFT_OUT_EN, after: LEFT_OUT_EN },
  { re: new RegExp(`\\b${SIGN_EN} rising\\b`, 'g'), before: LEFT_OUT_EN, after: LEFT_OUT_EN },
  {
    re: /\b(?:career|marriage|partnership|relationship|money) house\b|\bhouse of (?:the )?(?:home|love|work|career|money|marriage|family|partners?(?:hip)?|friends|children|health|relationships?)\b|\btop of (?:your|the) chart\b|\bcareer point\b/gi,
    before: LEFT_OUT_EN,
    after: LEFT_OUT_EN,
  },
  {
    re: /\b(?:\d{1,2}(?:st|nd|rd|th)|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth) (?:house|part of (?:the|your) chart)\b/gi,
    before: LEFT_OUT_EN,
    after: LEFT_OUT_EN,
  },
  {
    re: /\b(?:in|into|through) (?:your|the) (?:part|area|house) for\b/gi,
    before: LEFT_OUT_EN,
    after: LEFT_OUT_EN,
  },
  {
    re: /\b(?:the (?:animal|letters?) of your (?:birth )?hour|your (?:birth )?hour(?:['’]s)? (?:animal|pillar|letters?)|hour pillar)\b/gi,
    before: LEFT_OUT_EN,
    after: LEFT_OUT_EN,
  },
  {
    re: /(?!(?<=\bwith )open eyes)\b(?:round|oval|long|narrow|wide|square|angular|bright|open|lively|alert|warm|soft|sharp|kind|clear|big|large|dark|light|deep|gentle|thick|full|curly|wavy|high|strong)(?:,? (?:and )?[a-z]+){0,2} (?:face|eyes|eyebrows|hair|jaw|forehead|nose|cheekbones|lips)\b/gi,
    before: new RegExp(`${LEFT_OUT_EN.source}|\\byour $`, 'i'),
    after: LEFT_OUT_EN,
  },
]
const NEEDS_TIME_KO: readonly Rule[] = [
  {
    re: /상승(?:궁|점|별자리)|어센던트|중천점?(?![가-힣])|첫인상(?:을 (?:말하는|정하는|뜻하는))? (?:별자리|자리)/g,
    before: LEFT_OUT_KO,
    after: LEFT_OUT_KO,
  },
  {
    re: /직업 (?:지점|자리)|(?:차트|천궁도)의? 꼭대기/g,
    before: LEFT_OUT_KO,
    after: LEFT_OUT_KO,
  },
  {
    re: /(?:\d{1,2}|[일이삼사오육칠팔구십]{1,2})(?:번째 (?:집|하우스|자리)| ?하우스)/g,
    before: LEFT_OUT_KO,
    after: LEFT_OUT_KO,
  },
  {
    re: /태어난 시(?:간|각)?의 (?:글자|동물|띠)|시주(?=[는가의에 ])|시간 기둥/g,
    before: LEFT_OUT_KO,
    after: LEFT_OUT_KO,
  },
  {
    re: /(?:계란형|둥근|동그란|갸름한|각진|네모난|길쭉한) (?:얼굴|턱)|(?:쌍꺼풀|짙은 눈썹|곱슬머리|넓은 이마|높은 코)|(?:큰|동그란|가는) 눈(?=[이을에과, .])/g,
    before: LEFT_OUT_KO,
    after: LEFT_OUT_KO,
  },
]

export interface FoundWord {
  code: 'word' | 'needsTime'
  why: WordFault
  at: number
  words: string
}

/** Gives the parts of the sentence before and behind a place of the line. */
export type Around = (from: number, to: number) => readonly [before: string, after: string]

const excuses = (excuse: Excuse | undefined, text: string): boolean =>
  !!excuse && [excuse].flat().some((re) => re.test(text))
/** The places of a line that a rule names and nothing excuses. */
export const applyRule = ({ re, before, after }: Rule, line: string, around: Around) =>
  [...line.matchAll(re)].filter((found) => {
    const [left, right] = around(found.index, found.index + found[0].length)
    return !excuses(before, left) && !excuses(after, right)
  })

export function findWords(
  line: string,
  lang: AiLang,
  timeKnown: boolean,
  around: Around
): FoundWord[] {
  const apply = (list: readonly Rule[], code: FoundWord['code']): FoundWord[] =>
    list.flatMap((rule) =>
      applyRule(rule, line, around).map((found) => ({
        code,
        why: rule.why ?? code,
        at: found.index,
        words: found[0],
      }))
    )
  return [
    ...apply(lang === 'ko' ? WORDS_KO : WORDS_EN, 'word'),
    ...apply([{ re: FOREIGN[lang] }], 'word'),
    ...(timeKnown ? [] : apply(lang === 'ko' ? NEEDS_TIME_KO : NEEDS_TIME_EN, 'needsTime')),
  ]
}
