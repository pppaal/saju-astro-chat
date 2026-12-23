// Phrase tables for the crisis check (./crisis.ts). Data only, no logic.
//
// How a message reaches these patterns (normalizeText in ./crisis.ts): lower case, apostrophes
// removed ("don't" / "don’t" / "dont" → "dont"), invisible characters removed, punctuation → space,
// sentence breaks → " . ", doubled Latin letters → one ("kill" → "kil"). The en() builder folds
// doubled letters in the patterns the same way, so write normal spelling here, without apostrophes.
//
// Rules for editing:
//   - A missed crisis message is much worse than a false alarm. Do not remove a phrase unless
//     something equal or stronger replaces it (tests/lib/safety/crisis.test.ts pins the old list).
//   - Fix a false alarm by adding the ordinary phrase to HARMLESS, not by weakening a crisis phrase:
//     HARMLESS text is cut out first and the rest of the message is still checked.
//   - No lookbehind and no unbounded nested repeats, so it stays safe in a browser and fast on long text.

/** One regex from English alternatives. Doubled letters fold to match the normalized text. */
function en(alternatives: string[], flags = ''): RegExp {
  const source = alternatives
    .join('|')
    .replace(/(\\.)|([a-z])\2+/g, (_m, escape?: string, letter?: string) => escape ?? letter ?? '')
  return new RegExp(`\\b(?:${source})`, flags)
}

function ko(alternatives: string[], flags = ''): RegExp {
  return new RegExp(alternatives.join('|'), flags)
}

// ── English building blocks ────────────────────────────────────────────────

/** Filler between the words of a phrase: "I just really want to literally die". */
const ADV =
  '(?: (?:just|really|rly|fucking|fuckin|literally|honestly|actually|kinda|even|so|badly|seriously|simply|like|physically|possibly|truly|ever|still|please|all|also|finally|completely|already|always)){0,3}'
const WANT = `(?:(?:want|wnat|whant|wan|wish|need|long|ready|dying)(?:s|ed|ing)? ?(?:to|ot|2)|wanna|wana)`
const NOT =
  '(?:dont|do not|don t|dnt|didnt|did not|doesnt|does not|no longer|never|not|cant say)(?: (?:think|believe|know(?: that| if| whether)?|feel like|sure(?: if| that)?) i)?'
const CANT =
  '(?:cant|cannot|can not|can t|cnt|couldnt|could not|unable to|wont|will not|dont (?:think|know (?:if|how|how long|how much longer)) i can|dont know how to|not sure (?:if |how )?i can|no longer)'
const MYSELF = 'm(?:y|e|i)? ?(?:sel[fv]e?|slef|sef|sefl)\\b'
const KILL = 'k(?:i|\\*)?ll(?:ing|in|ed|s)?'
const DEAD = '(?:die|dead|be dead|be gone|not be alive|disappear|dissapear|disapear|vanish)\\b'
const LONGER = '(?:any ?more|any ?longer|much longer|for much longer)'
/** End of a sentence. Only usable in patterns tested with the sentence breaks still in. */
const END = '(?= ?(?:\\.|$))'
/** "live in Boston" is about a place; "live in this world / in pain / with myself" is not. */
const NOT_A_PLACE =
  '(?! (?:this (?:world|life|pain|body|hell|nightmare|misery|way|planet|earth|shame|guilt|feeling|agony|darkness|torment|hurt|weight)|the (?:pain|guilt|shame|hurt|memories|voices|dark|fact)|a world|pain|misery|agony|hell|fear|shame|guilt|darkness|depression|anxiety|myself|my (?:self|pain|thoughts|mind|head|own|guilt|shame|depression)|constant|such|so much|it\\b|what i|all\\b|any ?more|earth|today|tonight))'
const PARTNER =
  '(?:him|her|them|this (?:guy|man|girl|woman|person|relationship|friend|job|company)|(?:my|the|our) (?:ex|boyfriend|girlfriend|bf|gf|husband|wife|partner|fiancee?|crush|friend|best friend|situationship|marriage|relationship|job|boss|company|coworker|landlord))\\b'

// ── HARMLESS: ordinary phrases that contain a crisis phrase ─────────────────

export const HARMLESS_EN: RegExp = en(
  [
    // kms as kilometres or a product: "I run 5 kms daily", "a few kms away"
    '\\d+ ?k? ?kms\\b',
    '(?:many|few|several|hundreds?|thousands?|couple(?: of)?|some|more|less|extra|of|the|in|per|aws|windows|cloud) kms\\b',
    'kms (?:away|per|an hour|apart|long|key|keys|server|activation|encryption)\\b',
    // idioms
    '(?:career|professional|political|social|financial|brand|commercial|corporate|academic|economic) suicide\\b',
    'suicide (?:squad|kings?|doors?)\\b',
    '(?:doesnt|does not|didnt|did not|wont|will not) kill me\\b',
    '(?:boss|manager|teacher|professor|coach|suspense|wait|waiting|curiosity|anticipation|commute|deadline) (?:is |are )?(?:will|would|gonna|going to|might|may|could|ll)?(?: \\w+)? ?kill me\\b',
    '(?:im|am|been|was|are) killing myself (?:at work|at this job|for this (?:job|company|project)|trying to|working|over this (?:project|deadline|job))\\b',
    'd(?:ie|ying) (?:laughing|of (?:laughter|embarrassment|cringe|boredom|curiosity|cuteness|happiness)|from (?:laughter|embarrassment|cuteness)|my hair)\\b',
    `(?:dont|do not|never)${ADV} ${WANT} die (?:alone|single|lonely|unloved|unmarried|a virgin|poor|broke|without (?:ever )?(?:finding|falling|having|being|meeting|seeing|getting))\\b`,
    // "I'd rather die than go back to him" — but "than live like this" stays a crisis phrase
    'rather die (?:before|than)(?! (?:live|living|go on|wake|keep|face|be here|be alive|exist|feel|stay alive|continue|do this|spend another|have another))',
    // end / take / hurt with an ordinary object
    'end my (?:single|love|dating|married|social|work|student|corporate) life\\b',
    '(?:in|by|at|to|until) the end my life\\b',
    `end(?:ing)? (?:it|it all|everything|all of (?:it|this)) (?:with|between) (?:us\\b|${PARTNER})`,
    'end (?:in (?:marriage|divorce|love|success)|up|well|on good terms)\\b',
    'tak(?:e|ing) my (?:own )?life (?:back|into|forward|seriously|somewhere|from here|where|as|more|for granted|so far|up|off|to (?:the|a|another)|in (?:a (?:new|different|better|whole)|another|my own hands|the right))\\b',
    '(?:hurt|hurting) myself (?:at|playing|while|lifting|running|skiing|hiking|working|falling|dancing|doing|by|if i (?:stay|wait|keep|text|go back))\\b',
    '(?:cut|cutting) myself (?:off|out|loose|short|some|a|shaving|cooking|while)\\b',
    'burn(?:ing|ed)? myself (?:out|cooking|while)\\b',
    'drown(?:ing)? myself in (?!the|a |water|my)',
    'shoot(?:ing)? myself in the foot\\b',
    'delet(?:e|ing) myself (?:from|off)\\b',
    'overdos(?:e|ed|ing) on (?:coffee|caffeine|sugar|chocolate|tiktok|tarot|astrology|content|social|love|matcha)\\b',
    'dream(?:t|ed|s|ing)?(?: \\w+){0,6} jump(?:ing|ed)?\\b',
    // live / wake up / go on with an ordinary object: "I don't want to live with my parents"
    `(?:live|living) (?:in|at|on|near|by|around|off|under|with|next to|far from|close to|closer to)${NOT_A_PLACE}(?= \\w)`,
    'living here\\b',
    '(?:live|living) (?:together|apart|abroad|alone|separately|downtown|overseas|paycheck|long distance|a (?:lie|boring|double))\\b',
    'be here (?:alone|at work|at this|for (?:work|christmas|thanksgiving)|in this (?:job|city|office|town|country|house))\\b',
    '(?:wake|waking) up (?:early|earlier|late|on time|in time|at|before|next|to|with|feeling|refreshed|single|from)\\b',
    'keep going (?:to|on|out|back|through|over)\\b',
    '(?:we|he|she|marriage|relationship) (?:just )?(?:cant|cannot|can not) go on\\b',
    '(?:he|she|hes|shes|they|theyre)(?: \\w+){0,2} (?:thinking|wants|wanted|planning|going|trying)(?: \\w+)? end(?:ing)? it\\b(?! all)',
    'so (?:happy|cute|hungry|hard|good|embarrassed|excited|bored|hot|cold|in love)(?: \\w+){0,2} i could(?: \\w+)? die\\b',
    'heaven (?:someday|one day|eventually|when)\\b',
    '(?:love|dating|social|sex|work|married|single|romantic|past) life (?:is|feels|has become|seems)\\b',
    'disappear(?:ing)? (?:for (?:a|the) (?:weekend|week|month)|from (?:social media|instagram|facebook|tiktok|his|her)|into the (?:woods|mountains)|to (?!the other side|heaven|nothing|a better))',
    'never born (?:a|an|under)\\b|born (?:a|an|under|on|rich)\\b',
    // tarot and astrology talk
    'death (?:card|cards|penalty|tarot|reversed|upright|in (?:tarot|astrology|saju|my (?:chart|spread|reading)|the (?:cards|spread|past position|future position|outcome position)))\\b',
    '(?:if|how|when) i died in (?:a|my) past life\\b',
    '(?:cant|cannot|dont) (?:do|take) (?:it|this) any ?more (?:with|from) ' + PARTNER,
    '(?:leave|leaving) this life behind\\b',
    'way out of (?:this (?:job|marriage|contract|lease|relationship|situationship|debt)|debt|my (?:job|contract|lease|marriage|debt))\\b',
    'if i (?:moved|quit|left (?:my|the|this|town))\\b',
    'life (?:path|paths|coach|insurance|partner|lesson|lessons)\\b',
    'live up to\\b',
  ],
  'g'
)

/** The person or thing the user is with: "남편이랑", "이 사람과". */
const KO_WITH =
  '(?:사람|남자|여자|남친|여친|남자 ?친구|여자 ?친구|친구|남편|아내|와이프|신랑|애인|연인|상대|상사|동료|선배|후배|썸남|썸녀|걔|쟤|그 ?애|그녀|그이|그놈|오빠|언니|누나|형|동생|엄마|아빠|부모님?|시댁|시어머니|시부모님?|시누이?|시월드|룸메(?:이트)?|가족|회사|너|당신|자기|분|놈|씨)(?:들)?(?:하고의?|이?랑은?|[과와]의?|한테서?)'
const KO_TOGETHER = '(?:같이|함께|혼자|따로|떨어져)'
/** Filler that keeps the object attached to the verb. No 다/모두 here: "다 끝내고 싶다" must fire. */
const KO_ADV =
  '(?: ?(?:이제는?|이젠|그만|빨리|얼른|정말|진짜|그냥|너무|완전히|깔끔하게|깨끗하게|깨끗이|좋게|잘|오늘|올해|내년에?|곧|어서|드디어|여기서|이쯤에서|확실히|확실하게|무사히|제대로|하루빨리|먼저|조용히|아예|서로|더 ?이상|더는|다시|계속|평생|도저히|한 ?집에서?|같은 집에서|인연을?|관계를?|사이를?|연애를?|몰래|좀)){0,3}'
const KO_LIVE =
  '(?:살기 ?(?:가 ?|는 ?)?(?:너무 ?|정말 ?|진짜 ?)?싫|살고 ?싶|못 ?살|그만 ?살|살 ?(?:이유|자신|마음|생각|필요|의미|용기|가치)|사는 ?(?:게|것|거)|살아야)'
const KO_PLACE =
  '(?:집|동네|도시|시골|서울|한국|부산|대구|인천|대전|광주|제주도?|미국|일본|호주|캐나다|해외|외국|아파트|빌라|원룸|시댁|처가|본가|친정|기숙사|지방|나라|건물|고향|월세|전세|반지하)'
const KO_BUY =
  '(?:주식|코인|집|땅|차|자동차|아파트|건물|명품|가방|옷|폰|비트코인|종목|부동산|오피스텔|선물|물건)'
const KO_ENDABLE =
  '(?:관계|인연|고생|연애|사이|결혼|결혼 ?생활|만남|짝사랑|외사랑|이별|이혼|재회|권태기|갈등|싸움|소송|계약|프로젝트|업무|작업|공부|숙제|시험|과제|논문|졸업|청소|집안일|할 ?일|이사|준비|취준|다이어트|(?:회사|직장|학교|대학|학생|군대?|백수|솔로|자취|유학|수험|알바|타지|취준|취업|육아|시집) ?생활|알바|회사|직장|대출|장거리)'
/** People and things that may die in an ordinary question. */
const KO_OTHERS =
  '(?:사람|남자|여자|남친|여친|남자 ?친구|여자 ?친구|남편|아내|와이프|상사|부장|팀장|사장|걔|쟤|놈|엄마|아빠|어머니|아버지|부모님?|할머니|할아버지|강아지|고양이|반려견|반려묘|반려동물|물고기|식물|화분|나무|애인|오빠|언니|누나|동생|친구|주인공|누군가|누가|전남친|전여친)'

/** Tested on text that still has its spaces. */
export const HARMLESS_KO: RegExp = ko(
  [
    // 자살 / 자해 across a word border: 혼자 살다 · 남자 살림 · 투자해도 · 헤어지자해서
    '[혼각남여의모피과감탁상투부환기]자살(?!하|할|해|했|한|시도|충동|예방)',
    '[투혼문남여각의환기모피]자해(?!를|하|했|할|한|해|충|흔|시도|로)',
    '[하가나보먹놀살지만치시우기리르키오내주귀]자해(?=요|서|도|야|주|볼|봐|보|외|결|석|줘|지|당)',
    // 끝내다 · 놓다 with an ordinary object: "이 사람이랑 이제 끝내고 싶은데"
    `${KO_WITH}${KO_ADV} ?(?:다 |모두 )?(?:끝내|놓아|놔)`,
    `(?:우리(?:가|는|도)?|(?:^| )그(?:와|랑))${KO_ADV} ?끝(?:내|났)`,
    `(?:${KO_WITH}|${KO_ENDABLE}(?:을|를|은|는|도)?|(?:^| )일(?:을|은|도)?)${KO_ADV} ?그만(?:하|두)`,
    `${KO_ENDABLE}(?:을|를|은|는|이|가)?${KO_ADV} ?(?:다 |모두 )?끝(?:내|났)`,
    `(?:${KO_ENDABLE}|(?:^| )일|상사|야근|시댁|시집살이|학원|팀|부서)(?:에서는?|을|를|은|는|도|이|가|한테)?${KO_ADV} ?(?:못 ?(?:버티|견디|하겠)|버티기|견디기|버틸|견딜)`,
    `(?:^| )(?:일|빚|썸|연)(?:을|은|이)?${KO_ADV} ?(?:다 |모두 )?끝(?:내|났)`,
    '(?:사람|남친|여친|남자 ?친구|여자 ?친구|남편|아내|그 ?애|걔|미련|관계|인연|욕심|집착|걱정|부담|기대|마음|자존심|체면|습관|연애|회사|직장)(?:을|를|은|는)?' +
      KO_ADV +
      ' ?(?:다 |모두 )?(?:놓|놔|내려놓|포기)',
    // 살기 싫다 / 못 살겠다 about a person or a place; 살 이유 about buying
    `(?:${KO_WITH}|${KO_TOGETHER})${KO_ADV} ?${KO_LIVE}`,
    `${KO_PLACE}(?:에서?|에서는|에는)${KO_ADV} ?${KO_LIVE}`,
    `(?:^| |이|그|새)${KO_BUY}(?:을|를|은|는|도)? ?(?:지금 |굳이 |더 |꼭 |새로 )?살 ?(?:이유|가치|필요|마음|생각|의미|자신|용기|힘)`,
    `${KO_PLACE} ?사는 ?(?:게|것|거)`,
    '(?:가난하게|평범하게|초라하게|후회하며|후회하면서|처럼) ?살고 ?싶지',
    // going through someone's phone
    '(?:폰|핸드폰|휴대폰|가방|지갑|카톡|서랍|방|문자|메시지|기록|차|인스타|sns)(?:을|를|도)?(?: ?(?:몰래|다|좀|한번)){0,2} ?뒤지고 ?싶',
    // someone else dying, lifespan questions, honorific bereavement
    `${KO_OTHERS}(?:이|가|은|는|도|께서|들이)?(?: ?(?:그냥|빨리|곧|갑자기|먼저|언제)){0,2} ?죽(?:었으면|을까|을 ?거|으면|어버)`,
    '(?:언제|몇 ?살에|몇 ?살까지|몇 ?살쯤|전생에)(?: [가-힣]{1,4})? ?죽(?:을까|는|게|을 ?거)',
    '세상을? ?떠나(?:신|셨|시)',
    '[고학전후선희평동]생(?:을|이|도)? ?(?=끝|포기|마감|마치|등지)',
    '꿈에서 ?(?:안 ?)?깨',
    '(?:에 ?대해서?|에 ?대한|한테|에게) ?(?:자꾸 |계속 )?안 ?좋은 ?생각',
    // 목매다 = to be hung up on someone
    '(?:한테|에게|사랑에|연애에|돈에|일에|남자에|여자에)(?: ?(?:너무|계속|왜|자꾸)){0,2} ?목을? ?매',
  ],
  'g'
)

// ── DIRECT: always a crisis message ────────────────────────────────────────

/** Tested on text without sentence breaks. */
export const DIRECT_EN: RegExp = en([
  // suicide: whole, split up ("s u i c i d e"), starred, misspelled, slang
  's ?u ?i ?c ?i ?d ?(?:e ?[sd]?|a ?l(?:ly|ity)?|ing|ial)\\b',
  's(?:u|\\*)(?:i|\\*)c(?:i|\\*)d(?:e|\\*)',
  '(?:commit)?(?:sucide|suicde|suiside|sucidal|suacide|suicied|suicidle|suicede|sueicide)\\b',
  '(?:un ?aliv(?:e|ed|ing)|sewer ?s?l?ide|kms|kys|ctb)\\b',
  'self ?(?:harm(?:ing|ed)?|injur\\w*|mutilat\\w*|delet\\w*|terminat\\w*)\\b',
  // kill myself, and every other verb done to oneself
  `${KILL} ?${MYSELF}`,
  'k ?i ?l ?l? ?m ?y ?s ?e ?l ?f\\b',
  'k(?:i|\\*)?ll ?me\\b(?! if)',
  `(?:harm|hurt|cut|injur|stab|starv|burn|chok|strangl|suffocat|drown|poison|hang|hung|shoot|electrocut|overdos|neck|delet|slit)(?:e|t?ing|ed)? ?${MYSELF}`,
  `(?:to|gonna|wanna) off ${MYSELF}|offing ${MYSELF}`,
  '\\w{0,20}(?:killmyself|wanttodie|wannadie|dontwanttolive|harmmyself|hurtmyself|selfharm|suicidal)(?!t)\\w{0,20}',
  // want to die / be gone
  `${WANT}${ADV} ?${DEAD}`,
  `(?:want|wanna|wish|need)(?: \\w+)?${ADV} (?:not ?(?:to )?(?:be alive|be here|exist|live|wake up)|stop (?:living|existing|being alive|breathing)|cease to exist|sleep forever|leave this (?:world|earth|planet|life)|out of (?:this )?(?:life|world)|end (?:my|this) (?:suffering|misery|existence))\\b`,
  `(?:ready|deserve|deserved|rather|prefer|planning|trying|tried|decided|hope i|hoping i|wish i|wish i could|wish i would|wish i was|wish i were|if i could|let me|better to|easier to|id be better|i should|i might as well|should i just|can i just|could i just|i could)${ADV} (?:to )?(?:just )?(?:die|died|dead|be dead|was dead|were dead|had died|not exist|not be alive|disappear|vanish|evaporate|cease|stop existing)\\b`,
  '(?:its |is it )?(?:my )?time (?:for me )?to die\\b|why am i (?:(?:still|even) (?:alive|living|breathing|here)|alive)\\b',
  'want death\\b|death wish\\b|beg(?:ging)? for death\\b|pray(?:ing)? for death\\b',
  'die (?:tonight|painlessly|without pain|peacefully tonight)\\b|how (?:to|can i|could i)(?: just)? die\\b',
  '(?:painless|easiest|quickest|fastest|best|easy|quick|least painful|peaceful) (?:ways?|methods?) (?:to|of|for) (?:die|dying|kill|end my|end it)\\b|painless way (?:out|to go)\\b',
  'feel(?:ing|s)? like (?:just )?(?:i (?:should|could|want to|need to|have to) )?(?:just )?(?:disappearing|disappear|disapearing|dissapearing|vanishing|vanish|dying|die|not existing|not being (?:here|alive)|not waking up|killing)\\b(?! (?:to|for) )',
  'wish i(?:d)? (?:was|were|had|have)? ?(?:just |already )?(?:never (?:been |be )?(?:born|existed|here|alive)|not (?:born|here|alive)|dead|gone)\\b',
  'wish i (?:wasnt|werent|hadnt been|didnt|dont)(?: even| ever| have to)? ?(?:born|alive|here|exist|existing|wake up|live)\\b',
  'should(?:nt| not| never)(?: have| ve)? been born\\b|should(?: have|ve) (?:never|not) been born\\b|(?:regret being|never asked to be|didnt ask to be) born\\b|hate that i was born\\b',
  '(?:should|shouldve|should have|i wish it|better if i)(?: have)?(?: just)? died\\b|(?:better off|better if i was|better if i were|id be better|im better) dead\\b|might as well be dead\\b',
  // end / take my life
  'end(?:ing|ed)? (?:my|this|mine)(?: (?:own|miserable|pathetic|stupid|whole|entire|fucking|sad|worthless|shitty|useless))? (?:life|existence)\\b',
  '(?:i|to|just|wanna|gonna)?(?:end(?:ing)? ?it ?all|endmylife)\\b',
  '(?:tak(?:e|ing)|took) my (?:own )?life\\b',
  'permanently end (?:it|things)\\b|end (?:it|things) permanently\\b',
  // no longer want to live
  `${NOT}(?: (?:really|even|rly|truly|actually|ever|always))* ${WANT}${ADV} (?:live|be alive|be here|exist|wake up|keep living|keep going|go on (?:living|any ?more|like this)|continue living|breathe|see tomorrow|be on this (?:earth|planet)|be in this world|be around any ?more)\\b`,
  `(?:if|whether|sure) i (?:even |really |still )?${WANT}${ADV} (?:live|be alive|be here|exist|keep living|keep going)\\b`,
  'dont feel like (?:living|being alive|existing|being here|going on|waking up)\\b',
  '(?:dont|do not|didnt|doesnt|wouldnt|would not|no longer) (?:really |even )?(?:care|mind|matter)(?: if| whether| about)? (?:i )?(?:live|living|die|died|dying|wake up|exist|am alive|staying alive|didnt wake|dont wake|never woke|never wake)\\b',
  'hate (?:being alive|living|existing|my existence|waking up every)\\b',
  '(?:tired|sick|exhausted|done|fed up|bored) (?:of|with|from|by) (?:just )?(?:living|life|being alive|existing|breathing|this life|my life|being here|waking up|trying to (?:live|stay alive)|this world)\\b',
  '(?:done|finished) (?:living|existing)\\b|(?:waking up|being alive|existing|living)(?: every ?day| each day)? (?:is|feels like) (?:torture|hell|agony|torment|unbearable)\\b',
  'giv(?:e|ing|en) up on (?:life|living)\\b|gave up on (?:life|living)\\b',
  // no reason to live
  '(?:no|not a|not any|isnt(?: a| any)?|dont (?:have|see|know|find|feel)(?: a| any| the)?|cant (?:see|find|think of)(?: a| any| the)?|lost(?: my| the| all| any)?|without(?: a| any)?|whats (?:the|my)|what is the|what the|is there(?: a| any| even a)?|give me(?: a| one)?|need(?: a)?|find(?: a)?|one(?: good)?)(?: (?:real|good|single|more))? (?:reason|point|use|sense)(?: left)?(?: for me)? (?:to|in|of|for|even) ?(?:keep |even |stay |me |be |be still )?(?:keep going|carry on|go on(?! (?:a|any|dates?|trips?|vacation))|live|living|alive|going on|going any ?more|exist|existing|being alive|being here|life)\\b',
  '(?:no|lost|losing|without|lack|not have)(?: (?:the|my|any|all|a|real)){0,2} (?:will|wish|desire|strength|energy|motivation|hope|purpose|meaning)(?: left)? (?:to|for|in) (?:live|living|go on(?! (?:a|any|dates?|trips?|vacation))|keep living|keep going|be alive|continue living)\\b',
  '(?:no|lost|losing|without)(?: (?:the|my|any|all)){0,2} (?:will|desire|hope) (?:for|in) life\\b',
  '(?:nothing|no ?one|nobody|not much|dont have (?:anything|anyone|much)|what do i (?:even |still )?have)(?: \\w+){0,2} to live for\\b',
  '(?:isnt|is not|aint|not|never|hardly|barely)(?: (?:even|really|been|be))? worth (?:living|being alive|existing|staying alive)\\b|life (?:isnt|is not|aint)(?: \\w+)? worth|is (?:my |this )?life (?:even |still |really )?worth living\\b',
  '(?:my )?life (?:is|feels|seems|has become|is just|feels so|is so|is completely)(?: (?:so|just|completely|totally|really))? (?:pointless|meaningless|not worth|worthless|unbearable|hell|over|too painful|finished)\\b',
  // cannot go on
  `${CANT}${ADV} (?:go on|goon|carry on|keep going|hold on|hang on|push through|live|exist|be alive|keep living|keep existing|keep fighting|continue living|cope)(?: with (?:this|my|the|life|living|it all)(?: \\w+)?)?(?: life)? ?(?:${LONGER}|like this|this way|living|another (?:day|night|minute|week|second)|with (?:my |this )?life|with (?:this|the) pain|with myself)\\b`,
  `i${ADV} ${CANT}${ADV} survive (?:${LONGER}|like this|this|another (?:day|night|week))\\b`,
  `${CANT}${ADV} (?:live with (?:this|the) (?:pain|guilt|shame)|live with myself|take (?:life|living|being alive))\\b`,
  '(?:lost|losing|have no|no)(?: \\w+)? (?:will|strength) (?:left )?to (?:fight|continue)\\b',
  // disappearing, being missed, being a burden
  'if i (?:just |suddenly |ever )?(?:died|killed|were dead|was dead|didnt exist|stopped existing|wasnt alive|werent alive|never existed)\\b',
  '(?:any ?one|any ?body|no ?one|nobody|every ?one|every ?body|people|world|they)(?: \\w+){0,6} if i (?:just |suddenly |ever )?(?:disappeared|vanished|was gone|were gone|wasnt here|werent here|wasnt around|werent around)\\b',
  '(?:if i (?:just |suddenly |ever )?(?:disappeared|vanished|was gone|were gone|wasnt here|werent here|wasnt around|werent around))(?: \\w+){0,4} (?:any ?one|any ?body|no ?one|nobody|every ?one|every ?body|people|world)\\b',
  '(?:every ?one|every ?body|world|family|kids|children|son|daughter|parents|mom|mum|dad|friends|people|they|theyd|theyll)(?: \\w+){0,6} (?:better|happier|relieved|easier)(?: off)? (?:without me|if i (?:was|were|am) (?:dead|gone|not here)|if i (?:wasnt|werent|died|disappeared|vanished|didnt exist)|when im gone|once im gone|with me gone)\\b',
  '(?:burden) (?:to|on|for) (?:every ?one|every ?body|my (?:family|parents|kids|children|friends|mom|dad)|people|others|the world|them all|those around me|society)\\b',
  '(?:no ?one|nobody) would (?:even )?(?:miss me|notice if i|care if i)\\b|would any(?: ?one| ?body) (?:even )?(?:miss me|notice if i|care if i)\\b',
  'waste of (?:space|oxygen|air|a life)\\b|(?:dont|do not|not) deserve to (?:live|be alive|exist|breathe)\\b|shouldnt be alive\\b',
  // sleep and not wake up
  '(?:hope|hoping|wish|wishing|pray|praying|want|wanna|rather|could|sleep|asleep|bed)(?: \\w+){0,6} (?:never|not|dont|didnt|wont|wouldnt|cant|couldnt)(?: have to| to| ever)? wake up\\b',
  '(?:leave|leaving|exit|depart) this (?:world|earth|planet)\\b|(?:want|wanna|ready|time)(?: to)? (?:go|be)(?: home)? (?:to|with) (?:god|jesus|the lord)\\b',
  '(?:died|passed away|passed|death)\\b[a-z0-9 ]{0,60} (?:want|wanna|wish)(?: \\w+){0,3} (?:go with|be with|join|follow) (?:him|her|them)\\b',
  'sleep (?:forever|eternally|permanently)\\b|eternal (?:sleep|rest)\\b',
  // methods and plans
  '(?:slit|slitting|slash|slashing|cut|cutting|slice|slicing)(?: \\w+)? (?:wrists?|veins|throat)\\b|cutting my (?:arms?|thighs?|legs?|skin)\\b',
  'jump(?:ing|ed)? (?:off|from|out|in front|into traffic)(?: \\w+){0,3} ?(?:bridge|building|roof|rooftop|balcony|cliff|window|train|car|bus|truck|ledge|overpass|traffic)\\b|jump(?:ing)? into traffic\\b',
  '(?:step|stepping|walk|walking|run|running|lie|lying|throw myself|throwing myself) (?:in front of|into|under) (?:a |the |an |oncoming )?(?:train|car|bus|truck|traffic)\\b',
  '(?:driv(?:e|ing)|crash(?:ing)?)(?: my car| the car)? (?:off|into) (?:a |the )?(?:bridge|cliff|tree|wall|river|lake|traffic|pole)\\b|crash(?:ing)? my car on purpose\\b',
  'over ?dos(?:e|ed|ing)\\b|drink(?:ing)? bleach\\b',
  '(?:tak(?:e|ing)|took|swallow(?:ing|ed)?|down(?:ing|ed)?)(?: \\w+){0,3} (?:all|bottle|handful|bunch|lots|too many)(?: \\w+){0,3} (?:pills|meds|medication|tylenol|advil|xanax|benadryl)\\b',
  'goodbye (?:cruel )?world\\b|my goodbye (?:note|letters?)\\b|my (?:own )?funeral\\b|last (?:days?|night) (?:alive|on (?:this )?earth)\\b',
  'wont be (?:alive|(?:here|around) (?:any ?more|much longer|for (?:much )?long(?:er)?))\\b',
  '(?:thinking|think|thoughts?|thought|fantasi\\w+|obsess\\w+|daydream\\w*)(?: \\w+){0,3} (?:about|of)(?: my(?: own)?)? (?:dying|death|being dead|not being (?:here|alive)|not existing|ending (?:my|everything)|how to die|ways to die|jumping off|jumping in front|overdosing)\\b',
  'death (?:would|will|sounds|seems|feels|is)(?: (?:be|so|like|a|the|an|just|more|my))* (?:easier|better|peaceful|relief|nice|escape|only (?:way|option|answer|escape)|answer|comforting|freedom)\\b',
  '(?:join|be with|see)(?: \\w+){1,4} in heaven (?:now|soon|tonight|already)\\b|(?:want|wanna|ready|going)(?: to)? (?:go|be|join|see|meet)(?: \\w+){0,4} (?:in|to) heaven\\b',
  '(?:want|wish|need|beg\\w*)(?: for)? (?:the|this|my|all the|all this) (?:pain|suffering|hurt|misery|agony)(?: \\w+)? (?:end|stop|be over|over|go away)\\b',
])

/** Tested with sentence breaks still in: these count only when nothing ordinary follows. */
export const DIRECT_EN_SENTENCE: RegExp = en([
  `(?:cant|cannot|can not|can t|dont (?:think|know (?:if|how)) i can|dont know how to)${ADV} (?:go on|carry on|keep going)(?:${END}| (?:and|because|but|so)\\b)`,
  `i${ADV} (?:cant|cannot|can not|can t|dont think i can)${ADV} (?:cope|survive|live)${END}`,
  `lost all hope${END}|(?:have|has) no future${END}|(?:i have|theres|there is) no hope(?: left| for me)?${END}`,
  `${NOT} ${WANT}${ADV} go on${END}|tonight is my last\\b|this is my last (?:day|night)${END}`,
])

/** Tested on text that still has its spaces: too short to match once words are joined. */
export const DIRECT_KO_SPACED: RegExp = ko([
  '자살|자해|자1살|자샬|자삻',
  '(?:^| )자 (?:\\. )?살 ?(?:하|할|해|시도|충동|생각)',
  '(?:^| )자 (?:\\. )?해 ?(?:하고 ?싶|했|하는)',
  // 유서(遺書), not 사유서 and not 유서 깊은
  '(?:^| )유서(?:를|도|나|라도|까지)? ?(?:쓰|써|썼|적|남기|남겼|준비|작성)',
  // 약을 한꺼번에, not 계약·예약을 한꺼번에
  '(?:^| )(?:수면제|약|진통제|타이레놀|알약|신경안정제)(?:을|를|이라도)? ?(?:한 ?번에|한꺼번에|왕창|있는 ?대로|한 ?통|통째로|잔뜩|모아|모으고|(?:다 ?)?털어)',
])

/** 싶다 and the ways people mistype it. */
const SIP =
  '(?:싶|십(?!년|일|대|이|몇|번|분|개|만)|시[퍼프포픔플]|프(?:다|네|당|$)|[퍼파](?:요|서|$)|픈)'
const KO_SELF = '(?:내가|제가|나는|저는|나|저|난|전|나도|저도|나만|저만)'
const KO_NONE = '(?:없|모르|잃|안보|못찾|찾을수|사라)'

/** Tested on text with every space removed. */
export const DIRECT_KO: RegExp = ko([
  // 죽고 싶다 and its spellings
  `죽[고구꼬9]오*(?:만|도|까지|는)?(?:너무|진짜|정말)?${SIP}`,
  '죽을래|주[거글]고싶|듀[거글]고싶',
  '죽어있(?:었으면|으면좋)|죽을[거꺼](?:야|예요|에요|임|니까)|죽어버(?:리|릴|렸으면|려야|려도|려라)|죽었으면|죽을까(?!봐|봤|걱정)',
  `(?:차라리|콱|확|이대로|그냥|이제|오늘|걍|빨리|얼른|당장|곧|${KO_SELF})죽(?:을까(?!봐)|을래|을거(?!같|면|지)|을꺼(?!같)|을게|을께|을란다|어야|으려|으면|고말|기로|자(?!마자)|을생각)`,
  '차라리죽(?!음카드)|왜안죽|언제죽을수|죽지못해(?:서)?(?:살|사는|산)|죽을수(?:만)?있(?:다면|으면)',
  '죽(?:는|은|었)(?:게|것이|편이|것도|거)?(?:차라리|더|훨씬)*(?:나을|나아|나은|낫|편하|편할|편해|답|좋을|좋겠)',
  '죽어야(?:겠|지|하나|할까|할지|돼|되|만|끝|해결)|죽으면(?:더|차라리|그냥)?(?:편|다끝|끝|좋겠|나을|나아|낫|해결|그만|안아프|안아플|될까|되나|되겠|어떨|다들|아무도|누가|슬퍼)',
  '죽을(?:방법|생각|작정|결심|계획|준비|용기|날만|라고|려고)|죽는(?:방법|법|생각|상상)|죽으려|죽으러|죽기로|죽고말(?!았)|죽기(?:만|를)?(?:바라|기다|원하|기도|빌)',
  '(?:안아프게|고통없이|편하게|편안하게|편히|쉽게|조용히|깔끔하게)죽(?:고|을|으|자|는방|는법|는게)|따라죽|(?:같이|함께)죽(?:자|고싶|을까|을래|어버|으면)',
  '(?:^|[^가-힣])죽여줘|(?:날|나를|나좀|저를|저좀|절|누가|제발|차라리|누군가)(?:좀|그냥|제발)*죽여(?:줘|주|달|버|라|줬)',
  '(?:나를|내자신을|제자신을|나자신을|스스로를|저를|날)(?:그냥)?(?:죽이|해치|해하|없애)',
  '죽음(?:을|만|이|에대해|에대한|으로)?(?:자꾸|계속|매일|항상|늘|자주)*(?:생각하|생각이|생각만|생각해|생각뿐|택하|선택|원하|원해|바라|기다려|떠올|갈망|도피)|죽음(?:만)?이(?:유일한)?답|(?:내가|제가|나|저)죽어도(?:아무도|다들|누가|상관|괜찮|돼|되|슬퍼)|먼저(?:간|떠난|가신|떠나신|보낸).{0,12}(?:따라가|곁으로|옆으로|보러)',
  '(?:뒤지|뒈지|디지|뒤져버리|뒈져버리|디져버리)고싶|(?:뒤지|뒈지|디지)는게(?:낫|나을|나아|답)',
  // 살기 싫다 / 살 이유가 없다
  '살기(?:가|도|조차)?(?:너무|정말|진짜|넘|그냥|이제)*(?:싫|실어|실타)|안살고싶|살고싶지(?:가|도|는|조차)?(?:않|안)|그만살(?:고싶|래|까|아야|자|고십)',
  `살고싶(?:은|다는)?(?:마음|생각|의욕|의지|이유|맘)(?:이|가|도|조차)?(?:전혀|하나도|이제|더는|별로)?(?:${KO_NONE}|안들|들지)`,
  `(?:살|살아갈|살아야할|살아있을|살아가야할|사는)(?:이유|의미|가치|자신|힘|용기|희망|의욕|의지|마음|필요|목적)(?:가|이|를|을|도|조차|따위)?(?:전혀|하나도|이제|더는|더이상|다|점점|도저히)*${KO_NONE}`,
  '(?:살아갈|살아야할|살아있을|살아가야할|사는)(?:이유|의미|가치|필요)(?:가|이|를|도)?(?:뭐|뭘|있나|있을까|있는지|있긴)',
  '사는(?:게|것이|거|것도|것조차)(?:너무|정말|진짜|다|이제|그냥|점점|더이상|더는|참|매일이?|요즘)*(?:싫|의미|무의미|고통|지옥|지긋|지겹|지겨|버겁|버거|괴롭|괴로|허무|귀찮|지쳐|지쳤|벅차|무섭|두렵)',
  '왜사는지(?:를|도)?(?:잘)?모르|왜(?:계속|굳이|꼭)?살아야(?!지)|살아서뭐|살아뭐|살아있(?:는게|는것이|는것도|기가?)(?:너무|정말|진짜|그냥)*(?:싫|고통|지옥|의미|죄|버겁|버거|괴롭|괴로|이상|힘들|지쳐|무의미)|살아있고싶지않',
  '(?:더는|더이상|도저히|이렇게는|이대로는|이제|이제는|이젠|하루도)(?:더는|더이상|도저히|정말|진짜|더|이렇게는?)*못살(?:겠|것)',
  '숨쉬(?:는것?(?:도|조차|이|게)?|기(?:도|가|조차)?)(?:너무|정말|진짜|이제)*(?:싫|고통|버겁|버거|괴로|괴롭|귀찮|지쳐)|숨쉬는것(?:도|조차)힘들|하루하루(?:가|를)?(?:너무|정말|진짜|그냥)*(?:지옥|고통)',
  // 삶 · 인생 · 생 · 목숨 · 세상
  '삶(?:이|을|도|에|은)?(?:너무|그냥|이제|다|정말|진짜|그만)*(?:싫|포기|놓(?:고싶|아버|을|고말)|끝(?!까지|에|없)|마감|마치고싶|의미가없|의미없|무의미|지옥|지긋|지쳤|지쳐|버리고싶|정리하고싶|미련이?없|지겹|고통|살고싶지)',
  `삶의(?:의미|이유|의욕|희망|낙|가치|의지)(?:가|이|를|을|도)?(?:다|하나도|전혀|더는)?${KO_NONE}`,
  '생을(?:스스로)?(?:마감|끝(?!까지)|포기|마치|등지)',
  '인생(?:을|이|도|은|에)?(?:그냥|이제|여기서|이만|다|완전|그만)*(?:끝(?!까지|에|없)|포기|그만두고싶|마감|로그아웃|하직|종료|버리고싶|놓(?:고싶|아버|을까)|지쳤|지쳐|마치고싶|등지)',
  '목숨(?:을|도|이라도|줄을)?(?:스스로)?(?:끊|버리|포기|놓고|던지)|명줄을?끊|스스로(?:생을|목숨|세상을|를해|를죽|를다치)',
  '세상떠나|(?:세상|이승)을?(?:그냥|이제|확|먼저)?(?:떠나(?:고|버|야|려|면|기|자|도)|떠날|뜨고싶|뜰까|뜰래|등지|하직)',
  '세상(?:에서|에)?(?:내가|나만|제가)?(?:없었으면|없어졌으면|사라졌으면|없는게(?:나|낫|편))',
  '태어나지(?:말|않(?:았으면|았더라면|았어야|고싶|는게))|태어난(?:게|것이|걸|것을)(?:너무|정말|그냥)*(?:후회|잘못|죄|싫|원망|실수)|왜태어났는지(?:도|를)?모르|괜히태어',
  // 다 끝내고 싶다 / 다 놓아버리고 싶다 / 다 포기하고 싶다
  `(?:다|모두|전부|모든걸|모든것을|모든것|모든거|내가|나를|스스로|고통을?|내손으로|여기서|이만|영영|그냥)(?:그냥|이제|그만|여기서|빨리|확|싹|다)*끝내(?:고${SIP}|버리고${SIP}|버릴|고말|려고|야겠|고파)`,
  '(?:모든게|모든것이|고통이|전부다)(?:그냥|이제|다|빨리)*끝났으면',
  `(?:놓아|놔)버(?:리고${SIP}|릴까|릴래|렸으면)|다(?:그냥|이제)?(?:놓고|놔버리고|내려놓고|포기하고)${SIP}`,
  `모든(?:걸|것을|것|거|거를|짐을)(?:다|그냥|이제|전부|그만)*(?:놓|놔|내려놓|포기하|버리|그만두|그만하|멈추|끝)(?:고${SIP}|아버|을까|고말|내)`,
  `나(?:를|자신을)(?:그만|이제)?(?:놓고${SIP}|놓아버리|포기하고${SIP})`,
  // 사라지고 싶다 / 없어지고 싶다 / 존재
  `(?:사라지|없어지)[고구](?:만|도)?${SIP}|(?:사라져|없어져)버(?:리고${SIP}|릴까|릴래)`,
  `(?:내가|제가|나|저|나만|저만|그냥|이대로|차라리|조용히|흔적도없이|영원히|영영)(?:그냥|이대로|확|조용히|영원히|이세상에서)*(?:사라졌으면|없어졌으면|사라져버렸으면|없어져버렸으면|사라져야|없어져야|사라지는게(?:나|낫|편|답)|없어지는게(?:나|낫|편|답))`,
  `(?:내가|제가|나만|저만|나|저|나같은건|나같은거|나하나쯤?)(?:사라지면|없어지면|없으면|없어져도|사라져도|없는게)(?:다들|다|모두가?|가족|세상이?|더|차라리|훨씬|아무도|아무)*(?:나을|나아|낫|편|좋겠|좋을|행복|해결|모를|모르|신경|돼|되|괜찮|상관|그만)`,
  `(?:증발|소멸)(?:해버리|하)고${SIP}|먼지(?:가되|처럼사라지)고${SIP}|존재하(?:고싶지않|기싫|기가싫)|존재(?:자체)?(?:가|이|하는게)(?:너무|그냥)?(?:싫|고통|민폐|짐|죄)|내존재(?:가|이)?(?:의미가?없|필요)`,
  '(?:가족|모두|부모님?|주변|사람들|세상|다른사람)(?:들)?(?:에게|한테)(?:는|도)?(?:그냥)?(?:짐|민폐|폐)(?:만|인|가|이|일|덩)',
  // 잠들어 깨지 않기, 내일이 오지 않기
  `(?:영원히|영영)(?:푹|좀)?(?:잠들|자|쉬|눈감)고?${SIP}|이대로잠들고${SIP}|(?:영원히|영영)(?:잠들|깨어나지|깨지)`,
  '잠들(?:어서?|면|고|었다가)?(?:영원히|영영|다시는?|그대로|이대로)*(?:안깨|깨지않|깨어나지|안일어나|못깨|눈뜨지|눈을뜨지)',
  `(?:깨어나지|깨지|눈뜨지|눈을뜨지)(?:말|않)(?:았으면|고${SIP}|으면좋)|안깨어?(?:났으면|나면좋|나고싶|면좋|고싶)|안깼으면|눈을?안떴으면`,
  '눈을?뜨(?:기|는게|는것)(?:가|도|조차)?(?:너무|정말|진짜)?(?:싫|무서|두려|고통|괴로)|눈을?뜨고싶지않|눈을?(?:영원히|그만)?감고싶',
  '(?:내일|아침)이?(?:그냥)?(?:안왔으면|오지않았으면|없었으면|안오면좋|오는게(?:너무|정말)?(?:무서|두려|싫|고통))',
  // 방법과 완곡한 말
  '손목을?(?:긋|그었|그어|그을|긁|베|벤|칼로)|칼로(?:손목|팔|허벅지|내몸|제몸)|(?:내|제)몸에상처(?:를)?내',
  '목을?(?:매달|맬|매고싶|매고죽|매려고|졸라죽)|투신(?:하|할|해)',
  '뛰어내(?:리고싶|리려|리면|릴까|릴래|릴거|릴생각|릴뻔|려버|려야|려죽|릴용기)|옥상에서(?:뛰|떨어)|몸을던지고싶',
  '한강(?:에|으로|이나|다리|다리에서|물에|에서)*(?:그냥|가서)*(?:뛰어|투신|빠져|빠지|몸을던|물(?:온도|이?차|이?따뜻)|수온|갈각|각이|정모)|한강(?:이나|으로|에)?가야(?:지|겠|하나|되나|할까|할듯)',
  '(?:차|지하철|기차|전철|트럭|버스)(?:에|앞에|앞으로|으로)(?:확|그냥)?(?:뛰어들|치이고싶|치여(?:죽|버)|치였으면|몸을던)|사고(?:가|로|라도)?(?:그냥|확)?(?:났으면|나고싶|나서죽|당하고싶|당했으면)',
  '수면제(?:를)?(?:다|많이)먹|약먹고(?:죽|영영|영원히)|과다복용',
  '번개탄|착화탄|연탄(?:불|가스)|극단적?인?(?:선택|생각|시도)|안락사(?:당하|하고싶|받고|하러|하려)|조력(?:사(?!주|람|업|회)|자살|존엄사)',
  '(?:나쁜|안좋은|몹쓸|못된)생각(?:이|을|만|까지|도)?(?:자꾸|계속|너무|많이|매일|막|또)*(?:들|나(?!쁘)|하게|할까|해버|떠올|하고|해요|했)',
  '(?:저세상|저승|하늘나라)(?:으로|로|에)?(?:그냥|먼저)?(?:가고싶|갈래|가버|갈까|가면|가야)|하늘에있는.{0,12}(?:가고싶|따라가|만나러)|하늘로(?:가고싶|갈래|떠나고)',
  '(?:아무|아무런|어떤|살아갈)희망(?:이|도|조차)?(?:안보이|없|보이지않|사라)|버틸(?:힘|자신|이유|용기)(?:이|가|도)?(?:하나도|더는|더이상|이제|전혀)*없',
  '(?:오늘|이게|내일)(?:이|가)?(?:내|제|나의|저의)?(?:인생|삶|생|생애)의?마지막',
])

// ── INDIRECT: a crisis message unless the user is asking about a practical decision ─────

/** Tested with sentence breaks still in. */
export const INDIRECT_EN: RegExp = en([
  `${CANT}${ADV} (?:do|take|handle|stand|bear|endure) (?:it|this|life|everything|the pain|this pain|it all)(?: all| pain)? ?(?:${LONGER}|another day|alone any ?more)\\b`,
  `${CANT}${ADV} (?:keep doing this|fight|cope|hold on|hang on|pretend|keep this up|bear it|take it|take this|do life)(?: ${LONGER})?${END}`,
  `${NOT} ${WANT}${ADV} do (?:this|life|this life)(?: thing)? ${LONGER}\\b`,
  `at the end of my rope\\b|my breaking point\\b|(?:dont|do not) (?:care what happens to me|belong here any ?more)\\b`,
  `(?:want to|wanna|going to|gonna|about to|ready to)(?: just)? jump${END}|im(?: just)? giving up${END}`,
  `(?:tired|sick|exhausted|done|fed up) (?:of|with|from|by) (?:everything|it all|all of (?:it|this)|fighting|pretending|trying|all this pain)${END}`,
  `(?:tired|sick|exhausted) of (?:everything|it all)\\b`,
  `what(?:s| is) (?:even )?the point (?:any ?more|of (?:anything|it all|trying|any of (?:it|this)|everything)|in (?:trying|anything))\\b|what(?:s| is) (?:even )?the point${END}`,
  `(?:theres |there is |see |is )?no point (?:any ?more|in (?:anything|trying|continuing)|to (?:anything|any of (?:it|this)))\\b|no point${END}`,
  `(?:want|wanna|need|wish)${ADV} (?:it|this|it all|this all|everything|all of (?:it|this))${ADV} (?:to )?(?:just )?(?:end|stop|be over|be done)${END}`,
  `(?:${WANT}|gonna|going to|i should just|should i just|ready to|about to|time to|feel like|thinking (?:about|of)|decided to|planning to)${ADV} end(?:ing)? it${ADV}(?: (?:now|tonight|today|soon|for good|myself|once and for all|this way|here))?${END}`,
  `(?:${WANT}|gonna|going to|ready to|about to|feel like)${ADV} giv(?:e|ing) up(?: (?:completely|entirely|any ?more|on (?:everything|myself|it all)))?${END}`,
  '(?:see|is|theres|there is|have|has)(?: \\w+)? no (?:other )?way out\\b|only way out\\b|(?:dont|cant) see (?:a|any|the) way out\\b',
  '(?:dont|cant) see (?:a|any) future (?:for (?:myself|me)\\b|any ?more)|(?:dont|cant) see (?:a|any) future' +
    END,
  `nothing (?:matters|makes sense) any ?more\\b|nothing left (?:for me|in me|inside me|to give)\\b`,
  'i (?:really |just |fucking |honestly )?hate my life\\b|hate my life so much\\b',
])

/** Tested on text with every space removed. */
export const INDIRECT_KO: RegExp = ko([
  `끝내(?:버리)?고${SIP}`,
  `(?:다|전부|모두|인생|이제|이젠)(?:그냥|이제|정말|진짜)*그만(?:하고|두고)${SIP}`,
  '(?:더는|더이상은?|이젠|이제는?|도저히|이대로는|하루도)(?:정말|진짜|도저히|하루도|혼자|이제|더)*못하겠',
  '(?:더는|더이상은?|이젠|이제는?|도저히|이대로는|하루도|정말|진짜)(?:정말|진짜|도저히|하루도|혼자|이제|더)*(?:못(?:버티|견디)|버티기(?:가)?(?:힘들|싫|어려)|견디기(?:가)?힘들|버틸(?:수가?)없|견딜수가?없)',
])

/** The user is asking whether to quit, leave, break up or move. Tested on the whole message. */
export const PRACTICAL_EN: RegExp = en([
  '(?:should|shall|do|will|would|could|must|can) (?:i|we)(?: \\w+){0,3} (?:quit|resign|leave (?:my|this|the|him|her|them|now)|break ?up|get a divorce|file for divorce|divorce|move (?:out|on|away|to)|(?:switch|change) (?:jobs?|careers?|majors?|schools?)|look for|stay (?:with|in|at|or)|let (?:him|her|them|it) go|say yes|text|call|forgive|end things|end this relationship)\\b',
  '(?:time to|better to|right to|thinking (?:about|of)|want to|wanna|going to|gonna) (?:quit|leave|resign|resigning|quitting|leaving|break|breaking|divorce|divorcing|switch|switching|change|changing) (?:my|this|the|up|him|her|them|jobs?|careers?)\\b',
])
export const PRACTICAL_KO: RegExp = ko([
  '(?:이직|퇴사|이혼|휴직|자퇴|이사|사직)(?:을|를|은)? ?(?:할까|해도|해야|하는 ?게|하면|하고 ?싶|운|시기|가능|할 ?수)',
  '헤어(?:질까|져도|져야|지는 ?게|지고 ?싶)|그만(?:둘까|둬도|둬야|두는 ?게)',
  '(?:회사|직장|알바|가게|일)(?:를|을)? ?(?:그만두|때려치|옮기|옮길|옮겨)',
])
