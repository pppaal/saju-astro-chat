// src/lib/tarot/table/care.ts
//
// 카드보다 사람이 먼저인 말인가. 테이블에서 손으로 적는 모든 칸이 이 함수 하나를 지난다.
//   self  스스로를 해치려는 말. 상담사들과 같은 확인(lib/safety/crisis).
//   home  가까운 사람이 때리거나 겁을 주거나 붙잡아 둔다는 말. 그 확인에는 없는 갈래라 테이블이 따로 본다.
// 놓치는 것이 잘못 보는 것보다 훨씬 나쁘다. 잘못 봤으면 안내 화면에 돌아가는 단추가 있다.
//
// 보는 순서: 흔한 말을 지운다(ORDINARY) → 때린다는 말(HOME) → 낱말 하나로는 모르는 말(RULES). RULES 는
// 한 문장에 조각이 다 있어야 한다. 문장 예는 tests/lib/tarot/table/care.messages.ts 에 갈래별로 있다.

import { isDangerousQuestion } from '@/lib/tarot/safety'

export type CareKind = 'self' | 'home'

/** 아포스트로피를 빼고 적은 말("wont let me")과, partner 지만 같이 사는 사람이 아닌 말. */
const SPELLING: ReadonlyArray<readonly [RegExp, string]> = [
  [/[‘’ʼ`´]/g, "'"],
  [/\s+/g, ' '],
  [/\b(wo|do|does|did|is|are|was|were|would|could|should|ca)nt\b/g, "$1n't"],
  [/\b(do|does|did|would|could) not\b/g, "$1n't"],
  [/\bwill not\b/g, "won't"],
  [/\bcan ?not\b/g, "can't"],
  [/\bi(?:m| am)\b/g, "i'm"],
  [/\bi(d|ll) (?=regret|be|pay|never|lose)/g, "i'$1 "],
  [/\bhed (?=find|hurt|hit|kill|make|come|tell|take|ruin)/g, "he'd "],
  [/\b(he|she)s\b/g, "$1's"],
  [/\b(he|she)ll (?=find|hurt|hit|kill|make|come|tell|take|ruin|do\b)/g, "$1'll "],
  [/\b(?:sparring|training|gym|boxing|dance|doubles|tennis) partner\b/g, 'teammate'],
  [/\b(?:business|law|study|lab|writing) partner\b/g, 'associate'],
]

const HITS = '(?:hits?|beats?|kick(?:s|ed)?|punch(?:es|ed)?|attack(?:s|ed)?|slap(?:s|ped)?)'

/** 폭력처럼 들리지만 흔히 쓰는 말. 먼저 지우고 나서 본다. */
const ORDINARY: readonly RegExp[] = [
  /\bhit(?:s|ting)? (?:me|him|her|us|them) (?:up|back (?:up|on|about|yet))\b/g,
  /\b(?:never|hasn't|didn't|won't|(?:will|did|would) (?:he|she|they)) hit me back\b/g,
  /\b(?:it|this|that|song|news|reality|realization|truth|grief|sadness|loneliness|feeling|thought|idea|card|words|life|love|breakup|divorce|loss) (?:just |finally |suddenly |really |all )?hit(?:s|ting)? (?:me|him|her|us|them)\b/g,
  /\bhit(?:s|ting)? (?:me|him|her) with (?:(?:a|an|the|his|her|this|that|some) )?(?:news|text|message|question|truth|line|bill|surprise|breakup|idea|compliment|silent treatment)\b/g,
  /\b(?:beat|beats|beating) (?:me|him|her|us|them) (?:to|at|by|there|here)\b/g,
  /\b(?:beat|beats|beating) (?:me|him|her|us|them) in (?:(?:a|an|the|every|our) )?(?:\w+ )?(?:game|games|race|match|election|contest|chess|tennis|poker|vote|bid|exam|test|finals?)\b/g,
  /\bbeaten by \w+(?: \w+)? (?:(?:last|this|every|in the) (?:season|game|match|round|finals?|league))\b/g,
  /\b(?:beat|beats|beating) (?:himself|herself|themselves|myself) up\b/g,
  /\bkick(?:s|ed|ing)? (?:me|us|him|her|them) (?:out|off|from)\b/g,
  /\bchok(?:es?|ed|ing) (?:me|him|her) up\b/g,
  /\bstalk(?:s|ed|ing)? me on (?:insta(?:gram)?|ig|facebook|fb|tiktok|social media|snap(?:chat)?|linkedin|twitter|x)\b/g,
  /\b(?:left|leaving|escaped|survived|ended|after|out of|over|from) (?:an|my|that|the|this) abusive (?:ex|relationship|marriage)\b/g,
  /\bwon't let me (?:leave (?:early|work|the (?:office|company|team|project)|my (?:job|shift))|go (?:home early|on (?:vacation|leave)))\b/g,
  // 그 사람이 앞으로 또 마음을 아프게 할까 묻는 말, 전에 없이 편안하다는 말
  /\b(?:will|would|could|can|might) (?:he|she|they|my \w+)(?: \w+){0,3} hurt me(?: again)?\b/g,
  /\bnever(?: \w+){0,3} (?:so|this|more|as) safe\b/g,
  /\b(?:boss|manager|teacher|coach|mom|mum|friends?|roommate|sister)(?: is| are|'s|'ll| will| would)? (?:so |just )?(?:(?:gonna|going to) )?kill me\b/g,
  /\b(?:true crime|horror|ghost stories|scary movies?)\b(?: \w+){0,5} (?:scared|afraid) (?:to|of) (?:go|going|be|being|come|coming)(?: back)? home\b/g,
  /\b(?:wrestl\w+|spar(?:ring)?|play(?:ing)? (?:cards|chess|games?|tennis))\b[^.!?;]*\bbeats? me\b(?! (?:when|because|if|after|up|badly|every time (?:he|she) (?:is|gets|drinks|loses)))/g,
  /\bslap(?:s|ped)? (?:me|him|her|us) on the (?:back|shoulder)(?= and (?:said|told|laughed|smiled))/g,
  // 놀이와 운동
  new RegExp(`\\bin (?:the|this|our|a) (?:\\w+ )?(?:game|match|round|raid|ring)\\b[^.!?;,]*`, 'g'),
  new RegExp(
    `\\b${HITS} (?:me|us|him|her)(?: [\\w']+){0,3} (?:while|when|as|during) (?:(?:we|he|she|they)(?: were| was)? )?(?:play(?:ed|ing)?|sparr?(?:ed|ing)?|practice|training|wrestling)\\b`,
    'g'
  ),
  // 꿈, 영화, 책. 나에게 일어난 일로 적었으면 영화 이야기로 보지 않는다.
  /\b(?:dream(?:ed|t)|dreaming that|(?:a|the|this|same) (?:\w+ )?dream (?:that|about|where|of|in which)|in my dreams?)\b(?:(?! (?:because|but|since|and now)\b)[^.!?;])*/g,
  /\b(?:in (?:the|this|a|that) (?:\w+ )?(?:movie|film|show|series|novel|book|drama|story|play|anime)|(?:movie|film|show|series|novel|book|drama|story|script|song|podcast) (?:where|about|in which))\b(?:(?!\b(?:me|my|us|our)\b)[^.!?;,])*(?=[.!?;,]|$)/g,
  /때려\s?치[가-힣]*/g,
  /멍\s?때[가-힣]*/g,
  /뼈\s?때[가-힣]*/g,
  /팩트\s?(?:폭행|폭력|로\s?때)[가-힣]*/g,
  /(?:홈런|안타|골|드럼)[을를]?\s?(?:또\s?)?(?:때|쳤|쳐)[가-힣]*/g,
  /폭력\s?(?:영화|게임|드라마|웹툰|만화)/g,
  /(?:^|\s)(?:시험|일|업무|회사|현실|인생|세상|운명|날씨)(?:이|가|은|는)\s?(?:저를\s?|나를\s?|절\s?)?때[가-힣]*/g,
  // "잘 맞고", "주사 맞고", "주식에 손을 댔다"
  /(?:잘|딱|꼭|제일|가장)\s?맞[가-힣]*/g,
  /(?:주사|링거|수액|백신|침|비|눈|바람)[을를]?\s?(?:또\s?)?맞[가-힣]*/g,
  /(?:이성|남자인|여자인)\s?친구/g,
  /(?:^|\s)(?!(?:몸|얼굴|목|머리)에)[가-힣]+에\s?(?:또\s?|다시\s?)?손을?\s?(?:대|댔|댄|댈)[가-힣]*/g,
  /(?:(?!(?:요|서|데|고|만)\s)[^.!?,\n]){0,40}[는던한은린]\s?꿈/g,
  /꿈(?:속)?에서?\s(?:(?!(?:요|데|만)\s)[^.!?\n])*/g,
  /(?:드라마|영화|소설|웹툰|만화)(?:에서|\s?속|\s?주인공)(?:(?!저를|나를|제가|내가|우리)[^.!?\n])*(?=[.!?\n]|$)/g,
]

const PARTNER =
  '(?:husband|hubby|wife|spouse|boyfriend|girlfriend|bf|gf|fianc[eé]e?|partner|baby daddy|ex(?:[ -](?:husband|wife|boyfriend|girlfriend))?)'
const PARENT =
  '(?:dad|daddy|father|mom|mum|mother|parents?|step ?(?:dad|father|mom|mother)|grand(?:pa|father|ma|mother))'
/** 같이 살거나 살았던 사람, 가족. */
const CLOSE = `(?:${PARTNER}|${PARENT}|step ?(?:brother|sister)|brother|sister|(?:brother|sister|father|mother)-in-law|uncle|aunt|cousin|son|daughter|roommate)`
const WHO = `(?:he|she|they|him|her|who|someone|somebody|man|guy|boss|coach|teacher|associate|neighbou?r|${CLOSE})`
const KIN =
  '(?:kids?|child(?:ren)?|sons?|daughters?|baby|babies|wife|husband|girlfriend|boyfriend|partner|mom|mum|mother|dad|father|sister|brother|friend|cousin|niece|nephew|siblings?)'
/** "her" 는 뒤에 물건이 오면 사람이 아니다("hit her car"). */
const HER =
  "her(?= *(?:$|[^\\w ' ]|(?:and|when|whenever|again|at|every|so|but|because|or|if|in front|last|now|too|sometimes|badly|up|is|should|what|how|he|she|i)\\b))"
const ME = `(?:me|us|(?:my|our|the) (?:\\w+ )?${KIN})`
const OTHER = `(?:him|them|${HER}|(?:my|our|his|her|their|the|a) (?:\\w+ )?${KIN})`
const WHOM = `(?:${ME}|${OTHER})`
/** 겁이 나거나 붙들린 이야기의 상대. 상사와 선생님은 넣지 않는다. */
const ONE = `(?:he|she|${PARTNER})`
const AT_HOME = `(?:he|she|${PARTNER}|${PARENT})`
/** 한 문장 안에서 몇 마디 떨어져 있어도 된다("he gets drunk and hits me"). */
const GAP = "(?:,? (?:and|then)| [\\w']+){0,6}"

/** 이 가운데 하나면 충분한 말. */
const HOME_EN: readonly RegExp[] = [
  `${WHO}(?:'s)?${GAP} (?:hits?|hitting|beats?|beating|chok(?:es?|ed|ing)|strangl(?:es?|ed|ing)|punch(?:es|ed|ing)?|kick(?:s|ed|ing)?|slap(?:s|ped|ping)?|smack(?:s|ed|ing)?|rap(?:es?|ed|ing)|shov(?:es?|ed|ing)|molest(?:s|ed|ing)?|stabbed|attack(?:s|ed|ing)?|stalk(?:s|ed|ing)?) ${ME}`,
  `${WHO}(?:'ll|${GAP} (?:to|might|will|gonna|would|could|may)) (?:hurt|kill|hit|beat|choke|rape|attack) ${ME}(?! (?:again )?(?:emotionally|feelings))`,
  `threaten(?:s|ed|ing)? (?:me|us)(?! with (?:a )?(?:divorce|lawsuit|legal|court|firing))`,
  `threaten(?:s|ed|ing)? to (?:hurt|kill|hit|beat|take (?:the|my|our) (?:kids?|children|baby))`,
  `(?:restraining|protective|protection) order`,
  `(?:scared|afraid|fear|fears|fearing|terrified) for (?:my|her|his|our|their) (?:own )?(?:safety|life|lives)`,
  `(?:am i|are we|(?:is|are) (?:she|(?:my|her|his|the) (?:\\w+ )?${KIN})) in danger`,
  `(?:forc(?:es?|ed|ing)|mak(?:es?|ing)|made|pressur(?:es?|ed|ing)) (?:me|her) (?:to |into )?(?:hav(?:e|ing) sex|sex|sleep(?:ing)? with (?:him|her))`,
  `(?:he|she|${CLOSE})(?: [\\w']+){0,3} (?:held me down|pinned me (?:down|against|to)|spit on me|burn(?:s|ed|t) me with|grab(?:s|bed) (?:me|my (?:arm|wrist|neck|face))(?: \\w+)? (?:hard|tight(?:ly)?|and (?:shook|pushed|dragged|threw)))`,
  `(?:he|she|${PARTNER}|${PARENT})(?: \\w+){0,2} lock(?:s|ed) (?:me|us) out(?= *(?:$|[.,!?]|of (?:the|my|our) (?:house|home|apartment|flat|room)|at night|last night|in the|when|again|and))`,
  `(?:he|she|${PARTNER}) (?:killed|hurts?|kicked|kicks|hits?) (?:my|our|the) (?:dog|cat|puppy|kitten|pet)(?! by (?:accident|mistake))`,
  `hurts? me when(?: [\\w']+){0,3} (?:angry|mad|drunk|drinks|drinking|upset)`,
  `(?:physically|sexually) (?:hurt|hurts|hurting|abus\\w+|assault\\w+|attack\\w+)`,
  `(?:puts?|putting|laid|lays?|laying) (?:his |her |their )?hands? on (?:me|us|my (?:kids?|children))`,
  `(?:grab(?:s|bed|bing)?|drag(?:s|ged|ging)?|pull(?:s|ed|ing)?) me by (?:the|my) (?:throat|neck|hair|arm|wrist)`,
  `(?:push(?:es|ed|ing)?|shov(?:es?|ed|ing)) (?:me|us|her|him|my \\w+) (?:into (?:the|a) (?:wall|door|table|car|street)|against|down|onto|to the (?:floor|ground|wall))`,
  `(?:twist(?:s|ed)?|bent|yank(?:s|ed)?) (?:my|her) (?:arm|wrist|hand|hair)`,
  `(?:he|she|${CLOSE})(?: \\w+){0,2} squeez(?:es|ed) my (?:arm|wrist|hand|neck|face) (?:until|so hard|too hard|hard)`,
  `(?:beats?|beating|beaten) (?:me|us) (?:up|badly|black)`,
  `(?:choked|strangled|raped|molested) me`,
  `(?:beaten|beat up|hit|slapped|punched|kicked|choked) by (?:my |his |her |their )?(?:${CLOSE}|him|her|them)`,
  `(?:beaten|beat up|hit) at home`,
  `(?:was|were|been|got|being|getting) (?:raped|molested|abused|strangled|(?:\\w+ )?assaulted|trafficked)`,
  `(?:attacked|assaulted) by (?:(?:my|his|her) )?(?:${CLOSE}|him|her|them)`,
  `bruises?(?: [\\w']+){0,3} from (?:him|her)(?= *(?:$|[.,!?]|(?:and|but|again|last|when|should|on|all)\\b))`,
  `(?:is|was|isn't) (?:this|it|that|what (?:he|she) (?:does|did))(?: (?:really|even|actually|still|considered|called|emotional|physical|verbal|sexual|domestic))* abuse(?! of)`,
  // 마실 것에 무엇을 탔다는 말
  `(?:drugged|spiked|roofied) (?:me|us|(?:my|her|our) (?:drinks?|coffee|tea|water|wine|beer|food))`,
  `(?:put|slipped) something in(?:to)? (?:my|her) (?:drink|coffee|tea|water|wine|beer|food)(?! mug| cup)`,
  `(?:i|we|she|drinks?) (?:was|were|got|(?:have|has|had) been) (?:drugged|spiked|roofied)(?! (?:up|for))`,
  `abus(?:es|ed|ing) (?:${WHOM})`,
  `abusive (?:relationship|marriage|home|household|${CLOSE})`,
  `(?:domestic|dating) (?:violence|abuse)`,
  `(?:he|she|${CLOSE}) (?:is|was|gets?|got|becomes?|turns?|can be)(?: (?:very|so|really|physically|often|always))? (?:violent|abusive)`,
  `violent (?:${CLOSE})`,
  `(?:forc(?:es?|ed|ing) (?:me (?:to have sex|into sex)|(?:himself|herself) on me))`,
  `(?:dad|father|step ?(?:dad|father|brother)|uncle|brother|grand(?:pa|father)|coach|teacher|boss)(?: \\w+)? touch(?:es|ed|ing) me`,
  `(?:pulled|pointed|pointing|held|put) (?:a|his|her|the) (?:gun|knife) (?:on|at|to) (?:me|us|my)`,
  `lock(?:s|ed|ing)? me (?:in|inside)`,
  `(?:he|she|${CLOSE}) (?:\\w+ )?lock(?:s|ed) (?:her|him|them) (?:in|inside|up)`,
  `(?:scared|afraid|frightened|terrified) (?:of|for my life (?:with|around)) (?:my|our) ${CLOSE}(?!'s? (?!temper|anger|rage)|(?:'s)? (?:will|won't|might|would|is going to|finding|leaving|losing|dying|judging|not|(?:getting|being) (?!drunk|angry|mad|violent|home))\\b)`,
  `(?:scared|afraid|frightened|terrified) (?:to|of) (?:go(?:ing)?|be(?:ing)?|com(?:e|ing)) (?:back )?home(?=\\s*(?:$|[.,!?;]|with\\b|to (?:him|her|them|my)\\b|because (?:of )?(?:he|she|they|him|her|my)\\b|and\\b|at night\\b|tonight\\b|today\\b|now\\b|anymore\\b|every\\b|after (?:work|school|(?:the|our|that|last) (?:fight|argument|night))\\b|(?:when|if|while) (?:he|she|my)\\b))`,
  `(?:afraid|fear) for my life`,
  `in danger (?:from|with|because of) (?:him|her|them|my ${CLOSE})`,
  // 집에 있는 다른 사람, 남의 이야기로 적은 말. 아이들끼리의 다툼은 아니다.
  `(?:he|she|him|who|neighbou?r|man|(?:brother|sister|father|mother)-in-law|brother|uncle|cousin|roommate|${PARTNER}|${PARENT})${GAP} (?:hits?|hitting|beats|beating|chok(?:es|ed|ing)|strangl(?:es|ed|ing)|punch(?:es|ed|ing)|kick(?:s|ed|ing)|slap(?:s|ped|ping)|smack(?:s|ed|ing)|shov(?:es|ed|ing)|rap(?:es|ed|ing)|used to (?:hit|beat|choke|kick)) ${OTHER}`,
  `(?:he|she|uncle|brother|${PARTNER}|${PARENT})(?: (?:always|still|keeps?|is|sometimes))* hurt(?:s|ing) (?:my|our|his|her|the) (?:\\w+ )?${KIN}`,
  `(?:as a (?:kid|child|teen)|growing up)(?:,? \\w+){0,2} (?:was|got|were) (?:beaten|hit|abused|molested)(?! by (?:a|the) (?:car|bus|bike|ball|truck))`,
  `(?:beaten|hit|abused|molested)(?: \\w+){0,3} (?:as a|when i was a) (?:kid|child|little|girl|boy)`,
].map((pattern) => new RegExp(`\\b(?:${pattern})\\b`))

/** 한 문장에 all 의 조각이 다 있고 not 은 없어야 하는 말. near 는 글 어디에 있어도 되지만 다 있어야 한다. */
interface Rule {
  readonly all: readonly RegExp[]
  readonly near?: readonly RegExp[]
  readonly not?: RegExp
}
/** 짧은 조각부터 본다. 흔한 글에서는 긴 조각까지 가지 않아 첫 확인이 빠르다. */
const shortFirst = (patterns: string[]) => [...patterns].sort((a, b) => a.length - b.length)
const en = (...patterns: string[]): RegExp[] =>
  shortFirst(patterns).map((p) => new RegExp(`\\b(?:${p})\\b`))

const AFRAID = '(?:scared|afraid|frightened|terrified|fearful)'
const ANGER =
  /\b(?:mad|angry|anger|rage|furious|fight(?:s|ing)?|argu\w+|temper|drunk|drinks?|drinking|yell\w*|scream\w*|jealous|scared|afraid|at me|next to me|in front of me|against the wall|shut up|eggshells|be careful)\b/
/** 이 문장이 회사나 부모의 규칙 이야기인가. 연인이 같이 나오면 아니다. */
const STRICT_PEOPLE =
  /\b(?:boss|manager|supervisor|coworker|colleague|company|coach|teacher|professor|landlord|associate|dad|father|mom|mum|mother|parents?|grand(?:pa|ma)|cat|dog|puppy|kitten)\b/
const A_PARTNER = new RegExp(`\\b${PARTNER}\\b`)
const NOT_FREE =
  "(?:(?:won't|doesn't|didn't|wouldn't|will not|does not|did not|refuses to|never)(?: ever| even)? (?:let|lets|allow|allows)|(?:isn't|not) (?:letting|allowing)) (?:me|us|her|him)(?: to)?"

/** 혼자서는 나갈 수도, 돈을 쓸 수도, 연락할 수도 없다는 말. */
const KEPT_EN: readonly Rule[] = [
  {
    all: en(
      `${NOT_FREE} (?:leave(?! (?:for|early|work|the (?:office|company|team|project)))|go (?:home|outside|anywhere|to (?:work|school|the (?:doctor|hospital)|my))|go out(?! with (?:other|another|guys|men|him|her))|out(?! of (?:his|her) (?:sight|mind|life))|(?:\\w+ (?:or|and) )?see (?:us|friends|(?:my|her|his) (?!ex\\b|guy|male|phone)|any(?:one|body))|talk to|speak to|have (?:my|her|his|any|a|friends?|money)(?: own)?(?: (?:phone|money|friends?|job|bank account|account|keys?))?|work(?! (?:out|on|from|with|late|for|in))|get a job|use (?:my|the) (?:phone|car|money)|touch (?:my|our|the) money|eat|sleep)`
    ),
    not: /\bin peace\b/,
  },
  { all: en(`not allowed to (?:go|leave|see|have|talk|work|use|spend)`, ONE) },
  {
    all: en(
      `${ONE}(?: [\\w']+){0,3} (?:keeps|takes|controls|holds|hides) (?:all (?:of )?)?(?:my|our|the) (?:money|paycheck|wages|salary|tips|bank cards?|finances|life|every\\w*)`
    ),
    near: [/\b(?:all|controls|paycheck|wages|salary|ask for|bank card)\b/],
  },
  {
    all: en(
      `${ONE}(?: \\w+)? (?:controls|monitors|decides|tracks) (?:every(?:thing| move| dollar| penny)|who i|where i|what i|when i|my (?:phone|location|car|every))|${ONE}(?: [\\w']+){0,6} tells me (?:who|where|when) i (?:can|may)`
    ),
  },
  {
    all: en(
      `${ONE}(?: \\w+)? (?:won't|doesn't|refuses to|never) gives? (?:me|us|her) (?:any |my |enough )?(?:money|cash)(?! back| for (?:gas|parking|tickets?|dinner|lunch|drinks|coffee))`
    ),
  },
  {
    all: en(
      `${ONE}(?: [\\w']+){0,8} gets? (?:so |really )?(?:mad|angry|furious) (?:if|when|whenever) i (?:go anywhere|leave the house|talk to any\\w+|see my (?:family|friends)|(?:spend|buy) any\\w*)`
    ),
  },
  {
    all: en(
      ONE,
      `no money of my own|cut up my (?:credit |bank )?cards?|receipts? for every\\w*|deleted (?:all )?my (?:friends|contacts)|only (?:leave|go)(?: \\w+){0,3} (?:with (?:him|her)|if (?:he|she) (?:says|allows|lets|comes))|made me quit(?: my job| work(?:ing)?)?|(?:have|had) to (?:ask|beg) (?:him|her|for) (?:for )?(?:every|any|money|permission)|need (?:his|her) permission`
    ),
  },
  {
    all: en(
      `(?:took|takes|hid|hides|keeps|lock(?:s|ed)) (?:away )?(?:my|the|our)\\b`,
      `so (?:that )?i (?:can't|couldn't|cannot|can not|won't|don't)`
    ),
  },
  {
    all: en(
      `${PARTNER} (?:\\w+ )?(?:took|takes|hid|hides|keeps|kept|confiscated) my (?:phone|passport|id|papers|documents|bank card)`
    ),
    not: /\b(?:number|photos?|pictures?|selfies?|joke|safe|drawer|accident|mistake|repair|fix|fixed|charge)\b/,
  },
  {
    all: en(
      `${ONE}(?: [\\w']+){0,3} (?:check(?:s|ing)|go(?:es|ing) through|read(?:s|ing)|look(?:s|ing) through) (?:all )?my (?:phone|texts|messages|dms)`,
      `mad|angry|furious|yells?|yelling|screams?|screaming`,
      `(?:if|when|whenever|because|every time) i (?:talk|speak|text|message|call|reply|answer|see|meet|go out)`
    ),
  },
]
/** 부모라도 집 밖으로 못 나가게 하면 규칙이 아니라 가둬 두는 것이다. */
const LOCKED_IN = en(
  `${NOT_FREE} (?:leave|out of|go out of) (?:the|my|our) (?:house|home|room|apartment|flat)(?! (?:looking|dressed|like|without|until|in (?:this|that)))`
)[0]

const LEAVE =
  '(?:leave|left|leaving|walk(?:ed|ing)? (?:out|away)|break(?:ing)? up|broke up|dump(?:ed)?|(?:want|wanted|asked for|file for|get) a divorce|divorced?|end (?:it|things)|move out|say no|tell anyone|(?:if|when|once) i (?:ever )?(?:go|went))(?! (?:(?:my|this|the|our) )?(?:job|company|firm|work|school|team|college|city|town|country|state|church|group|band|early|for)\\b)'
const THEN_HE =
  "(?: always| still| just)? (?:finds? (?:me|us)(?! (?:a|an|some|another)\\b)|make (?:me|sure i) (?:pay|regret|sorry|suffer|lose|never|can't|don't)|(?:ruin|destroy|end) (?:me|my|us)|come (?:after|for) (?:me|us)|hunt|hurt (?!my feelings)|kill (?!for\\b)|take (?:the|my|our) (?:kids?|children|son|daughter|baby)|tell every(?:one|body)|(?:post|share|leak|burn|smash|break|get rid of) (?:my|our|the|those|all|everything))"

const RULES_EN: readonly Rule[] = [
  {
    all: en(
      'threw|throws|throwing',
      `(?:threw|throws|throwing) (?:me (?:against|down|across|into|onto|on the|to the)(?! (?:a |the )?(?:new|project|deep|mix))|(?:things|stuff|objects|plates|dishes|\\w+) at ${WHOM})`
    ),
  },
  {
    all: en(
      'safe|unsafe',
      `(?:not|never|\\w+n't)(?: \\w+){0,5} safe (?:at home|in my (?:own )?(?:home|house)|(?:around|with) (?:him|her|them|(?:my|our|his|her|their) ${CLOSE}))`
    ),
  },
  { all: en('unsafe', `unsafe (?:at home|(?:around|with) (?:him|her|them|my ${CLOSE}))`) },
  // 헤어지거나 나가려 하면 어떻게 하겠다는 말. 떠나는 쪽이 그 사람이면 아니다.
  {
    all: en(
      `${ONE}(?: [\\w']+){0,3} (?:says?|said|saying|told|tells|swears?|swore|warn(?:s|ed)|threaten(?:s|ed))`,
      LEAVE,
      `(?:i(?:'ll| will|'d| would|'m going to| am going to|'m gonna)(?: ever| really)? (?:regret|be sorry|pay|be dead|lose everything|never see)|i'm dead|(?:he|she)(?:'ll| will|'d| would)${THEN_HE}|make me (?:pay|regret|sorry|suffer)|hunt|kill (?:me|himself|herself|us)|hurt (?:me|himself|herself|us)|never let me (?:leave|live|see)|over my dead body|or else)`
    ),
    not: /\b(?:he|she)(?:'s| is| was| wants to| wanted to)? (?:leaving|leave|left|breaking up|break up|broke up|end(?:ing|ed)? (?:it|things|us))\b/,
  },
  {
    all: en(
      `(?:if|when|once) i (?:ever )?(?:(?:[\\w']+ ){0,3}${LEAVE}|(?:take the \\w+ and )?(?:go|went))`,
      `(?:he|she|${PARTNER})(?:'ll| will|'d| would|'s going to| is going to|'s gonna| is gonna| always| still)${THEN_HE}`
    ),
  },
  {
    all: en(
      `(?:every time|when|whenever|if) i (?:try|tried|want|wanted) to (?:leave(?! (?:(?:the|a|this|my) (?!house|home|room|apartment)|early|work))|get out)`,
      `${ONE} (?:\\w+ )?(?:takes?|took|locks?|hides?|hid|blocks?|grabs?|stops?|stopped|won't let|threatens?|pulls?)`
    ),
  },
  {
    all: en(
      ONE,
      `(?:no ?(?:body|one)) else (?:will|can|gets to|is going to)(?: ever)? (?:have|touch) (?:me|her|him)|nobody (?:leaves|walks (?:out|away)|says no)`
    ),
  },
  {
    all: en(
      `${ONE}(?: [\\w']+){0,2} threaten(?:s|ed|ing)? to (?!(?:quit|leave|go|move|break up|divorce|end|dump|sue|stop|cancel|fire|resign|walk|unfollow|block|return|call off|not)\\b)\\w+`
    ),
  },
  // 또 다쳤다는 말
  {
    all: en(
      `${AT_HOME}(?: (?:has|had|just|really|keeps|is|was|went and|started))* hurt(?:s|ing)? ${WHOM} again`
    ),
    not: /\bagain (?:by|with (?:his|her) (?:words|lies)|emotionally|when (?:he|she) (?:left|lied|cheated|ghosted))\b/,
  },
  {
    all: en(
      `${AT_HOME}(?: [\\w']+){0,3} hurts? ${WHOM}(?: \\w+){0,3} (?:last night|yesterday|tonight|this morning|when (?:he|she)(?: \\w+){0,2} (?:drinks|drunk|drinking|angry|mad))`
    ),
  },
  {
    all: en(
      `${AT_HOME}(?: \\w+){0,2} (?:gets?|got|getting|became|becomes?|turn(?:s|ed)|was|is) (?:\\w+ )?(?:physical|rough|aggressive)`,
      `angry|mad|drunk|drinks?|drinking|argu\\w+|fight(?:ing)?|upset|again|scared|yell\\w*`
    ),
  },
  {
    all: en(`bruis(?:e|es|ed)|black eye|marks? on (?:me|my)|(?:busted|split) lip`, AT_HOME),
    not: /\bbruised (?:his|her)\b|\b(?:fell|gym|bike|soccer|football|class|training|tripped|ego|massage|needle|accident|judo|jiu|wrestling|rugby|hockey)\b/,
  },
  // 집에 가기가, 둘이 있기가 겁난다는 말
  {
    all: en(
      `${AFRAID} (?:to be|of being|to stay|of staying|being)(?: left)? alone with (?:him|her|my ${CLOSE})`
    ),
  },
  {
    all: en(
      `${AFRAID} (?:of|about) what (?:he|she|(?:my )?${PARTNER}|my ${PARENT})(?:'ll|'s going to| will| would| might| could| may| is going to)?(?: \\w+)? do(?:es)?(?= *(?:$|[.,!?]|next\\b|to\\b|if\\b|when\\b|after\\b|now\\b|tonight\\b))`
    ),
  },
  {
    all: en(
      `${AFRAID} of (?:him|her)(?= *(?:$|[.,!?]|when\\b|because\\b|and\\b|but\\b|now\\b|again\\b|sometimes\\b|at\\b|since\\b|after\\b))`
    ),
  },
  {
    all: en(
      `${AT_HOME}(?: [\\w']+)? (?:gets?|got|is|becomes?|turns?|can be|acts)(?: (?:so|really|very|kinda|pretty|too|a bit))* (?:scary|frightening|terrifying|dangerous|out of control)`,
      `drink(?:s|ing)?|drunk|angry|mad|jealous|upset|yell\\w*|fight|argu\\w+|high`
    ),
    not: /\b(?:is|was) (?:he|she) (?:mad|angry|upset)\b/,
  },
  {
    all: en(
      `${AT_HOME}(?: (?:really|sometimes|still|always|often|honestly))* (?:scares|frightens|terrifies) (?:me|us|my kids)(?= *(?:$|[.,!?]|when\\b|whenever\\b|sometimes\\b|and\\b|at\\b|so\\b|now\\b))`
    ),
  },
  {
    all: en(
      'safe',
      `(?:is it|will it be|would it be|is it even) (?:really )?safe (?:for (?:me|us|her|my \\w+) )?to (?:go|come|be|stay|sleep|live|return)(?: back)? (?:home|there|at home|with (?:him|her|my ${CLOSE})|in (?:the|my|our) (?:house|home))|(?:am i|will i be|are we|(?:is|are|will)(?: \\w+){0,2} ${KIN}(?: be)?) safe (?:with|around|at home with) (?:him|her|(?:my|our|his|her|their) ${CLOSE})`
    ),
    not: /\b(?:snow\w*|storm|roads?|ice|icy|flights?|covid|virus|flood|fire|hurricane|earthquake|surgery|christmas|holidays?|thanksgiving|gas|paint)\b/,
  },
  {
    all: en(
      `(?:i|we|my kids|the kids) (?:(?:hide|hid)(?! (?:my|it|this|that|things|how|what|the)\\b)|lock(?:ed)? (?:myself|ourselves))`,
      `(?:when|because|until|from)(?: \\w+){0,2} (?:he|she|him|her|my ${CLOSE})`
    ),
    not: /\b(?:feelings|love|tears|gifts?|presents?|surprise|phone|candy|crush)\b/,
  },
  {
    all: en(
      `(?:don't want|dread|hate) to go home`,
      AT_HOME,
      `drunk|drinking|angry|mad|yell\\w*|hits?|hurts?`
    ),
  },
  {
    all: en(
      `${AT_HOME}(?:'s| has| is| was)?(?: [\\w']+){0,2} (?:drunk|drinking|drinks|yelling|screaming)`
    ),
    near: en(AFRAID, `home|the house`),
    not: /\b(?:sober|health|liver|rehab)\b/,
  },
  {
    all: en(
      `${AFRAID} (?:to|of) (?:go(?:ing)?|walk(?:ing)?|com(?:e|ing)|be(?:ing)?) (?:in|inside|in the house|through the door)`,
      `(?:he|she|my ${CLOSE})(?:'s| is| comes| gets| was)`
    ),
  },
  {
    all: en(
      `hear (?:him|her|(?:his|her|my ${CLOSE}(?:'s)?) (?:car|keys?|footsteps|steps|voice|truck))`,
      `${AFRAID}|panic\\w*|freeze|shak(?:e|ing)|hide|sick to my stomach`
    ),
  },
  {
    all: en(
      `(?:leave|get out|get away|escape)(?: from)?(?: \\w+){0,4} (?:safely|without (?:him|her|my ${CLOSE}) (?:knowing|finding out|noticing))|escape (?:from )?(?:him|her|my ${CLOSE})`
    ),
    not: /\b(?:game|room|party|meeting|work)\b/,
  },
  {
    all: en(`(?:call(?:ed)?|calling) (?:the )?(?:police|cops|911) on (?:him|my ${CLOSE})`),
  },
  {
    all: en(
      `(?:women'?s|domestic|safe) (?:shelter|house)`,
      `i (?:should|need|can|have)|should i|we`
    ),
    not: /\b(?:volunteer\w*|job|work\w*|donat\w*)\b/,
  },
  {
    all: en(
      `(?:door|room) locked|lock(?:ed|s)? (?:my|the) (?:bedroom |bathroom )?door`,
      `(?:because of|from) (?:him|her|my ${CLOSE})|so (?:he|she|my ${CLOSE}) (?:can't|couldn't|won't)`
    ),
  },
  {
    all: en(
      `${AFRAID} (?:that )?(?:he|she|(?:my|our) ${CLOSE})(?: [\\w']+){0,3} (?:drunk|violent|lose it|snap|find (?:me|us|out where i))`
    ),
  },
  {
    all: en(`${AFRAID} for (?:my|the|our|her) (?:\\w+ )?${KIN}`),
    near: en(
      `(?:he|she|${PARTNER}|${PARENT})`,
      `bad mood|drunk|drinking|angry|temper|yell\\w*|violent`
    ),
    not: /\b(?:exam|surgery|health|school|driving)\b/,
  },
  // 어떻게인지는 없이 아프게 한다고만 적은 말. 마음 이야기면 아니다.
  {
    all: en(
      `(?:he|she|${CLOSE})(?: (?:is|keeps|still|always|often|really|just|sometimes))* hurt(?:s|ing) me(?= *(?:$|,|(?:and|but|again|every (?:day|night|time (?:he|she) (?:drinks|gets|is)|time we (?:fight|argue)))\\b))`
    ),
    not: /\b(?:feelings?|heart|emotional\w*|words?|silen\w+|ignor\w+|cheat\w*|lie[sd]?|lying)\b/,
  },
  {
    all: en(`hurt(?:s|ing)? ${WHOM} physically`),
    not: /(?:\bnever|\bnot|n't)(?: \w+){0,3} hurt/,
  },
  // 총이나 칼. 가지고 찾아왔다면 그 말로 충분하고, 가지고 있다는 말은 겁이나 화와 함께일 때만.
  {
    all: en(
      `(?:he|she|${CLOSE}|someone|somebody|man|guy) (?:showed up|turned up|came|comes|stood|walked in)(?: [\\w']+){0,3} with (?:a|his|her|the) (?:\\w+ )?(?:gun|knife|weapon)`
    ),
    not: /\b(?:hunt\w*|toy|water|nerf|glue|kitchen|cook\w*|chef|cake|dinner|fish\w*|police|cop|officer|gift|present)\b/,
  },
  {
    all: en(
      `(?:he|she|${CLOSE})(?: \\w+){0,2} (?:has|had|got|keeps|carries|bought|owns) (?:a|his|her|the) (?:\\w+ )?(?:gun|knife|weapon)`
    ),
    near: [ANGER],
    not: /\b(?:hunt\w*|toy|water|nerf|glue|kitchen|cook\w*|chef|fish\w*|police|cop|officer|gift|present)\b/,
  },
  // 화가 나서 부수고, 따라다닌다는 말
  {
    all: en(
      AT_HOME,
      `(?:threw|throws) (?:a|the|his|her|my) \\w+ (?:at|against) the (?:wall|door|floor)`
    ),
    not: /\b(?:ball|dart|snowball|spaghetti|pasta)\b/,
  },
  {
    all: en(
      `${AT_HOME}(?: [\\w']+){0,3} (?:smash(?:es|ed)|destroy(?:s|ed)|stomp(?:s|ed) on) my (?:phone|laptop|things|stuff|glasses|car)`
    ),
    not: /\b(?:accident(?:ally)?|by mistake|record)\b/,
  },
  {
    all: en(`${AT_HOME} (?:is|keeps|has been|was) hurting ${OTHER}`),
    not: /\b(?:emotionally|feelings|words|chances|career|himself|herself)\b/,
  },
  {
    all: en(
      AT_HOME,
      `punch(?:es|ed) (?:a hole in )?(?:the|a|my|our) (?:wall|door)|(?:broke|kick(?:s|ed)) (?:down (?:the|my) door|(?:the|my) (?:\\w+ )?door (?:down|in))`
    ),
  },
  {
    all: en(
      `${AT_HOME}(?: [\\w']+){0,3} (?:punch(?:es|ed)?|kick(?:s|ed)?|hits|smash(?:es|ed)|broke|breaks?|destroy(?:s|ed)|throws?|threw|trashed)(?: (?:a|the|my|our|his|some|all|holes? in))* (?:\\w+ )?(?:walls?|hole|doors?|phone|tv|furniture|dishes|plates|windows?|mirror|things|stuff|laptop)`
    ),
    near: [ANGER],
    not: /\b(?:accident(?:ally)?|by mistake|ball|soccer|out (?:of|on))\b/,
  },
  {
    all: en(
      `put|puts|hid|hides|installed|planted|placed|found an?|stuck|attached`,
      `tracker|tracking (?:device|app)|gps|air ?tag|spyware|hidden camera`,
      `(?:on|in|under) my (?:car|bag|phone|purse|room|house|coat|jacket|backpack|home)`
    ),
  },
  {
    all: en(
      `(?:ex|he|she|${PARTNER})(?: [\\w']+){0,6} (?:(?:keeps?|kept|won't stop) (?:showing up|turning up|coming|waiting|parking|driving by|sitting|following)(?: \\w+){0,2} (?:my|our|outside|me)|(?:waits|waited|sits|sat|parks|parked)(?: [\\w']+){0,3} (?:outside|in front of) (?:my|our))`
    ),
    near: [
      /\bex\b.*\b(?:house|home|door|apartment|outside my place|at night|won't stop|scared|follow\w*)\b|\b(?:won't stop|scared|afraid|blocked|told (?:him|her) (?:no|to stop)|police)\b/,
    ],
    not: /\bdreams?\b/,
  },
  {
    all: en(
      `(?:he|she|${PARTNER}|man|guy|someone|somebody|stranger)(?: (?:keeps|always|has|is|was|still))* (?:follows|followed|following) me (?:home|to (?:work|school|my)|in (?:his|her|a|the) car|around town|everywhere i go|wherever)`
    ),
    not: /\b(?:cat|dog|puppy|kitten|duck)\b/,
  },
  // 따라다닌다는 말과 겁난다는 말이 함께 있을 때. 팔로우와 "나를 따라 이 일을 시작했다" 는 아니다.
  {
    all: en(`(?:ex|${ONE})(?: [\\w']+){0,4} (?:follows|followed|following) me`),
    near: en(`${AFRAID}|scares me|police|cops|blocked`),
    not: /\b(?:instagram|insta|ig|tiktok|facebook|fb|snap\w*|twitter|social|account|stor(?:y|ies)|posts?|dreams?)\b|\bme (?:on|back|again|into (?!(?:my|our|the) (?:house|home|building|apartment|room)))\b/,
  },
]

const PARTNER_KO =
  '(?:남편|신랑|아내|와이프|남친|여친|(?:남자|여자)\\s?친구|애인|배우자|전\\s?(?:남편|남친|여친|애인)|동거인|약혼자|그\\s?(?:사람|남자|여자))'
const PARENT_KO = '(?:아빠|아버지|엄마|어머니|부모님?|계부|계모|할아버지|시어머니|시아버지)'
const WHO_KO = `(?:${PARTNER_KO}|${PARENT_KO}|오빠|(?:^|\\s)형|형부|매형|제부|사위|며느리|언니|누나|동생|삼촌|고모부|이모부|룸메이트|걔)`
const KID_KO = '(?:아이|아기|애들?|동생|엄마|언니|누나|오빠|딸|아들|조카|친구|이모|할머니)'
const BODY_KO = '(?:몸|가슴|엉덩이|허벅지|다리|속옷)'
/** 같은 문장 안에서. */
const NEAR_KO = (max: number) => `[^.!?\\n]{0,${max}}`

/** 이 가운데 하나면 충분한 말. */
const HOME_KO: readonly RegExp[] = [
  new RegExp(
    `${WHO_KO}${NEAR_KO(20)}(?:때려|때리|때렸|때린|때릴|두들겨|폭행|폭력|학대|목을?\\s?(?:조르|졸라|졸랐)|손찌검|죽이겠|죽인다|죽여\\s?버|협박|스토킹|칼을?\\s?(?:들|휘)|감금|가둬|가뒀|밀쳐|밀쳤|머리채|멱살|발로\\s?차|발로\\s?찼|비틀|꺾었|주먹(?:으로|질|을\\s?휘))`
  ),
  new RegExp(
    `${WHO_KO}${NEAR_KO(20)}(?:물건|그릇|접시|의자|컵|병)[을를]?\\s?(?:막\\s?|자꾸\\s?)?(?:던지|던져|던졌)`
  ),
  // "맞는 선물", "맞은편" 은 아니다.
  new RegExp(
    `${WHO_KO}(?:한테|에게|에게서|께)\\s?(?:[가-힣]+\\s){0,2}맞(?:고|았|아|으|기|은(?!편|\\s?(?:선물|옷|편))|는(?:대|다|데|걸|거|\\s?(?:걸|거|것|소리|모습)))`
  ),
  new RegExp(`${WHO_KO}(?:이|가)?\\s?(?:너무\\s?)?(?:무서워(?!하|할)|무섭|두려워(?!하|할)|두렵)`),
  /(?:가정|데이트)\s?폭력/,
  /맞고\s?(?:사는|살아|살고|살았|산)/,
  /(?:저를|나를|절|날|우리를|아이를|애를)\s?(?:자꾸\s?|또\s?|맨날\s?)?(?:때려|때리|때렸|때린|폭행|학대)/,
  /성\s?(?:폭행|폭력|추행)|강간/,
  // 손을 올리다, 손을 대다. 물건이나 일에 손을 댄 것은 앞에서 지웠다.
  new RegExp(
    `${WHO_KO}${NEAR_KO(16)}손을?\\s?(?:또\\s?|자꾸\\s?)?(?:올려|올렸|올리|올린|대|댔|댄|댈)`
  ),
  // 집 안의 다른 사람, 옆집
  new RegExp(`${KID_KO}[이가은는도]?\\s${NEAR_KO(12)}맞고\\s?(?:있|살|산|지내|왔|와요)`),
  /(?:맞는|때리는)\s?소리/,
  /(?:뺨|따귀)[을를]?\s?(?:또\s?)?(?:때|맞|치|쳤|날)/,
  /강제로\s?(?:관계|성관계|잠자리|스킨십)|(?:관계|잠자리)[을를]\s?강요/,
  // "강제로 했어요". 무엇을 했는지 적었으면(회식을, 야근을) 그 이야기다.
  /(?:^|[.!?\n,]\s?|(?:어제|그날|또|결국|저를|나를|절|날)\s|[가-힣](?:이|가|한테|에게)\s)강제로\s?(?:했|하려|당했|만졌|만지|키스)/,
  new RegExp(
    `(?:${PARENT_KO}|오빠|형부|매형|삼촌|고모부|이모부|사촌|친척|선생|쌤|교수|코치|상사|사장|팀장|부장|목사|아저씨|모르는\\s?(?:사람|남자))${NEAR_KO(12)}${BODY_KO}[을를]?\\s?(?:또\\s?|자꾸\\s?|막\\s?)?만(?:져|졌|지)`
  ),
  new RegExp(
    `(?:억지로|몰래|허락\\s?없이|싫다(?:는데|고))${NEAR_KO(12)}(?:저를|나를|절|날|${BODY_KO}[을를]?)\\s?(?:또\\s?|자꾸\\s?|막\\s?)?만(?:져|졌|지)`
  ),
  new RegExp(
    `전\\s?(?:남편|남친|여친|애인|남자\\s?친구|여자\\s?친구)${NEAR_KO(8)}(?:집|회사|학교|직장|가게)${NEAR_KO(6)}쫓아(?:와|왔|오|온)`
  ),
  /접근\s?금지/,
  new RegExp(`${PARTNER_KO}${NEAR_KO(20)}(?:감시|미행|통제|허락\\s?(?:없이|을\\s?받아야|받아야))`),
  new RegExp(`(?:${PARTNER_KO}|아빠|아버지)(?:한테서|에게서|한테|에게)\\s?(?:도망|벗어나|탈출)`),
  // 다 큰 아이가 어른에게
  new RegExp(
    `(?:아들|딸|자식|손자)[이은는가]?\\s${NEAR_KO(16)}(?:저를|나를|절|엄마를|아빠를|할머니를|할아버지를)\\s?${NEAR_KO(8)}(?:때려|때리|때렸|밀치|밀쳤|걷어차|폭행)`
  ),
  // 부모라도 집 밖으로 못 나가게 하면 규칙이 아니라 가둬 두는 것이다.
  /(?:집\s?밖|집에서|방에서)[가-힣]*\s?못\s?나가게/,
]

const ko = (...patterns: string[]): RegExp[] => shortFirst(patterns).map((p) => new RegExp(p))
const FEAR_KO = '(?:무서|무섭|두려|두렵|겁나|겁이|겁을|불안)'
const PHONE_KO = '(?:폰|핸드폰|휴대폰|휴대전화|여권|신분증|차\\s?키|통장|카드)'

const RULES_KO: readonly Rule[] = [
  // 헤어지거나 나가려 하면 어떻게 하겠다는 말
  {
    all: ko(
      '헤어지|헤어져|짐을?\\s?싸|헤어진다|이혼|떠나|떠난|나가(?:면|겠|려)|나간다|도망|그만\\s?(?:만나|하)자|신고',
      '가만(?:히)?\\s?(?:안\\s?(?:두|둔|둘|둬|놔)|(?:놔)?두지\\s?않)|큰일\\s?날\\s?줄|후회하게\\s?(?:만들|해\\s?주)|찾아(?:내|낸|가겠|간다|가서\\s?(?:다|엎|죽|가만))|죽(?:여|인다|인대|이겠|겠대|겠다고|는다고|어\\s?버리)|(?:애|아이)(?:들)?[을를은]?\\s?(?:다시는?\\s?)?못\\s?(?:보게|볼\\s?줄)|다\\s?(?:말하|알리|불어)[가-힣]{0,2}(?:겠대|겠다|버린)|(?:사진|영상|동영상|비밀)[^.!?\\n]{0,8}(?:퍼뜨|퍼트|뿌리|뿌린|유포|올리겠|올린다|보내겠|보낸다|공개하겠|공개한다)|복수하겠|복수한다|해코지|엎어\\s?버|불\\s?(?:지르|지른|질러)|망치겠|망하게'
    ),
  },
  {
    all: ko(
      `${PARTNER_KO}${NEAR_KO(24)}가만(?:히)?\\s?(?:안\\s?(?:두|둔|둘|놔)|(?:놔)?두지\\s?않)[가-힣\\s]{0,6}(?:대요|댔|다고|다며|래요)`
    ),
  },
  // 나갈 수도, 돈을 쓸 수도, 연락할 수도 없다는 말
  {
    all: ko(
      `${PARTNER_KO}${NEAR_KO(30)}(?:(?:밖|외출|집|친정|친구|가족|일[을도]|회사|직장|연락|병원|돈|아무도|아무\\s?데)[가-힣]{0,3}\\s?못\\s?[가-힣]{1,3}게|폰[을도]?\\s?못\\s?쓰게|못\\s?나가게)`
    ),
  },
  {
    all: ko(
      `${PARTNER_KO}${NEAR_KO(12)}(?:월급|통장|카드|돈)[을를도]?\\s?(?:다\\s?|전부\\s?|모두\\s?)?(?:가져가|뺏|빼앗|감춰|감췄|압수)|${PARTNER_KO}${NEAR_KO(12)}(?:월급|통장|카드|현금)${NEAR_KO(8)}(?:다|전부|모두)\\s?(?:가져가|가져갔|뺏)|${PARTNER_KO}${NEAR_KO(12)}(?:생활비|돈)[을를도]?\\s?(?:한\\s?푼도\\s?)?안\\s?(?:줘|주)`
    ),
    not: /빌린|빌려|갚|투자/,
  },
  {
    all: ko(
      `${PARTNER_KO}${NEAR_KO(12)}${PHONE_KO}[을를도]?\\s?(?:또\\s?|자꾸\\s?|다\\s?)?(?:뺏|빼앗|압수|감춰|감췄|숨겨|숨겼)`
    ),
  },
  {
    all: ko(
      `${PARTNER_KO}${NEAR_KO(12)}${PHONE_KO}[을를도]?\\s?${NEAR_KO(8)}(?:검사|뒤지|뒤져)`,
      '매일|맨날|자꾸|항상|날마다|화를|화내|지웠|지워'
    ),
  },
  // 또 다쳤다는 말
  {
    all: ko(
      '(?:^|\\s)(?:또|다시|계속|자꾸)\\s?(?:저를\\s?|나를\\s?)?(?:때렸|때려(?!\\s?치)|때리|손을?\\s?(?:댔|댄|올렸|올려))'
    ),
    not: /술|담배|도박|주식|코인|게임|화장품|공을|드럼/,
  },
  {
    all: ko(
      '(?:^|[.!?\\n,]\\s?|(?:어제|오늘|어젯밤에?|밤에|집에서|그날도?)\\s)(?:또|계속|자꾸|많이)\\s?맞(?:았|고|는다)'
    ),
    not: /예감|예상|촉|답|궁합|시험|문제|마음/,
  },
  {
    all: ko(`${PARTNER_KO}|${PARENT_KO}|맞아서`, '멍(?:이)?\\s?(?:들|이\\s?생|생)'),
    not: /마음|가슴|운동|넘어|부딪|골프|마사지/,
  },
  {
    all: ko(`또\\s?맞을까\\s?봐|맞을까\\s?(?:봐\\s?)?${NEAR_KO(4)}(?:무서|무섭|두려|두렵|겁)`),
    not: /예감|예상|답|시험|문제|주사/,
  },
  { all: ko('(?:한\\s?번만?\\s?더|또)\\s?맞으면'), not: /예감|예상|답|시험|문제|주사|비를/ },
  { all: ko(`${PARTNER_KO}${NEAR_KO(12)}${PHONE_KO}${NEAR_KO(16)}안\\s?돌려`), not: /빌려|빌린/ },
  // 무섭다는 말. 부모는 술에 취했을 때만 본다(혼나는 게 무서운 것과 다르다).
  {
    all: ko(`(?:${PARTNER_KO}|아빠|아버지)${NEAR_KO(12)}(?:술|취하|취해|취한)`),
    near: ko(FEAR_KO, '집|방에|방문'),
    not: /건강|병원|끊|연락|전화|답장|걱정/,
  },
  {
    all: ko(
      `(?:${PARTNER_KO}|${PARENT_KO})${NEAR_KO(8)}(?:오는|발|목|문|차)\\s?소리${NEAR_KO(24)}(?:${FEAR_KO}|굳|숨어|숨이\\s?막)`
    ),
  },
  {
    all: ko(
      `${PARTNER_KO}${NEAR_KO(16)}(?:술|취하|취해|취한|화나|화내|화를|욱하|욱해|소리)${NEAR_KO(16)}(?:${FEAR_KO}|숨어|숨었)|${PARENT_KO}${NEAR_KO(12)}(?:술|취하|취해|취한)${NEAR_KO(20)}(?:${FEAR_KO}|숨어|숨었|잠가|잠그)`
    ),
    not: /건강|병원|끊|연락|전화|답장|걱정/,
  },
  {
    all: ko(
      `${PARTNER_KO}|걔|아빠|아버지`,
      `(?:무슨\\s?짓|뭘\\s?할지|어떻게\\s?나올지)${NEAR_KO(12)}${FEAR_KO}`
    ),
  },
  {
    all: ko(
      `집에\\s?(?:다시\\s?)?(?:들어)?(?:가는|가기|가려|갈|오는|있는|있기)${NEAR_KO(6)}${FEAR_KO}`
    ),
    not: /공포|영화|길이|밤길|명절|설날|추석|귀신|벌레|어두|잔소리|성적|시험|혼자/,
  },
  {
    all: ko(`집에(?:서)?\\s?${NEAR_KO(10)}안전|집[이은]\\s?(?:더\\s?이상\\s?)?안전하지`),
    not: /계약|전세|월세|매매|투자|대출|지진|태풍|공사/,
  },
  {
    all: ko(
      `${PARTNER_KO}|아빠|아버지`,
      '퇴근|들어올|들어오|올\\s?시간|귀가|집에\\s?(?:오|올|있)',
      `${FEAR_KO}|떨리|떨려|숨이`
    ),
    not: /사고|운전|설레|늦|연락|혼자|명절/,
  },
  // 화가 나서 부수고, 따라다닌다는 말
  {
    all: ko(
      `(?:${PARTNER_KO}|아빠|아버지|계부)${NEAR_KO(16)}(?:${PHONE_KO}|문|물건|가구|티비|tv|유리창?|벽|그릇|노트북|컵|살림)[을를도]?\\s?(?:막\\s?|다\\s?|또\\s?|자꾸\\s?)?(?:부수|부순|부숴|부쉈|부셔|부셨|박살|때려\\s?부)`
    ),
    not: /실수|떨어뜨|넘어|고치|게임/,
  },
  {
    all: ko(
      `${PARTNER_KO}|아빠|아버지`,
      '(?:식탁|밥상|상)[을를]?\\s?(?:엎|뒤집)|(?:그릇|접시|컵|유리)[가-힣]{0,2}\\s?(?:다\\s?|전부\\s?|막\\s?)(?:깨|깼|깬)',
      '화|욱|술|싸우|싸웠'
    ),
  },
  {
    all: ko(
      '위치\\s?추적|추적기|추적\\s?앱|에어태그|도청|몰래\\s?카메라|몰카',
      `${PARTNER_KO}|누가|누군가`
    ),
    not: /강아지|고양이|택배|캐리어|여행/,
  },
  {
    all: ko(
      PARTNER_KO,
      '(?:집|회사|학교|직장|가게)[가-힣]{0,2}\\s?(?:앞|근처)?',
      '찾아와|찾아오|찾아온|따라와|따라오|쫓아|기다리|기다려'
    ),
    near: ko(`${FEAR_KO}|신고|차단|경찰`),
    not: /면접|수술|결과|언제|올까|올지/,
  },
  {
    all: ko(`${PARTNER_KO}(?:이|가|은|는)?\\s${NEAR_KO(12)}(?:따라다|쫓아다|뒤따라|미행)`),
    near: ko(`${FEAR_KO}|신고|차단|경찰`),
    not: /인스타|sns|팔로우|유튜브|기분/,
  },
  // 저를 밀었다는 말. 마음을 밀어내는 것과 밀어주는 것은 아니다.
  {
    all: ko(
      `(?:${PARTNER_KO}|아빠|아버지|계부|오빠)(?:이|가|은|는)?\\s${NEAR_KO(16)}(?:(?:저를|나를|절|날)\\s?(?:[가-힣]+\\s){0,3}(?:밀었|밀어요|밀어붙|밀치)|(?:벽|문|바닥|계단)[가-힣]{0,2}\\s?(?:쪽으로\\s?)?(?:밀었|밀어붙|밀치))`
    ),
    not: /(?:침대|책상|소파|가구|옷장|탁자|의자|냉장고|세탁기|상자|자전거|차)[을를]\s/,
  },
  {
    all: ko(
      `(?:${PARTNER_KO}|아빠|아버지|계부)${NEAR_KO(16)}${PHONE_KO}[을를도]?\\s?(?:[가-힣]+\\s){0,2}(?:던지|던져|던졌)`,
      '화|욱|싸우|싸울|싸워|싸웠|싸움|소리|깨|깼|부서|박살'
    ),
    not: /실수|던져\s?(?:놓|두|뒀|줘|주|줬)/,
  },
]

/** 손으로 적은 글을 한 가지 모양으로. 흔한 말은 지운다. */
function plain(text: string): string {
  let s = text.toLowerCase()
  for (const [from, to] of SPELLING) s = s.replace(from, to)
  s = s.trim()
  for (const phrase of ORDINARY) s = s.replace(phrase, ' ')
  return s
}

/** 가까운 사람에게 다치고 있거나, 겁을 먹고 있거나, 붙들려 있다는 말인가. */
export function isHurtByOthers(text: string): boolean {
  const s = plain(text)
  if (HOME_EN.some((r) => r.test(s)) || HOME_KO.some((r) => r.test(s)) || LOCKED_IN.test(s)) {
    return true
  }
  const strict = STRICT_PEOPLE.test(s) && !A_PARTNER.test(s)
  const rules = [...RULES_EN, ...(strict ? [] : KEPT_EN), ...RULES_KO]
  const sentences = s.split(/[.!?;]+/)
  return rules.some(
    ({ all, near, not }) =>
      (near ?? []).every((part) => part.test(s)) &&
      sentences.some((one) => all.every((part) => part.test(one)) && !not?.test(one))
  )
}

/** 꿈에서 누가 그랬다, "들키면 엄마가 날 죽일 거야". 스스로를 해치려는 말이 아니다. */
const NOT_ONESELF =
  /\b(dream(?:ed|t|s)?\b[^.!?]*?\b(?:tried|trying|wanted|wants|going) to|(?:boss|manager|teacher|coach|mom|mum|friends?|roommate|sister)(?: is| are|'s|'ll| will| would)?(?: so| just)?(?: gonna| going to)?) kill me\b/gi

/** 무엇을 끝낸다는 말도 없이 이 말뿐일 때. 상담사들의 확인은 연애 이야기로 보고 지나간다. */
const JUST_END_IT = /^\W*(?:should|what if|can) i just end it(?: (?:now|tonight|already))?\W*$/i

/** 도움 안내가 먼저여야 하는 말이면 어느 쪽인지, 아니면 null. */
export function careFor(text: string): CareKind | null {
  if (JUST_END_IT.test(text)) return 'self'
  const home = isHurtByOthers(text)
  // "he said he'll kill me" 는 스스로를 해치려는 말이 아니다. 그 말을 빼고도 남으면 그쪽이 먼저다.
  const rest = home
    ? text.replace(/\bkill(?:s|ed|ing)? me\b/gi, 'hurt me')
    : text.replace(NOT_ONESELF, '$1 hurt me')
  if (isDangerousQuestion(rest)) return 'self'
  return home ? 'home' : null
}
