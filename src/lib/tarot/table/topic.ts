// src/lib/tarot/table/topic.ts
//
// 질문이 어떤 이야기인지 낱말로만 가른다(모델 호출 없음). 자리 이름과 되묻는 질문을 고르는 데 쓴다.
// 틀려도 큰일은 아니다 — 못 알아보면 누구에게나 맞는 'open' 으로 간다.

export type QuestionKind =
  | 'stayOrGo' // 이 회사, 계속 다닐까
  | 'choice' // 둘 중 하나 · 할까 말까
  | 'love' // 상대가 있는 사랑
  | 'single' // 상대가 없거나 누군지 알 수 없는 사랑
  | 'work'
  | 'money'
  | 'outcome' // 될까요?
  | 'open' // 지금 들어야 할 말

const WORDS = {
  love: /\b(ex|boyfriend|girlfriend|husband|wife|partner|spouse|fianc[eé]+|dat(?:e|ed|es|ing)|crush|flirt\w*|kiss\w*|into me|love[ds]?|relationships?|married|marry|marriage|divorced?|break ?up|broke up|breaking up|situationship|soulmate|reach(?:es)? out|text(?:s|ed)? me|miss(?:es)? me|together again|get back together|feelings? for me|cheat\w*)\b|연애|사랑|남자 ?친구|여자 ?친구|남친|여친|남편|아내|와이프|전남친|전여친|헤어[지졌진질]|재회|썸|짝사랑|고백|결혼|이혼|그 ?사람|그분|상대방|바람피|커플|소개팅|인연|애인|(?:나|저)를? ?좋아|[날절] ?좋아/gi,
  work: /\b(jobs?|work(?:ing|place)?(?! out)|boss|career|quit(?:ting)?|resign\w*|office|company|promot(?:ion|ed)|interview\w*|co-?workers?|colleagues?|manager|hired|fired|fire me|laid off|layoffs?|business|freelanc\w*)\b|직장|회사|이직|퇴사|취업|취직|면접|상사|동료|승진|커리어|사업|창업|일자리|업무|알바/gi,
  money:
    /\b(money|rent|bills?|debts?|afford|loans?|savings?|save (?:up|more|money)|mortgage|paychecks?|salary|(?:a|the|my|pay) raise|broke(?! (?:up|it|down|my|his|her|the|a|off))|credit cards?|budget|expenses?|cash|financ\w*|invest\w*|income)\b|돈|월세|전세|빚|대출|저축|적금|월급|연봉|카드값|생활비|재정|금전|재물|투자|수입|지출/gi,
}

/**
 * 세기 전에 지우는 말. 낱말은 같아도 뜻이 다르다: "I'd love to know" 는 사랑이 아니고,
 * "yes or no" 는 두 갈래가 아니다.
 */
const MISLEADING =
  /(?:\bwould|[’']d) love\b|\blove(?= (?:to|it|what i do|myself|this (?:job|work|place|city|town|house)|my (?:job|work|career|city|home|house))\b)|\b(?:best|good|right|due|start|launch|release|court|closing|what|which) dates?\b|,?\s*\b(?:yes or no|or not)\b/gi

const plain = (question: string) =>
  question
    .replace(/\bbusiness partners?\b/gi, 'business')
    .replace(MISLEADING, ' ')
    .trim()

/** 떠난 사람(반려동물)이나 많이 아픈 사람 이야기. "어느 쪽으로 기울어요?" 라고 되물을 자리가 아니다. */
const DEAR =
  '(?:mom|mum|mother|dad|father|parents?|grand(?:ma|pa|mother|father)|nana|husband|wife|boyfriend|girlfriend|fianc[eé]+|partner|sons?|daughters?|baby|brother|sister|aunt|uncle|cousin|friend|dog|cat|puppy|kitten)'
const DEAR_KO =
  '(?:엄마|어머[니님]|아빠|아버[지님]|부모님|할머니|할아버지|남편|아내|와이프|언니|오빠|누나|(?<![성인])형|동생|아들|딸|아이|아기|친구|이모|고모|삼촌|강아지|고양이)(?:이|가|은|는|께서|도|의)?'
/** "엄마를", "우리 강아지를": 잃거나 떠나보낸 쪽. "아빠가 직장을 잃었어요"는 아니다. */
const DEAR_KO_LOST = DEAR_KO.replace(/\(\?:이\|.*$/, '(?:을|를)')
const HEAVY = new RegExp(
  [
    `\\b(?:passed away|funeral|hospice|grie(?:f|ve|ving)|mourning|miscarr(?:iage|ied)|stillb(?:orn|irth)|chemo|dementia|life support|diagnosed with cancer)\\b`,
    // 별자리 Cancer 가 아니라 병일 때만
    `\\b(?:has|have|had|got|fighting|beat|breast|lung|colon|skin|terminal) cancer\\b(?! (?:sun|moon|rising|venus|mars|placement))`,
    `\\bdying\\b(?! (?:to|for))`,
    `\\bput (?:(?:my|our|the) (?:\\w+ )?${DEAR}|him|her|them) (?:down|to sleep)\\b`,
    `\\b(?:${DEAR}|he|she) (?:just |recently |suddenly )?(?:died\\b|passed\\b(?! (?:me|the|his|her|their|my|a|an|on|out|by|over|up|with)\\b))`,
    // 이름이 사이에 온다: "my cat Milo died"
    `\\b(?:my|our) ${DEAR} (?!almost\\b|nearly\\b|practically\\b)\\w+ (?:just |recently |suddenly )?died\\b`,
    `\\blost (?:my|our) (?:best |little |older |younger )?${DEAR}\\b`,
    // 병은 진단 이름보다 평소 말로 온다: "in the ICU", "very sick", "had a stroke"
    `\\b(?:ICU|intensive care|in a coma|alzheimer\\w*)\\b`,
    `\\bstage (?:3|4|three|four|iii|iv) (?:\\w+ )?cancer\\b`,
    `\\b(?:${DEAR}|he|she)(?:[’']s| is| was| has been| got) (?:(?:very|really|so|seriously|critically|terminally) (?:sick|ill)|ill)\\b(?! (?:of|and tired|at ease)\\b)`,
    `\\b(?:${DEAR}|he|she) (?:just |recently |suddenly )?(?:has )?(?:had|suffered) a (?:\\w+ )?(?:stroke|heart attack)\\b(?! of\\b)`,
    `\\b${DEAR}(?:[’']s)? (?:(?:is|has|had|having|needs|will|be|going|into|open|heart|brain|cancer|big|major|emergency) ){0,5}surgery\\b`,
    `돌아가[셨신시]|세상을 [떠떴]|장례|사별|유산했|하늘나라|무지개다리|안락사|투병|말기 ?암|암 (?:진단|수술|판정)|위독`,
    `하늘로 (?:갔|가셨|떠나|보냈)|별이 (?:됐|되었|되셨)|(?:강아지|고양이)별|임종|발인|빈소|부고|상을 (?:당했|치렀|치르)|숨을 거[두뒀]`,
    // "죽었어요"는 사람과 동물 이야기일 때만: 폰이 죽거나 기가 죽는 건 아니다
    `${DEAR_KO} ?(?:[가-힣0-9]+ ){0,3}(?<!(?:^|\\s)기가? )(?:죽었|죽은|죽고 (?!싶))`,
    `${DEAR_KO_LOST} ?(?:[가-힣0-9]+ ){0,3}(?:떠나보[내냈낸]|잃었|잃은|먼저 보냈)`,
    // "할머니를 보내드렸어요". "엄마를 여행 보내드렸어요"는 아니다.
    `${DEAR_KO_LOST} ?(?:(?:잘|먼저|어제|올해|작년에|재작년에|얼마 전에|지난[주달해]에|이번 [주달]에|[0-9]+월에|봄에|여름에|가을에|겨울에) ){0,2}보내 ?드[렸린]`,
    `중환자실|치매|뇌졸중|뇌출혈|심근경색|백혈병|(?:간|폐|위|대장|유방|췌장|혈액)암|암에 걸`,
    `${DEAR_KO} ?(?:요즘 |지금 |갑자기 )?(?:많이|너무|크게|몹시|심하게) ?아(?:프(?!게)|파(?!트)|픈(?=데|가|지| ?[것거])|팠)`,
    `${DEAR_KO} ?(?:큰 |심장 |다음 ?주에? |내일 )?수술(?!실)`,
  ].join('|'),
  'i'
)

/**
 * 아직 이름이 없는 병: 혹, 검사, 결과를 기다리는 중. "괜찮은 거 맞죠?"에 된다 안 된다로 답하면 카드가
 * 검사 결과를 말한 셈이 된다. 시험 결과, 목돈(lump sum), 게자리(a Cancer)는 아니다.
 */
const PART =
  '(?:lungs?|breasts?|brain|liver|kidneys?|thyroid|pancreas|ovary|ovaries|colon|neck|spine|prostate|stomach)'
const MEDICAL_TEST =
  '(?:MRI|CT|PET|CAT scan|mammograms?|colonoscopy|endoscopy|pap smear|blood ?work|blood tests?|(?:brain|bone|body|lung|heart) scans?)'
/** 결과라는 말이 없어도 알아듣는 검사. CT(코네티컷)나 pet 은 scan 이 붙을 때만. */
const TEST_DONE =
  '(?:MRI|(?:CT|PET|CAT|brain|bone|body|lung|heart) scan|mammogram|colonoscopy|endoscopy|pap smear|blood ?work|blood tests?)'
const PART_KO = '(?:가슴|유방|폐|간|위|대장|뇌|목|갑상선|자궁|난소|췌장|신장|콩팥|머리|배)'
const AWAITING = new RegExp(
  [
    `\\bbiops(?:y|ies)\\b`,
    `\\b(?:an?|another|the|this|that|my|his|her) (?:\\w+ )?lump\\b(?! (?:sum|in (?:my|his|her) throat|of)\\b)`,
    `\\blump (?:in|on|under) (?:my|his|her|their|the) (?:\\w+ )?(?:breast|neck|armpit|groin|chest|testicle)`,
    `\\btumou?rs?\\b`,
    `\\b(?:mass|spot|shadow|nodules?|growth|lesions?|cysts?|something) (?:on|in) (?:\\S+ ){1,3}${PART}\\b`,
    `\\b${MEDICAL_TEST}(?: scans?)? (?:results?|came back|showed|found)\\b`,
    `\\b(?:${DEAR}(?:[’']s)?|my|his|her) scans? (?:results?|came back|showed|found)\\b`,
    `\\b(?:had|has|having|got|getting|went (?:in )?for|(?:is|are|am|[’']m|[’']s) going (?:in )?for|waiting (?:on|for)) (?:\\S+ ){0,2}${TEST_DONE}\\b(?! (?:tech|job|interview|department|clinic)\\w*)`,
    `\\b(?:test(?:ed|ing)?|checked|checking|screened|screening) (?:\\S+ ){0,3}for (?:cancer|leukemia|lymphoma|a tumou?r)\\b`,
    `\\b(?:it[’']s|it is|could be|might be|may be|maybe|be|looks like|suspect(?:s|ed)?|rule out|ruled out|scared of) cancer\\b(?! (?:season|sun|moon|rising|energy))`,
    `조직 ?검사|정밀 ?검사|종양|멍울`,
    `(?<![가-힣])혹(?:이|을|도)? ?(?:있|생[겼기]|발견|만져|잡[혀히]|보[이인여])`,
    `${PART_KO}에 (?:뭐가|뭔가|무언가|이상한 게) ?(?:보[이인여]|있|만져|잡[혀히])`,
    `(?:건강 ?)?검진(?:에서|에|이|을)? ?(?:\\S+ )?재검(?!정)|재검(?:사)?(?:이|가|을|를)? ?(?:나왔|나와|받|하재|하자|떴)`,
    `(?:병원|피 ?검사|혈액 ?검사|초음파|내시경|MRI|CT|엠알아이|씨티|건강 ?검진|유방 ?검사|암 ?검사)(?:에서)? ?(?:검사 ?)?결과`,
    `(?:초음파|내시경|MRI|CT|엠알아이|씨티)(?:를|을|도)? ?(?:찍[었으는]|찍고|받[았으는]|받고|했)`,
    `(?<![가-힣])암(?:일까|인가|이면|이래|일 ?수|인 ?것|이 ?의심|이라고|은 ?아니|이 ?아니|일지)`,
  ].join('|'),
  'i'
)

/** 결과를 아직 모르는 병. 아는 병이나 사별이면 아니다. */
export const isAwaiting = (question: string): boolean =>
  !HEAVY.test(question) && AWAITING.test(question)

export const isHeavy = (question: string): boolean =>
  HEAVY.test(question) || AWAITING.test(question)

/** 집에서 마주치는 사람, 또는 누구인지 말하지 않은 "he". 직장이나 가게 사람이면 아니다. */
const AT_HOME =
  /\b(?:he|she|husband|wife|boyfriend|girlfriend|partner|spouse|fianc[eé]+|(?:step|grand)?(?:mom|mum|mother|dad|father|parents?|pa|ma)|(?:step)?(?:brother|sister)|uncle|aunt|room ?mate)\b|남편|아내|와이프|남자 ?친구|여자 ?친구|남친|여친|애인|동거|같이 사는|(?:새|시|친)?(?:엄마|어머[니님]|아빠|아버[지님])|장인|장모|할머니|할아버지|언니|오빠|누나|(?<![가-힣])형(?:이|은|한테)|동생|룸메/i
const ELSEWHERE =
  /\b(?:boss|manager|supervisor|co-?workers?|colleagues?|clients?|customers?|teacher|professor|coach|landlord|neighbou?rs?)\b|상사|팀장|부장|사장|동료|손님|고객|선생님|교수|집주인|이웃/i
/** 그 사람의 기분이나 성질. "화낼까 봐"처럼 한 번 걱정하는 말이 아니라 늘 있는 일을 본다. */
const TEMPER =
  /\btempers?\b|\b(?:(?:bad|foul|dark|his|her|what|those) moods?|mood swings?|(?:yell|scream|shout)(?:s|ing)|slam(?:s|ming)|blows? up|explodes?|loses it|snaps at)\b|\b(?:gets|getting|when (?:he|she)(?:[’']s| is)) (?:(?:so|really|super|very) )?(?:mad|angry)\b|욱[하해한]|성질|버럭|고함|언성|화[를가]? ?(?:내[면고서]|나면|나 ?있|낼 ?때|날 ?때)|소리를? ?(?:지르|질러)|짜증을? ?(?:내[면고서]|부[리려])|기분이? ?(?:안 ?좋|나쁘|나쁠|별로)/i
/** 그래서 몸을 사리는 말. */
const ON_GUARD =
  /\b(?:nervous|on edge|tense|scared|afraid|anxious|jumpy|eggshells|tip ?toe(?:ing)?|(?:watch|watching) (?:what i say|my words|every word)|(?:stay|staying|keep|keeping) out of (?:his|her|their) way|(?:stay|hide|sit) in my room|hold(?:ing)? my breath|brac(?:e|ing) myself|careful (?:what|how|around)|keep(?:ing)? quiet)\b|눈치|조마조마|무서|무섭|겁[이나먹]|긴장|떨[리려]|불안|숨을? ?죽|살얼음|말을? ?조심|움츠|방에서 안/i

/**
 * 집에 있는 사람의 기분이나 성질 때문에 조마조마하다는 이야기. 맞거나 위협받는 이야기는 care.ts 가 먼저
 * 알아보고 도움 화면을 연다. 여기까지 온 사람의 "말해도 될까요?"에 카드가 된다고 하면 안전한지를
 * 카드가 정한 셈이 된다. 그래서 요청에 쪽지를 붙인다. 못 알아봐도 리더의 규칙(UNEASY)은 그대로 있다.
 */
export const isUneasyAtHome = (question: string): boolean =>
  AT_HOME.test(question) &&
  !ELSEWHERE.test(question) &&
  TEMPER.test(question) &&
  ON_GUARD.test(question)

/** 떠났거나 많이 아픈 이의 이야기, 조마조마한 집 이야기에는 남에게 보여 줄 그림을 권하지 않는다. */
export const mayShare = (typed: string): boolean => !isHeavy(typed) && !isUneasyAtHome(typed)

/** 연인이라고 분명히 말하는 낱말. */
const PARTNER =
  /\b(ex|boyfriend|girlfriend|husband|wife|partner|spouse|fianc[eé]+|dating|crush|situationship|in love|into me|falling for|feelings? for)\b|남자 ?친구|여자 ?친구|남친|여친|남편|아내|와이프|애인|썸|짝사랑|고백|헤어[지졌진질]|재회/i

/** 가족 · 친구 · 반려동물. 이 이야기에 "두 분은 어떤 사이예요? 헤어졌어요" 라고 되물으면 안 된다. */
const NOT_A_PARTNER =
  /\b(mom|mum|mother|dad|father|parents?|sisters?|brothers?|siblings?|sons?|daughters?|kids?|child(?:ren)?|grand(?:ma|pa|mother|father|parents?|kids?)|aunts?|uncles?|cousins?|nieces?|nephews?|in-?laws?|family|friends?|roommates?|neighbou?rs?|landlord|teacher|professor|doctor|therapist|dogs?|cats?|pupp(?:y|ies)|kittens?|pets?|god)\b|하나님|하느님|엄마|어머니|아빠|아버지|부모님?|언니|누나|동생|아들|할머니|할아버지|이모|고모|삼촌|사촌|조카|시댁|가족|친구|이웃|집주인|선생님|교수님|강아지|고양이/i

/** 다른 낱말이 없을 때만 사랑으로 보는 약한 실마리 — "그가 나를 자를까"의 he 는 상사일 수 있다. */
const SOMEONE =
  /\b(he|she|him|her|this person|that person|about us|between us|with them|from them)\b|우리 ?사이|이 ?사람(?:이랑|하고|과|은|이)|걔(?:가|는|랑)/i

/** 사랑 질문 안에 실제 상대가 있는가. 없으면("언제 결혼할까?") "둘 사이" 같은 자리를 쓰지 않는다. */
const THE_TWO_OF_US =
  /\b(we|us|they|them|(?:my|our|this) (?:marriage|relationship|divorce)|(?:a|first|second|third|our) dates?|reach(?:es)? out|(?:text|miss|love|kiss)(?:es|ed|s)? me|cheat\w*|together again|back together|broke up|break ?up)\b|우리|그 ?사람|그분|상대방|바람피|커플|이혼|(?:나|저)를? ?좋아|[날절] ?좋아/i

const LOOKING =
  /\b(meet (?:someone|somebody|anyone|the one|my)|find (?:love|someone|somebody|a partner|the one)|still single|am i single|be single|new (?:love|relationship)|next (?:relationship|partner)|dating apps?|who(?:[’']s| is| will be) my (?:soulmate|person|future \w+))\b|(새로운|새) (?:인연|사랑|사람)|인연을? 만[나날]|언제 연애|솔로|소개팅/i
const LOVE_LIFE = /\blove life\b|연애 ?운/i

const STAY_OR_GO =
  /\b(quit(?:ting)?|resign\w*|leave|leaving|start looking|look(?:ing)? for (?:a |another )?(?:new )?(?:job|work)|(?:change|switch|new) (?:jobs?|careers?)|stay (?:in|at|with) (?:this|my|the)|should i stay)\b|이직|퇴사|그만 ?두|그만 ?둘|옮[길겨기]|더 다[닐녀]|계속 다[닐녀]/i

const EITHER_OR =
  /\bor\b|\bversus\b|\bvs\b|\bwhich (?:one|way)\b|아니면|둘 중|중에|할까 ?말까|말까/i
const SHOULD_I =
  /\b(should (?:i|we)|do i (?:take|accept|say|move|go|tell|sign)|is it (?:time|worth|smart|a good idea)|would it be (?:better|smart|wise))\b|해야 (?:할까|하나|될까|돼)|하는 게 (?:좋|맞|나)|[가-힣]도 ?(?:될까|돼요?|괜찮을까)|[할갈볼살낼줄둘]까요?\s*$/i
/** "뭘 해야 할까"는 두 갈래가 아니다. */
const WHAT_SHOULD =
  /\b(?:what|how|where|who|why|when)(?: \w+)? (?:should|do|can|could) (?:i|we)\b|(?:뭘|뭐|무엇|무얼|어떻게|언제|어디|왜).*(?:할까|해야)/i
const WILL_IT =
  /\b(will|won[’']?t|am i going to|is (?:he|she|it|this) going to|are (?:they|we) going to|do i have a chance|any chance|when (?:will|do|does|is|am))\b|될까|[올될날질을]까요?\s*[?？]?\s*$|언제/i

const count = (re: RegExp, q: string) => (q.match(re) ?? []).length

/**
 * "돈 아끼려고 언니랑 사는데 언니가 …" 의 돈은 왜 같이 사는지일 뿐, 묻는 것은 그 사람이다. 나머지에 그 사람이
 * 나오고 돈 이야기가 없을 때만 돈으로 치지 않는다. 하나라도 어긋나면 돈 질문으로 남는다.
 */
const SHARES_HOME =
  /\b(?:liv(?:e|ing)|stay(?:ing)?|mov(?:ed|ing) (?:back )?in) with\b|(?:같이|함께|얹혀|들어와|랑|하고|[과와]) ?(?:사[는니]|살[고아])/i
const TO_SAVE =
  /(?<!\b(?:how|want|need|have|trying) )\bto save (?:up|(?:some |a little )?money)\b|(?:돈|월세|방세|생활비)[을를도]? ?(?:좀 )?(?:아끼|모으)려고/gi
const THAT_PERSON = new RegExp(
  `\\b(?:he|she|they|him|her|them)\\b|룸메(?:이트)?[가는]|${DEAR_KO.replace(/\?$/, '')}`,
  'i'
)
const STILL_MONEY =
  /\b(?:sav(?:e|ing)|pay(?:s|ing)?|paid|owe[sd]?|costs?|charg(?:e|es|ing)|how much)\b|[$€£]|얼마|갚|안 모[으이일여]/i

function moneyIn(q: string): number {
  const all = count(WORDS.money, q)
  const rest = q.replace(TO_SAVE, ' ')
  if (rest === q || !SHARES_HOME.test(q) || !THAT_PERSON.test(rest)) return all
  return STILL_MONEY.test(rest) ? all : count(WORDS.money, rest)
}

/** 할지 말지, 이쪽인지 저쪽인지를 묻는가. */
export function isTwoWay(question: string): boolean {
  const q = plain(question)
  if (EITHER_OR.test(q)) return true
  // 문장마다 본다 — "옮길까? 어떻게 정하지?" 는 여전히 두 갈래다.
  return (q.match(/[^.!?？]+/g) ?? []).some((s) => SHOULD_I.test(s) && !WHAT_SHOULD.test(s))
}

/** 머물지 떠날지를 묻는가. */
export const isLeaving = (question: string): boolean =>
  /\b(?:leave|leaving|stay(?:ing)?|break(?:ing)? ?up|divorce|end (?:it|things))\b|헤어질|헤어져야|이혼|떠날/i.test(
    question
  )

/** 사랑 이야기이되, 아직 누군가를 찾고 있는가. */
export const isLooking = (question: string): boolean => LOOKING.test(question)

export function kindOf(question: string): QuestionKind {
  const q = plain(question)
  // 조마조마한 집 이야기에 "그 사람에게 바라는 건?"이나 돈을 묻지 않는다.
  if (!q || isHeavy(q) || isUneasyAtHome(q)) return 'open'
  const romance = PARTNER.test(q) || !NOT_A_PARTNER.test(q)
  const love = romance ? count(WORDS.love, q) : 0
  const work = count(WORDS.work, q)
  const money = moneyIn(q)
  const looking = LOOKING.test(q) || LOVE_LIFE.test(q)

  if (love > 0 && love >= work && love >= money) {
    const someone = PARTNER.test(q) || SOMEONE.test(q) || THE_TWO_OF_US.test(q)
    return looking || !someone ? 'single' : 'love'
  }
  if (romance && looking) return 'single'
  // "이 회사 더 다닐까, 돈은 줄어드는데" 처럼 섞이면 일이 먼저다.
  if (work > 0 && work + 1 >= money) {
    if (STAY_OR_GO.test(q)) return 'stayOrGo'
    return isTwoWay(q) ? 'choice' : 'work'
  }
  if (romance && work === 0 && money === 0 && SOMEONE.test(q)) return 'love'
  if (money > 0) return EITHER_OR.test(q) && !WILL_IT.test(q) ? 'choice' : 'money'
  if (isTwoWay(q)) return 'choice'
  if (WILL_IT.test(q)) return 'outcome'
  return 'open'
}

// ── 한 번에 두 가지를 물었을 때 ────────────────────────────────────────────────

const EN_ASKS = '(?:should|will|does|is|are|do|did|can|am|why|when|what|how|which|who)'
const JOINED = new RegExp(`^(.*?\\b${EN_ASKS}\\b.{6,}?),?\\s+and\\s+(${EN_ASKS}\\b.{6,})$`, 'i')

/** 앞말에 기대는 물음("Or should I go?" · "Is it worth it?" · "어떻게 해야 할까?"). 따로 떼면 뜻을 잃는다. */
const LEANS =
  /^(?:(?:and|but|so|then) )?(?:or\b|(?:(?:why|when|where|how|what) )?(?:is|was|will|would|could|can|does|did|should|if) (?:it|(?:this|that)(?! (?:year|month|week|summer|job|relationship|person|guy|man|woman|move|new|coming)))\b|what (?:do|should|can|would) (?:i|you|we) (?:do|think|say)\b|yes or no\b)|\b(?:it|that|this)[?？]+$|^(?:(?:그리고|근데|그럼|그러면) )?(?:아니면|아님|혹은|그게|그건|이게|이건|왜 그|어떻게 [해하]|어떡|어쩌|언제쯤|괜찮)/i

/** "Really?" · "정말?" 같은 추임새는 질문 하나로 치지 않는다. */
const isWhole = (s: string) => (/[가-힣]/.test(s) ? s.length >= 6 : s.split(' ').length >= 3)

const label = (s: string) => {
  const bare = s
    .replace(/^(?:and also|and|also|but|그리고|또|근데)\s+/i, '')
    .replace(/[?？.\s]+$/, '')
  return `${bare.charAt(0).toUpperCase()}${bare.slice(1)}?`
}

interface TwoQuestions {
  readonly asks: readonly [string, string]
  /** 질문이 아닌 문장들. 어느 쪽을 고르든 사정은 그대로 남아야 한다. */
  readonly story: readonly string[]
}

function twoIn(question: string): TwoQuestions | null {
  const asks: string[] = []
  const story: string[] = []
  let unfinished = false // 마지막 물음이 아직 혼자 설 수 없는 말뿐이다
  for (const s of question.replace(/\s+/g, ' ').match(/\S.*?[.!?？。…]+(?=\s|$)|\S.*$/g) ?? []) {
    if (!/[?？]$/.test(s)) {
      story.push(s.trim())
      continue
    }
    const leans = LEANS.test(s) || !isWhole(s)
    if (asks.length === 0) {
      asks.push(s)
      unfinished = leans
    } else if (leans || unfinished) {
      asks.push(`${asks.pop()} ${s}`)
      unfinished &&= leans
    } else {
      asks.push(s)
    }
  }
  if (asks.length < 2) {
    // 물음표 없이 "… and will he …" 로 이어 물었을 수도 있다.
    const m = JOINED.exec(asks[0] ?? story.at(-1) ?? '')
    if (!m || LEANS.test(m[2])) return null
    if (asks.length === 0) story.pop()
    asks.splice(0, 1, m[1], m[2])
  }
  const [a, b] = asks.map(label)
  return a.toLowerCase() === b.toLowerCase() ? null : { asks: [a, b], story }
}

/** 한 번에 두 가지를 물었으면 그 둘. 어느 것부터 볼지 되묻기 위한 것이라, 확실할 때만 나눈다. */
export const twoQuestionsIn = (question: string): readonly [string, string] | null =>
  twoIn(question)?.asks ?? null

/** 둘 중 고른 질문 하나와, 함께 적은 사정. */
export function justThisOne(question: string, index: 0 | 1): string {
  const two = twoIn(question)
  return two ? [...two.story, two.asks[index]].join(' ') : question
}
