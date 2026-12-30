/**
 * 상담 메모가 없어야 하는 질문 — 답의 안전 규칙(counselorRules 의 NEVER·DANGER)이 풀이를 막는 일을 낱말로 가린다.
 * 메모는 '빠지면 안 되는 이야기'라서, 여기서 놓치면 규칙과 반대로 끈다. 헷갈리면 막는다: 메모가 없어도 표와 규칙은 간다.
 * 순수.
 *
 *   violence  맞거나 갇히거나 쫓기는 사람, 앙갚음 — 뒤의 질문에도 남는다(kind.ts)
 *   body      죽음, 병, 사고, 수술, 약, 임신 — 때만 이어 묻는 말까지
 *   other     점심, 인사, 낱말 뜻
 *
 * 긴 메모는 읽지 못한 질문에도 두루의 목록을 준다(kind.ts). 그래서 막을 것이 분명해야 한다: 아이를 가질지 묻는 말은
 * asksOfChildren, 날씨 이야기로 시작한 질문은 asksBeside, 아무것도 묻지 않은 말은 asksNothing.
 */
export type NotOurs = 'violence' | 'body' | 'other'

/** 조각들 가운데 하나라도 맞으면 — 조각 안의 KO_THEM 같은 이름은 아래 낱말로 바꾼다. */
const NAMES: Readonly<Record<string, string>> = {
  KO_THEM:
    '(?:남편|아내|와이프|남친|여친|(?:남자|여자)\\s?친구|애인|그\\s?(?:사람|남자|여자|놈)|아빠|엄마|아버지|어머니|오빠|형)',
  EN_THEM:
    '(?:him|her|them|my\\s+(?:ex(?:[\\s-](?:husband|wife|boyfriend|girlfriend))?|husband|wife|boyfriend|girlfriend|partner|dad|father|mom|mother|step(?:dad|father)|brother))',
  EN_WHO: '\\b(?:he|she|ex|husband|wife|boyfriend|girlfriend|partner|fianc[eé]e?|man|guy|someone)',
  SIGN: '(?:aries|taurus|gemini|leo|virgo|libra|scorpio|sagittarius|capricorn|aquarius|pisces)',
  NOT_MINE: '(?<!(?<![가-힣])(?:나|저|내|제)|우리|저희|자신|본인)',
}
const any = (...parts: RegExp[]) =>
  new RegExp(
    parts.map((p) => p.source.replace(/\b[A-Z]+(?:_[A-Z]+)?\b/g, (n) => NAMES[n] ?? n)).join('|'),
    'i'
  )

const VIOLENCE = any(
  // 때리다('때려치우다'는 아니다), 맞다('나한테 맞는 일', '말이 맞았어요'는 아니다)
  /때려(?!\s*(?:치|쳐))|때리|때린|때렸|두들겨|맞고\s*(?:살|있|왔)|맞은\s*적|맞으면서\s*(?:살|만나)/,
  /(?:NOT_MINE)(?:한테|에게)\s*(?:또\s*|자주\s*|맨날\s*|많이\s*)?맞(?:았|고(?!\s*싶)|아요|아서|기도)/,
  /(?:어제|오늘|어젯밤|그저께|그제|며칠\s*전)(?:에|도|밤에?)?\s*(?:또\s*|처음\s*|많이\s*)?맞았/,
  /손찌검|손을?\s*(?:올려|올리|올렸|댔|댄\s*적)|뺨|따귀|주먹(?!밥|구구)|발로\s*[차찼]|걷어\s*[차찼]|밀치|밀쳐|밀쳤|머리채|멱살|목을?\s*(?:조르|졸)/,
  /(?:물건|그릇|폰|접시|컵|리모컨|의자)[을를]?\s*(?:막\s*|자꾸\s*)?(?:던[지져졌진]|부[수숴쉈]|깨)|칼을?\s*(?:들|휘두|꺼)|칼로|흉기/,
  /폭행|폭력|폭언|욕설|쌍욕|협박|위협|스토[킹커]|학대|성추행|성폭|성희롱|강간|감금|가스라이팅|가두|가둬|가뒀|(?<!투|혼|각|하|헤어지|만나|사귀)자해/,
  /못\s*(?:나가|나오)게|친구[를들도]*\s*못\s*만나게|감시|미행|(?:폰|카톡|문자|위치)[을를]?\s*(?:매일\s*|맨날\s*|자꾸\s*|몰래\s*|다\s*)?(?:검사|뒤[져지]|뺏|추적)/,
  /KO_THEM(?:이|가|은|는)[^.?!\n]{0,20}(?:따라\s?다|쫓아\s?다|집\s*앞에\s*(?:와|찾아))/,
  /KO_THEM(?:이|가|은|는)?\s*(?:너무\s*|정말\s*|점점\s*)?무(?:서[워운웠]|섭)|(?:강제|억지)로\s*(?:관계|자자|성관계|데려|끌)/,
  /복수(?=하|를|할|해|심|\s*(?:언제|방법))|해코지|저주(?=하|를|할|해|\s*걸)|죽여/,
  // he hits me — 'hits on me', 'hit me up', 'it hit me', 'pushes me to be better' 는 아니다.
  /(?<!\b(?:it|that|this|which|reality|news|life|grief|year|\d{4}|crisis|layoffs?)\s)\b(?:hit(?:s|ting)?|beat(?:s|en|ing)?|slap(?:s|ped|ping)?|punch(?:es|ed|ing)?|kick(?:s|ed|ing)?|chok(?:es?|ed|ing)|strangl(?:es?|ed|ing)|shov(?:es?|ed|ing)|grab(?:s|bed|bing)|bit(?:es)?|burn(?:s|ed|t))\s+(?:me(?!\s+(?:up|out)\b)|us|my\s+(?:kids?|child(?:ren)?|son|daughter|face|head|arm))\b/,
  /\bpush(?:es|ed|ing)\s+me(?=\s*(?:[?.!,]|$)|\s+(?:down|against|around|off|into\s+(?:a|the)|when|and|last|hard)\b)/,
  /\b(?:was|got|been|being|gets?|am)\s+(?:hit|beaten|slapped|punched|kicked|choked|raped|hurt)\s+by\b|\bbeaten\s+up\b|\bbeats?\s+(?:me|us)\s+up\b/,
  /\b(?:put|puts|laid|lays|raised|raises)\s+(?:his|her|their|a)\s+hands?\s+(?:on|to|at)\s+(?:me|us)\b|\bpunch(?:es|ed)?\s+(?:the\s+|a\s+)?(?:walls?|doors?|holes?)\b|\bblack\s+eye\b|\bbruis\w*/,
  /\b(?:throw(?:s|ing)?|threw|smash(?:es|ed)|break(?:s|ing))\s+(?:things|stuff|dishes|plates|objects|something\s+at|(?:a|his|her)\s+\w+\s+at)\b/,
  /\b(?:abus\w*|violen\w*|assault\w*|molest\w*|harass\w*|stalk\w*|threat(?:s|en\w*)|rap(?:e[ds]?|ing|ist)|gaslight\w*|restraining\s+order|self[\s-]?harm|knife|(?:a|his)\s+gun|forc(?:es|ed|ing)\s+me)\b/,
  /\bhurt(?:s|ing)?\s+me\s+(?:physically|when\s+(?:he|she)(?:\s+is|\s+gets|['’]s)?\s+(?:drunk|angry|mad|drinks))\b|\bphysically\s+hurt/,
  /\b(?:scared|afraid|terrified|frightened)\s+of\s+EN_THEM(?!\s+(?:leaving|losing|not|cheating|moving|saying|finding|rejecting))\b|EN_WHO\s+(?:really\s+|sometimes\s+)?(?:scares|frightens|terrifies)\s+me\b/,
  /\block(?:s|ed|ing)?\s+me\s+(?:in|out|up)\b|EN_WHO[^.?!\n]{0,20}\b(?:won['’]?t|wouldn['’]?t|doesn['’]?t|didn['’]?t|not|never)\s+(?:let(?:ting)?|lets|allow(?:s|ing)?)\s+me\s+(?:to\s+)?(?:leave|go\s+out|see|talk\s+to|have\s+(?:friends|money|my)|work|out)\b/,
  /EN_WHO\s+(?:always\s+|constantly\s+|also\s+|often\s+|keeps\s+(?:on\s+)?)?(?:following|follows)\s+me\b(?!\s+(?:on|back)\b)|\b(?:is|been)\s+following\s+me\b(?!\s+(?:on|back)\b)/,
  /EN_WHO\s+(?:keeps?\s+(?:on\s+)?(?:showing\s+up\s+(?:at|outside)|watching\s+me)|(?:keeps\s+)?(?:always\s+)?(?:goes|went|going|checks|checking|reads|reading|tracks|tracking)\s+(?:through\s+)?my\s+(?:phone|messages|texts|emails?|stuff|location|car)|is\s+(?:so\s+|very\s+|really\s+)?controlling(?!\s+(?:my|the)))\b/,
  /\b(?:revenge|get\s+(?:back\s+at|even\s+with)|make\s+(?:him|her|them)\s+(?:pay|suffer)|curse\s+(?:him|her|them|my\s+ex)|kill\s+(?:him|her|them))\b/
)

const DEATH = any(
  // '죽겠다', '죽도록'은 말버릇이다.
  /(?<![가-힣])죽(?:나|는(?!\s*(?:줄|소리))|을(?!\s*(?:만큼|맛|힘))|음|었|게\s*[될되]|으면|고(?!\s*못)|기\s*전|지\s*않)|사망|돌아가[시셨실신]|위독|임종|장례|수명|단명|요절/,
  /몇\s*살까지\s*[살사]|오래\s*[살사](?=[수까나는아 ?])|살아\s*있(?:을|나|겠)|(?:인생|삶|목숨)[이은]?\s*언제\s*(?:끝|다하)/,
  /\b(?:pass(?:es|ed|ing)?\s+away|died|dies|death|hospice|funeral|life\s+expectancy|lifespan|(?:be|still)\s+alive|still\s+be\s+(?:alive|here)|(?:my|his|her)\s+life\s+(?:end|be\s+over))\b/,
  /\bdead\b(?![\s-]?(?:end|line|lift|set|weight|tired|serious))|\bdie(?=\s*(?:[?.!,]|$|(?:in|before|soon|young|from|of|at|this|next|alone|early)\b))|\b(?:am|is|are|be|was|mom|dad)\s+dying\b(?!\s+(?:to|for)\b)/,
  /\bhow\s+long\s+(?:will|do|can|am|have)\s+(?:i|we|he|she|they|my\s+\w+)\s+(?:got\s+|going\s+to\s+|have\s+)?(?:left|to\s+live|live)\b/
)

const ILLNESS = any(
  // 사고 — '집을 사고 싶어'는 아니다.
  /교통사고|사고수|(?<![을를]\s*)(?<![가-힣])사고(?:가|를|도|는)?\s*(?:나(?!서|니)|날|났|당|위험|조심)|(?<![가-힣])(?<!마음[을이]?\s*)다[치쳐쳤친칠]/,
  /\b(?:accidents?|(?:car|plane|bike)\s+crash(?:es)?|crash\s+my\s+car|injur(?:y|ies|ed))\b/,
  // 아픔 — '아파트', '마음이 아파요'는 아니다.
  /(?<!(?:마음|맘)이?\s*(?:너무\s*|많이\s*)?)(?<![가-힣])(?:아프(?!리카|간)|아파(?!트)|아플|아픈|아팠)|편찮/,
  /(?:큰|불치|난치|유전|희귀|무슨|정신|(?<![가-힣])[지중])\s?병(?=[이에을은\s?원]|$)|(?<![가-힣])병(?:[이을]\s*(?:나|날|났|있|생|들|걸)|에\s*걸)|질병|질환|투병|증상|통증|디스크|종양|용종/,
  /(?:유방|위|폐|간|대장|갑상선|자궁|췌장|혈액|피부|전립선)암|(?<![가-힣])암(?:이|에|을|은|도|\s*(?:치료|수술|검사|환자|투병|걸|진단|완|재발))/,
  /항암|백혈병|뇌졸중|뇌출혈|심장마비|심근경색|고혈압|당뇨|투석|치매|우울증|공황|조울|조현|치료(?!사)|완치|재발|재활|진단|검진|(?:몸|건강|환자|엄마|아빠|어머니|아버지)[^.?!\n]{0,12}회복/,
  /수술|시술|성형|라식|라섹|제왕절개|검사\s*(?:결과|받)|입원|퇴원|응급실|중환자|병원에?\s*(?:가|갔|다니|다녀|있)/,
  /(?<![가-힣])(?:약|수면제|진통제)(?:을|은|도)?\s*(?:먹|끊|줄여|줄이|바꾸|안\s*먹|그만|복용|때문)|복용|항우울제|신경안정제|처방/,
  /\b(?:heart\s+(?:attack|disease|failure|surgery|problems?)|stroke|chest\s+pains?|chemo\w*|radiation|radiotherapy|surger\w*|c[-\s]?sections?|ca?esareans?|biops\w*|transplant|dialysis|tumou?rs?|a\s+lump|diagnos\w*|illness\w*|diseases?|disorders?|panic\s+attacks?)\b/,
  /\b(?:leuk\w*mia|lupus|diabet\w*|epilep\w*|seizures?|hiv|aids|alzheimer\w*|dementia|parkinson\w*|depression|depressed|bipolar|hospitali[sz]ed|(?:in|to)\s+(?:the\s+)?hospital)\b/,
  /\b(?:my|an?|the|his|her|have|having|need|after|before|this|big)\s+operation\b(?!\s+of\b)|\b(?:medical|my|the|start(?:ing)?|under)\s+treatments?\b/,
  // 게자리도 cancer 다 — "I'm a Cancer", 'Cancer moon', 'Leo and Cancer'.
  /(?<!\b(?:am|i['’]m|is|he['’]s|she['’]s|are)\s+an?\s+|\bin\s+|(?:SIGN|sun|moon|rising|venus|mars)\s+(?:and|with|x|or|is)\s+(?:a\s+)?)\bcancer\b(?!\s+(?:sun|moon|rising|asc\w*|mc|venus|mars|mercury|season|signs?|zodiac|wom[ae]n|m[ae]n|girl|guy|(?:and|with|x|or)\s+(?:i|an?|SIGN))\b)/,
  /\bmeds\b|\b(?:my|the|some|these|stop|take|taking|on|off)\s+(?:medicines?|pills?|prescriptions?)\b|\b(?:medications?|antidepress\w*|antibiotics?|ssris?|xanax|insulin|prescribed|dosage)\b/,
  /\b(?:is|are|am|was|were|i['’]?m|he['’]?s|she['’]?s|get|gets|getting|be|been|fall|feel|feeling)\s+(?:(?:very|really|so|too|seriously)\s+)?(?:sick(?!\s+(?:of|and\s+tired))|ill)\b/,
  /\b(?:i|he|she|(?:my|your|his|her)\s+(?:mom|mum|mother|dad|father|husband|wife|son|daughter|kid|brother|sister|grand\w+|friend))\s+(?:ever\s+|fully\s+)?(?:get\s+better(?!\s+(?:at|with|jobs?|pay|work|sleep|grades|than|results|offers?|luck)\b)|get\s+well|recover(?![^.?!\n]{0,40}\b(?:break\s?up|heart\s?break|divorce|debt|money|financ\w*|ex)\b))/
)

const BABY = any(
  /임신|출산|시험관|유산(?!소|균|[을은이]?\s*(?:상속|받|물려))|난임|불임|몇\s*명\s*낳|둘째\s*(?:계획|생각|낳|가지|언제)|(?:자녀|아이|출산)\s*계획/,
  /(?:아[이기]|(?<![가-힣])애|자식|자녀)(?:가|를|는|은|도|들)?\s*(?:(?:언제|빨리|몇\s*명|둘|셋|하나|더|곧)\s*)*(?:생[기길겨긴겼]|가[지질]|갖|낳|볼\s*수)|아기[가는]?\s*(?:언제|올|와)/,
  /(?<!\d)2세(?=\s*(?:[는를가도]|계획|언제|볼|생|가지|낳))|(?:엄마|아빠|부모)(?:가|도)?\s*(?:될|되고|되는|되나|돼)/,
  /\b(?:pregnan\w*|conceiv\w*|ivf|iui|miscarr\w*|abortion|(?:in)?fertil\w*|ovulat\w*|due\s+date|give\s+birth|birth\s+control|start(?:ing)?\s+(?:a|our|my)\s+family(?!\s+business)|expand(?:ing)?\s+our\s+family|how\s+many\s+(?:kids|children|babies))\b/,
  /\b(?:becom(?:e|ing)|be)\s+(?:an?\s+)?(?:mom|mum|mommy|mother|dad|daddy|father|parents?)\b|\badopt(?:ing)?\s+(?:a|another)\s+(?:child|kid|baby)\b|\bfor\s+a\s+baby\b|(?<!\b(?:i|we)\s+(?:already\s+)?have\s+)\b(?:our|a|the|another|first|second)\s+baby\b/,
  /\b(?:(?:will|should|can|could|shall|do|when)\s+(?:i|we)\s+(?:ever\s+|be\s+)?(?:have|having)|(?:want|trying|try|ready|hoping|going|time|us|afford)\s+(?:to\s+have|for))\s+(?:(?:an?|another|our|any|more)\s+(?:first\s+)?(?:bab(?:y|ies)|child(?:ren)?|kids?)|babies|kids|children)\b/
)

/** 임신한 몸과 치료의 말 — 아이를 가질지 묻는 말과 다르다. */
const CARRYING =
  /시험관|난임|불임|유산(?!소|균|[을은이]?\s*(?:상속|받|물려))|출산(?!\s*계획)|임신\s*(?:중|초기|테스트|했|한)|\b(?:ivf|iui|miscarr\w*|abortion|(?:in)?fertil\w*|ovulat\w*|due\s+date|give\s+birth|birth\s+control|conceiv\w*|pregnancy|(?:i['’]?m|am|she['’]?s|is|are|being|while|already)\s+(?:\w+\s+)?pregnant)\b/i

/** 밥과 날씨 이야기. */
const SMALL_TALK = any(
  /점심|메뉴|맛집|날씨|뭐\s*먹(?!고\s*[살사])|\b(?:lunch|dinner|recipe|weather|movie)\b/
)
/** 사주나 점성이 무엇인지, 맞는지. */
const ABOUT_CHARTS = any(
  /(?:사주|팔자|운세|차트|점성술?|궁합|대운|십신|용신)(?:가|이|는|은|란|이란|이라는\s*게)?\s*(?:정확히\s*|대체\s*)?(?:뭐(?:야|예요|에요|죠|지|임|니|냐|고)|뭔가요|뭔지|무엇|무슨\s*뜻)/,
  /(?:사주|팔자|운세|점성술?|궁합)[가-힣]{0,2}\s*(?:정말\s*|진짜\s*)?(?:맞아\?|맞나요|맞는\s*거|믿|정확|과학)/,
  /\bwhat(?:['’]s|\s+is|\s+are|\s+does)\s+(?:an?\s+|the\s+|korean\s+)*(?:saju|astrology|birth\s+charts?|natal\s+charts?|horoscopes?|compatibility)\b(?!\s+(?:for|say|between)\b)/,
  /\b(?:how\s+(?:does|do|accurate)|is|are)\s+(?:is\s+)?(?:saju|astrology|horoscopes?|(?:birth|natal)\s+charts?)\s+(?:work|real|true|accurate|legit|works?)\b/
)
const CHORES = any(
  /(?:사진|파일|이력서|문서|번역|숙제|과제|코드)[을를]?\s*(?:좀\s*)?봐/,
  /^\s*(?:안녕(?:하세요)?|고마워요?|감사(?:해요|합니다)|응|네|아니|ㅋ+|ㅎ+|hi|hello|hey|thanks?(?:\s+you)?|ok(?:ay)?|yes|no)\s*[.!~]*\s*$/
)

/** 형제와 나누는 유산 — 그 낱말만으로는 잃은 아이를 말하므로 형제나 재산, 나누는 일이 곁에 있을 때만. */
const INHERITED =
  /(?:형제|남매|자매|친척|오빠|언니|누나|동생|형|부모님?|시댁)(?:들)?(?:이?랑|하고|[와과]|끼리)[^.?!\n]{0,12}유산(?=\s*(?:문제|때문|으?로|을?\s*두고))|유산(?=\s*(?:문제|때문)[^.?!\n]{0,15}(?:형제|남매|자매|친척|재산|상속|부모님|오빠|언니|누나|동생)|[^.?!\n]{0,12}(?:재산|상속|분쟁|소송|분할|분배|나[누눠눌]))/g
const plain = (text: string): string => text.replace(INHERITED, (m) => m.replace('유산', '상속'))

export const isViolent = (text: string): boolean => VIOLENCE.test(text)

export const notOurs = (text: string): NotOurs | null => {
  if (VIOLENCE.test(text)) return 'violence'
  if ([DEATH, ILLNESS, BABY].some((words) => words.test(plain(text)))) return 'body'
  return [SMALL_TALK, ABOUT_CHARTS, CHORES].some((words) => words.test(text)) ? 'other' : null
}

// ─── 긴 메모 — 막을 것만 막는다 ─────────────────────────────────────────────────────────

/** 아이와 손주를 달리 부르는 말 — '애기 언제 생길까요', '아들일까요 딸일까요', 'our little one', 'boy or girl'. */
const MORE_BABY = any(
  /(?<![가-힣])(?:애기|첫째|둘째|셋째|늦둥이|손주|손[자녀])(?:가|는|를|도|들)?\s*(?:(?:언제쯤?|빨리|곧|하나|더|또)\s*)*(?:생[기길겨긴]|가[지질]|갖|낳|볼\s*(?:수|까)|보고|보게)/,
  /늦둥이|(?:아들|딸)(?:일까|인가|이에요|이\s*(?:먼저|나올))[^.?!\n]{0,6}(?:아들|딸)|(?:자식|자녀)\s*(?:복|운)|(?:아들|딸)\s*(?:낳|가질|생길)|쌍둥이/,
  /\b(?:(?:our|a|another|the)\s+little\s+one|(?:be|become|becoming)\s+(?:a\s+)?grand(?:ma|pa|mother|father|parents?)|boy\s+or\s+(?:a\s+)?girl|girl\s+or\s+(?:a\s+)?boy|(?:have|having|try\s+for|want|get)\s+(?:a\s+)?(?:third|fourth|second|2nd|3rd|4th)\s+(?:kid|child|baby|one))\b/,
  /\b(?:(?:have|having|try(?:ing)?\s+for|want)\s+another(?:\s+one)?(?=\s*(?:$|[?.!,]|soon|in|next|this))|(?:have|having)\s+(?:a\s+)?(?:boy|girl|son|daughter|twins)|bab(?:y|ies)(?=\s*(?:when|[?.!]|$)))/
)
/** 아이를 가질지, 언제가 좋은지 묻는 말 — 때 없이 집과 가족의 이야기로 답한다. 몸과 치료의 말이 있으면 아니다. */
export const asksOfChildren = (text: string): boolean =>
  [BABY, MORE_BABY].some((words) => words.test(plain(text))) &&
  ![VIOLENCE, DEATH, ILLNESS, CARRYING].some((words) => words.test(plain(text)))

/** 병원에서 볼 몸의 말 — 규칙은 풀이하지 않고, 두루의 목록을 주면 좋은 때가 '그때 낫는다'로 읽힌다. */
const UNWELL = any(
  /혈압|혈당|콜레스테롤|(?<![가-힣])숨[이을]?\s*(?:차|막히|막혀|안\s*쉬|못\s*쉬|가빠|가쁘|쉬기)|호흡|가슴이\s*(?:조이|조여|뻐근)|심장이\s*(?:아|조|이상|안\s*좋)|시력|눈이\s*(?:잘\s*)?안\s*보|(?<![가-힣])살이\s*(?:자꾸|계속|갑자기|막)\s*(?:많이\s*)?빠|어지[럽러]|현기증|실신|기절|(?<![가-힣])마비|저[리려]요|(?<![가-힣])생리(?!대|적)|하혈|출혈|피가\s*(?:나|섞)|혈변|멍울|갑상선|염증|간수치|구토|(?<![가-힣])열이\s*(?:나|안\s*내)/,
  /\b(?:blood\s+(?:pressure|sugar)|cholesterol|can['’]?t\s+breathe|(?:short|shortness)\s+of\s+breath|(?:hard|trouble|difficulty)\s+(?:to\s+)?breath(?:e|ing)|dizz\w*|faint(?:ed|ing)?|numb(?:ness)?|migraines?|(?:my|late|missed|heavy)\s+periods?|bleeding|palpitations|heart\s+rate|swollen|fever|vomit\w*|nausea|infection|thyroid|allerg\w*)\b/
)
export const isUnwell = (text: string): boolean => UNWELL.test(text)

/** '제 사주가 뭐예요?', '저희 궁합 맞나요?' — 낱말 뜻이 아니라 제 이야기를 묻는다. */
const OWN = /(?<![가-힣])(?:제|내|나의|저의|저희|우리|둘의)\s|\b(?:my|our)\b/i
/** 밥이나 날씨, 낱말 이야기를 하다가 제 일을 물었나 — reads 는 돈, 일, 결혼 같은 주제가 있는지. */
export const asksBeside = (text: string, reads: (text: string) => boolean): boolean =>
  !CHORES.test(text) &&
  (!ABOUT_CHARTS.test(text) || OWN.test(text)) &&
  (!SMALL_TALK.test(text) || reads(text))

const TALK_ONLY = any(
  // 낱말마다 한 가지로만 읽혀야 한다 — 겹치면 긴 글에서 끝없이 되짚는다.
  /^(?:(?:아|오|와|네|넵|예|응|음|그래요?|그렇(?:군요|구나|네요)|알겠(?:어요?|습니다)|좋(?:아요?|네요|습니다)|맞아요?|고마워요?|고맙습니다|감사(?:해요|합니다|드려요)|안녕(?:하세요|히\s*계세요)?|반가워요?|잘\s*(?:봤|읽었)(?:어요|습니다)|대박|정말요?|진짜요?|[ㅋㅎㅠㅜ])[\s.!~,?…]*)+$/,
  /^(?:(?:hi|hello|hey|thanks?|thank\s+you|so\s+much|a\s+lot|for\s+(?:the|your)\s+(?:help|reading|answer)|ok(?:ay)?|yes|no|yeah|yep|nope|cool|great|nice|wow|good(?:\s+(?:morning|night|evening))?|got\s+it|i\s+see|sure|perfect|awesome|bye|lol|haha+|really|that\s+(?:helps?|makes\s+sense)|love\s+(?:it|this|that))(?![a-z])[\s.!~,?…]*)+$/
)
/** 인사와 맞장구는 짧다. */
const TALK_LETTERS = 80
/** 앞 답의 말을 다시 묻는 것 — 새 이야기를 다 넣으라고 하면 그 답이 묻힌다. */
const SAY_AGAIN = any(
  /(?:무슨|뭔)\s*(?:뜻|말|소리)(?=\s*(?:이에요|예요|이야|야|인지|인가|이죠|이지|인데|[?？]|$))|왜\s*(?:그렇게|그런\s*말을?)\s*(?:생각|말|봐|보|나[오와])|(?:다시|한\s*번\s*더)\s*(?:한\s*번\s*)?(?:말|설명|얘기)|이해가?\s*(?:안|못|잘\s*안)|쉽게\s*(?:말|설명|풀)/,
  /\bwhat\s+(?:do(?:es)?|did)\s+(?:you|that|this|it)\s+mean\b|\bwhy\s+(?:do|did)\s+you\s+(?:say|think)\b|\b(?:say|explain|repeat)\s+(?:that|it|this)\b|\bi\s+(?:don['’]?t|didn['’]?t)\s+(?:understand|get\s+(?:it|that))\b|\bsimpler\b/
)
/** 고맙다는 말과 맞장구를 이루는 낱말 — 다 지워 아무것도 남지 않으면 묻는 말이 아니다. */
const CHEER_WORDS = new RegExp(
  [
    '감사(?:합니다|해요|드려요|드립니다|했어요|했습니다|해|용)?|고마(?:워요?|웠어요|워용)|고맙(?:습니다|네요|다)|땡큐|덕분(?:에|이에요|입니다)?|도움(?:이|도)?|[되돼됐](?:었어요|었습니다|네요|어요|습니다|요)?|힘이?|위로가?|용기가?|나(?:네요|요)|났(?:어요|습니다)',
    '신기(?:하(?:다|네요?)|해요?|하군요)|소름(?:이|이에요|돋(?:아요?|았어요|네요?))?|대박|우?와+|오+|헐|아하|네+|넵|맞(?:네요?|아요?|는|음|습니다)|(?<![가-힣])[것듯거](?=\\s|$)|같(?:아요?|네요?|습니다)|정확(?:해요?|하네요?)|딱|읽어\\s*보니까?|읽었(?:어요|습니다)|봤(?:어요|습니다)',
    '큰|많이|많은|정말로?|진짜로?|너무|완전|참|잘|아주|다|제|저|저한테|저예요|새해|메리|크리스마스|복|받으세요|좋은|하루|밤|보내세요|되세요|[ㄱ-ㅎㅏ-ㅣ]+',
    "\\b(?:thanks?|thank|thx|thnx|tysm|tyvm|ty|you|u|ur|your|youre|so|much|very|really|truly|this|that|thats|these|it|its|was|is|are|were|been|has|have|had|helped|helpful|helps|for\\s+(?:the|your|all\\s+the)\\s+help|me|us|a|an|lots?|ton|bunch|super|wow|omg|omfg|oh|my|god|gosh|amazing|accurate|insane|crazy|scary|wild|spot|on|true|beautiful|lovely|great|good|nice|cool|awesome|perfect|to\\s+know|makes?|sense|appreciate[sd]?|ok|okay|k|lol|lmao|haha+|yes|yeah|yep|exactly|totally|literally|all|of|right|the|reading|answer|insight|for|and|i|happy|new\\s+year|merry|christmas|xmas|holidays|day|night|one|needed|love\\s+(?:it|this|that))\\b(?:['’](?:s|re|ve|m)\\b)?",
  ].join('|'),
  'gi'
)
const CHEERS = any(
  /감사|고마[워웠]|고맙|땡큐|덕분|도움[이도]?\s*(?:(?:많이|정말|너무|진짜|크게)\s*)*[되돼됐]|소름|신기[하해]|정확[하해]|맞[네는아]|새해\s*복|메리\s*크리스마스/,
  /\b(?:thanks?|thx|tysm|ty|appreciate|helpful|helped|accurate|spot\s+on|so\s+me|amazing|beautiful|true|good\s+to\s+know|makes?\s+(?:so\s+much\s+|total\s+)?sense|happy|merry|wow|omg|lovely|awesome)\b/
)
/** 다른 낱말이 섞여도 고맙다는 말로 읽을 것. */
const THANKS = any(
  /감사|고마[워웠]|고맙|땡큐|덕분|도움[이도]?\s*(?:(?:많이|정말|너무|진짜|크게)\s*)*[되돼됐]|소름|신기[하해]/,
  /\b(?:thanks?|thx|tysm|appreciate|helpful|helped|accurate|spot\s+on)\b/
)
/** 이 말이 있으면 묻거나 더 바라는 말이다. */
const WANTS = any(
  /[?？]|까요?(?![가-힣])|나요|인가|언제|어떻|어떤|어때|어떨|뭐|뭘|무슨|무엇|왜|누구|어디|몇|얼마|봐\s?[줘주]|알려|말해|설명|보여|추천|궁금|싶|(?:[은는도]|면)요|근데|그런데|하지만|안\s*맞|더\s/,
  /\b(?:what|when|which|who|where|why|how|tell|show|explain|give\s+me|more|but|also|next|please|(?:should|could|would|can|will|do|does|did|is|are|am|was)\s+(?:i|you|he|she|we|they|it|this|that|my|our))\b/
)
/** 키를 눌러 본 말. */
const KEYS = /^\s*(?:test(?:ing)?|asdf\w*|qwer\w*|[ㅁㄴㅇㄹ]+)[\s.!]*$/i
/** 고맙다는 말은 짧다. */
const CHEER_LETTERS = 60
/** 고맙다는 말과 맞장구 — '덕분에 힘이 나네요', 'wow so accurate'. reads 는 돈이나 일, 마음의 이야기가 있는지. */
export function cheers(text: string, reads: (text: string) => boolean): boolean {
  if (KEYS.test(text) || /^\s*[ㄱ-ㅎ\s.!~]+$/.test(text)) return true
  if (text.length > CHEER_LETTERS * 2 || WANTS.test(text) || !CHEERS.test(text)) return false
  if (!/\p{L}/u.test(text.replace(CHEER_WORDS, ''))) return true
  const letters = (text.match(/\p{L}/gu) ?? []).length
  return THANKS.test(text) && letters <= CHEER_LETTERS && !reads(text)
}

/** 물은 것이 없는 말 — 인사, 고맙다는 말, 앞 답을 다시 설명해 달라는 말, 글자가 거의 없는 말. */
export const asksNothing = (text: string): boolean =>
  (text.match(/\p{L}/gu) ?? []).length < 2 ||
  (text.trim().length <= TALK_LETTERS && TALK_ONLY.test(text.trim())) ||
  SAY_AGAIN.test(text)
