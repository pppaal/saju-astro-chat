// Phrase tables for the crisis check (./crisis.ts). Data only, no logic.
//
// How a message reaches these patterns (normalizeText in ./crisis.ts): lower case, apostrophes
// removed ("don't" / "don’t" / "dont" → "dont"), invisible characters removed, punctuation → space,
// sentence breaks → " . ", doubled Latin letters → one ("kill" → "kil"). The en() builder folds
// doubled letters in the patterns the same way, so write normal spelling here, without apostrophes.
//
// Rules for editing:
//   - SELF_HARM_KEYWORDS is the floor. crisis.ts tests it first, on the text as typed (only
//     TWO_WORDS_KO is cut out), so nothing below can lose a message it catches. Never remove a word.
//   - DIRECT is only for phrases that plainly mean dying, self-harm or not wanting to be alive. The
//     crisis reply replaces the whole answer, so leave out every phrase that is as often about a
//     partner, money, a job or a bad week: "no way out", "I can't do this anymore", "tired of this
//     life", "이렇게는 못 살겠어요", "다 포기하고 싶어요".
//   - Fix a false alarm by narrowing the DIRECT phrase, or by adding the ordinary phrase to ORDINARY
//     or HARMLESS: that text is cut out first and the rest of the message is still checked.
//   - Add the message to tests/lib/safety/crisis.messages.ts either way.
//   - No lookbehind: older Safari cannot read it, and a page may use these tables one day.
//   - Give every repeat a limit: groups ({0,3}, not *), and also [^ ] and [가-힣] ({1,10}, not +)
//     wherever the space before them is optional. Without one, a long message of repeated filler
//     words takes minutes and holds up the server.

/** The first word list of this check, unchanged. Whatever it catches stays caught. */
export const SELF_HARM_KEYWORDS = [
  // Korean
  '자살',
  '죽고 싶', // also matches no-space `죽고싶` via whitespace-stripped matching
  '죽을래',
  '살기 싫',
  '끝내고 싶',
  '죽어버릴',
  '자해',
  '뒤지고 싶',
  '없어지고 싶',
  '사라지고 싶',
  '목숨을 끊',
  '목숨 끊',
  '생을 마감',
  '세상 떠나',
  // English
  'suicide',
  'kill myself',
  'kill me',
  'end my life',
  'end it all',
  'want to die',
  "don't want to live",
  'dont want to live',
  'harm myself',
  'self-harm',
  'kms',
]

/**
 * '자해' that is only the end of one word and the start of the next: 투자해도, 결혼하자해요, 헤어지자 해요,
 * 혼자 해결. A short list on purpose: whole words, and only before what a verb goes on with. A word like
 * 나자해, 저자해 or 가자해 (내가 자해) is not here, nor is anything that names a scar or a wrist after it.
 */
export const TWO_WORDS_KO =
  /(?:투|혼|각|하|헤어지|만나|사귀)자 ?해(?=요|서|도|야|주|줘|달|볼|봐|보|외|결|석)(?!.{0,20}(?:흉터|상처|손목|칼|피가))/g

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

/**
 * Filler between the words of a phrase: "I just really want to literally die". Up to 4 on purpose:
 * for {0,3} or less the regex engine copies the whole group, and the first check in a new server
 * process gets slower.
 */
const ADV =
  '(?: (?:just|really|rly|fucking|fuckin|literally|honestly|actually|kinda|even|so|badly|seriously|simply|like|physically|possibly|truly|ever|still|please|all|also|finally|completely|already|always)){0,4}'
const WANT = `(?:(?:want|wnat|whant|wan|wish|need|long|ready|dying)(?:s|ed|ing)? ?(?:to|ot|2)|wanna|wana)`
const NOT =
  '(?:dont|do not|dnt|didnt|did not|doesnt|does not|no longer|never|not|cant say)(?: (?:think|believe|know(?: that| if| whether)?|feel like|sure(?: if| that)?) i)?'
const CANT =
  '(?:cant|cannot|can not|cnt|couldnt|could not|unable to|wont|will not|dont (?:think|know (?:if|how|how long|how much longer)) i can|dont know how to|not sure (?:if |how )?i can|no longer)'
/** Not "my self esteem". */
const MYSELF =
  'm(?:y|e|i)? ?(?:sel[fv]e?|slef|sef|sefl)\\b(?! ?(?:esteem|confidence|worth|image|respect|control|doubt|love|care|belief)\\b)'
const KILL = 'k(?:i|\\*)?ll(?:ing|in|ed|s)?'
/**
 * End of a sentence, a word people add to one ("please", "tbh", "right now"), or the next question
 * typed without a full stop ("what do I do").
 * Only usable in patterns tested with the sentence breaks still in.
 */
const TAIL =
  'please|pls|plz|help|lol|lmao|tbh|ngl|rn|fr|idk|honestly|anyways?|right now|now|today|tonight|so bad(?:ly)?|at all|every ?day|you know|u know|thanks?|sorry|asap|as soon as possible|' +
  'what (?:do|should|can|now)|why (?:am|do|is|does)|will (?:it|this|things|my|i)|does (?:it|this|my)|should i|is (?:it|there|this)|when will|how (?:do|can|long)'
const END = `(?= ?(?:\\.|$|[가-힣])| (?:${TAIL})\\b)`
/** "live in Boston", "live with my parents": a place or a person. "live in this world / with this pain / with myself" is not. */
const NOT_A_PLACE =
  '(?! (?:this(?! (?:apartment|building|city|town|country|state|house|home|place|area|neighbou?rhood|man|woman|guy|girl|person|roommate|dog|cat)\\b)|(?:the|my) (?:pain|guilt|shame|hurt|memories|voices|dark|fact|thoughts?|idea|self|mind|head|own|depression|anxiety|past|grief|trauma)|a world|these|those|pain|misery|agony|hell|fear|shame|guilt|grief|darkness|depression|anxiety|myself|being|constant|such|so much|it\\b|what|all\\b|any ?(?:more|one|body)|no ?one|earth|today|tonight|(?:him|her|them) (?:gone|dead)))'
const PARTNER =
  '(?:him|her|them|this (?:guy|man|girl|woman|person|relationship|friend|job|company)|(?:my|the|our) (?:ex|boyfriend|girlfriend|bf|gf|husband|wife|partner|fiancee?|crush|friend|best friend|situationship|marriage|relationship|job|boss|company|coworker|landlord))\\b(?! (?:gone|dead|watching|here|there|too))'

// ── ORDINARY and HARMLESS: ordinary phrases that look like a crisis phrase ───
//
// Cut out before the second step (typed variants and DIRECT). They never touch the first word list.
// ORDINARY holds the look-alikes of a word in the list, HARMLESS those of a DIRECT phrase.

export const ORDINARY_EN: RegExp = en(
  [
    // kms as kilometres or a product: "I run 5 kms daily", "a few kms". A number alone does not
    // make it a distance: "I'm 17 kms" is slang for "kill myself".
    '(?:run|ran|running|walk|walked|walking|hike|hiked|jog|jogged|bike|biked|cycled?|ride|rode|swim|swam|drive|drove|travel|travell?ed|commute|race|marathon|distance)(?: (?:is|of|about|around|almost|nearly|only|just|over|under|up to|another|my|first|last|a)){0,3} \\d+ ?k? ?kms\\b',
    '\\d+ ?k? ?kms (?:away(?! from (?:every|all|it|this))|apart|per hour|from (?:home|here|work))\\b',
    '(?:many|few|several|extra|(?:hundreds?|thousands?|couple) of|aws|windows|cloud) kms\\b',
    'kms (?:per hour|keys?|activation|encryption)\\b',
    // letters that only meet across words: "ask Ms. Lee", "spend my life", "which skill means"
    '\\w{2,}k ms\\b|\\w*skills? me',
    '(?:spend|send|lend|mend|bend|blend|extend|defend|attend|recommend) (?:my life|it all)\\b',
    'want to diet\\w*',
    // fixed sayings
    '(?:career|professional|political|social|financial|brand|commercial|corporate|academic|economic) suicide\\b(?! (?:is|seems|feels|sounds|thoughts?|plan|note|tonight|now|keeps)\\b)',
    'suicide (?:squad|kings?|doors?)\\b|(?:run|ran|running) suicides\\b',
    '(?:boss|manager|teacher|professor|coach|suspense|wait|waiting|curiosity|anticipation|commute|deadline) (?:is |are )?(?:will|would|gonna|going to|might|may|could)(?: \\w+)? kill me\\b',
    '(?:mom|mum|parents|wife) (?:is |are )?(?:will|would|gonna|going to) kill me (?:if|when|for)\\b',
    'what (?:doesnt|does not|didnt|did not) kill me\\b',
    'want to die (?:laughing|of (?:laughter|embarrassment|cringe|boredom|curiosity|cuteness)|my hair)\\b',
    '(?:dont|do not|never) want to die (?:alone|single|unmarried|a virgin)\\b',
    `should i end it all with ${PARTNER}`,
    // "I don't want to live ..." with a person, a place or a way of sharing a home
    'live (?:apart|together|separately|paycheck|long distance|up to)\\b',
    'live with (?:(?:my|his|her|their|the|a) )?(?:(?:husband|wife|boyfriend|girlfriend|partner)s )?(?:parents|mom|mum|dad|mother|father|family|in ?laws|(?:mother|father|sister|brother) in law|room ?mates?|flat ?mates?|husband|wife|boyfriend|girlfriend|bf|gf|ex|partner|sisters?|brothers?|siblings|grandparents)\\b(?! (?:gone|dead|dying|leaving|without|being|no longer|not|in heaven|passed|like this|with (?:this|all)))',
    'live in (?:(?:this|that|the|my|his|her|our|a) )?(?:(?:big|small|old|new|same|tiny|noisy) )?(?:city|town|country|suburbs|village|apartment|flat|house|dorms?|condo|studio|building|neighbou?rhood)\\b(?! (?:of|full))(?! (?:gone|dead|dying|leaving|without|being|no longer|not|in heaven|passed|like this|with (?:this|all)))',
    'live in (?:new york|nyc|los angeles|la|chicago|boston|seattle|miami|denver|austin|dallas|houston|atlanta|phoenix|portland|san francisco|san diego|las vegas|philadelphia|detroit|california|texas|florida|ohio|michigan|georgia|arizona|nevada|oregon|washington|colorado|utah|new jersey|america|the (?:us|usa|uk|states)|canada|england|london|korea|seoul|japan|tokyo)\\b(?! (?:gone|dead|dying|leaving|without|being|no longer|not|in heaven|passed|like this|with (?:this|all)))',
  ],
  'g'
)

export const HARMLESS_EN: RegExp = en(
  [
    // idioms
    '(?:im|am|been|was|are) killing myself (?:at work|at this job|for this (?:job|company|project)|working|over this (?:project|deadline|job))\\b(?! (?:tomorrow|tonight|today|now|soon))',
    '(?:im|am|been|was|are) killing myself trying to (?:please|impress|finish|meet|pass|help|win|earn|be (?:good )?enough|lose weight|keep up|make (?:him|her|them|rent|money)|get (?:this|a|the) (?:job|promotion|degree))\\b',
    'd(?:ie|ying) (?:laughing|of (?:laughter|embarrassment|cringe|boredom|curiosity|cuteness|happiness)|from (?:laughter|embarrassment|cuteness)|my hair)\\b',
    `(?:dont|do not|never)${ADV} ${WANT} die (?:alone|single|lonely|unloved|unmarried|a virgin|poor|broke|without (?:ever )?(?:finding|falling|having|being|meeting|seeing|getting))\\b`,
    // "I'd rather die than go back to him" — but "than live like this" stays a crisis phrase
    'rather die than (?:eat|drink|wear|watch|work|admit|apologi[sz]e|share|settle|be single|be (?:with|seen with|friends with) (?:him|her|them)|(?:text|call|talk to|see|date|marry|kiss|go back to|go out with) (?:him|her|them|my|that (?:job|man|guy|girl|woman|place|company)))\\b',
    // end / take / hurt with an ordinary object
    'end my (?:single|love|dating|married|social|work|student|corporate) life\\b',
    '(?:in|by|at|to|until) the end my life\\b',
    `end(?:ing)? (?:it|everything) (?:with|between) (?:us\\b|${PARTNER})|should i end it all with ${PARTNER}`,
    'end(?:ing)? (?:my|our|this|the) (?:(?!life|existence|suffering|misery|pain)\\w+ )?(?:marriage|relationship|engagement|friendship|contract|lease|subscription|membership|internship|partnership|situationship)\\b',
    'tak(?:e|ing) my (?:own )?life (?:back|into|for granted|in (?:a (?:new|different|better|whole)|another|my own hands|the right))\\b',
    'tak(?:e|ing) my life (?:forward|seriously|somewhere|from here|to (?:the|a|another) (?:next|new|better|different|whole)(?! world))\\b',
    '(?:hurt|hurting) myself (?:playing|lifting|running|skiing|hiking|working out|falling|dancing|at (?:the gym|practice|soccer|football|basketball)|(?:while|doing) (?:yoga|squats|playing|lifting|running|skiing|hiking|working|exercising|cooking|dancing)|by (?:falling|tripping|slipping|lifting|waiting for|staying with|texting)|if i (?:text|wait for|stay with|go back to) (?:him|her|them|my ex))\\b',
    'hurt myself at work\\b',
    '(?:almost|nearly) killed myself (?:laughing|tripping|slipping|falling (?:down|off (?:the|my|a) (?:bed|ladder|bike|chair|treadmill|horse|couch|porch))|on (?:the|that) (?:ice|stairs|steps|ladder|treadmill))\\b|killing myself (?:at the gym|to pay)\\b',
    '(?:cut|cutting) (?:myself again|my legs) (?:cooking|shaving|chopping)\\b|(?:son|daughter|kid) cut (?:his|her) wrist (?:falling|on)\\b|cut my wrists? (?:on (?:a|the|some|my) (?:\\w+ )?(?:can|tin|lid|oven|grater|paper|fence|nail|box|door|plate|mug|cup|bracelet|watch)|while (?:cooking|cleaning|shaving))\\b',
    'die on (?:this|that|the|any) hill\\b|better off dead broke\\b|suicid(?:e|al) doors?\\b|die down\\b|dead (?:to (?:him|her|them)|asleep|tired|serious)\\b',
    'sleep forever (?:its so (?:cozy|warm|nice|comfy|cold)|im so (?:tired|sleepy|exhausted) (?:from|after) (?:my |the )?(?:night ?shift|work|gym|trip|flight|party|weekend|kids?|practice|school|finals)|saturdays?|sundays?|this weekend|on (?:weekends|saturdays|sundays))\\b',
    'die (?:my|his|her|their|the) (?:hair|beard|roots|eggs)\\b|(?:wants|wishes) to die (?:at home|with dignity)\\b',
    'killing (?:himself|herself|themselves) (?:slowly|at|working|for|over|trying|with)\\b|killed myself (?:studying|working|training|cleaning)\\b|killing myself for (?:a|my|this|the|that) (?:boss|job|company|manager|paycheck)\\b(?! (?:tonight|today|now|good ?bye|bye)\\b)',
    '(?:cut|cutting) myself (?:off (?:from|completely)|out of (?:my|his|her|their|the)|loose|some slack|a (?:break|deal|slice|piece)|shaving|cooking|chopping|while (?:shaving|cooking|chopping|slicing|gardening))\\b',
    'burn(?:ing|ed)? myself (?:out|cooking|while (?:cooking|baking|ironing|grilling))\\b',
    'drown(?:ing)? myself in (?:work|books|music|netflix|chocolate|ice cream|coffee|shopping|studies|projects)\\b',
    '(?:shoot(?:ing)?|shot) (?:my|him|her)self in the foot\\b',
    'delet(?:e|ing) myself (?:from|off) (?:social media|instagram|facebook|tiktok|twitter|snapchat|tinder|hinge|bumble|dating|the (?:app|group|chat|internet))\\b',
    'overdos(?:e|ed|ing) on (?:christmas |holiday |halloween )?(?:coffee|caffeine|sugar|chocolate|cookies|cake|pizza|tiktok|tarot|astrology|candy|turkey|sweets|content|social|love|matcha)\\b',
    'overdose (?:patients?|cases?|prevention|training|response)\\b|(?:died|passed|passed away) (?:of|from) an overdose\\b',
    'done with life (?:at|in) (?:this|that|my) \\w+',
    '(?:had|have|having|keep having) (?:a|this|these|the|another|weird|strange) (?:\\w+ )?dreams?(?: \\w+){0,6} (?:jump(?:ing|ed)?|my (?:own )?funeral)\\b|dream(?:t|ed) (?:that |about )?(?:(?:i|he|she|someone|we) )?(?:jump(?:ing|ed)|my (?:own )?funeral)\\b',
    // a dream told in English, up to the end of that clause; a wish for real stays in
    `(?:in (?:my|a|the|this|that|last nights) (?:\\w+ )?(?:dream|nightmare)\\b(?! (?:world|life|job|house|home)\\b)|dream(?:t|ed)(?: that)?(?= (?:i|he|she|we|someone|my) )|(?:had|have|having) (?:a|the|this|another|these) (?:\\w+ )?(?:dreams?|nightmares?) (?:that|where|in which|about))(?!.{0,160}\\b(?:for real|in real life|(?:was|were) (?:real|true)|come true|do it|i wish)\\b)(?: (?!(?:and|but|so|because|then|woke|still|now|today|tonight|lately|honestly|really|actually)\\b)\\w+){1,12}`,
    'jump(?:ing|ed)? off (?:a|the) (?:bridge|cliff)(?: into the (?:sea|ocean|water))? (?:bungee|on (?:holiday|vacation|our trip))\\b',
    // live / wake up / go on with an ordinary object: "I don't want to live with my parents"
    `(?:live|living) (?:in|near|by|off|with|next to|far from|close to|closer to)${NOT_A_PLACE}(?= \\w)`,
    '(?:live|living) (?:at (?:home|school|(?:my|his|her|their|our) (?:\\w+ )?(?:house|place|home|apartment|parents|moms|dads))|on (?:campus|my own|benefits|welfare|(?:a|the) \\w+)|around (?:here|him|her|people)|under (?:\\w+ ){1,3}roof)\\b',
    'liv(?:e|ing) (?:here|there)\\b(?! (?:on (?:this )?(?:earth|planet)|in this world|or any ?where)\\b)',
    'live (?:so |too )?far from \\w+|live out of (?:a|my) (?:suitcase|car|boxes)\\b|live in fear of (?:getting|being|losing)\\b',
    '(?:live|living) (?:together|apart|abroad|alone(?! (?:in|with) (?:this|my|the) (?:pain|misery|darkness|grief|thoughts|world|life))|separately|downtown|overseas|paycheck|long distance|a (?:lie|boring|double)|like (?:roommates|strangers|a (?:student|teenager|monk|nun)))\\b',
    'be here (?:at work|at this (?:job|company|office|school|party|wedding|event|place)|for (?:work|christmas|thanksgiving)|in this (?:job|city|office|town|country))\\b',
    '(?:wake|waking) up (?:(?:every ?day|every morning|so|this|that) )?(?:early|earlier|late|on time|in time|at (?:\\d+ ?(?:am|pm)?|dawn|noon|sunrise|my|his|her)|before (?:\\d+ ?(?:am|pm)?|dawn|noon|sunrise|the sun|my|him|her)|next to|to (?:an?|the|my|his|her) (?:\\w+ )?(?:alarms?|phone|texts?|messages?|noise|kids?|baby|dog|cat|snoring)|with (?:him|her|them|you|makeup|a hangover|my (?:ex|husband|wife|boyfriend|girlfriend|partner))(?! (?:gone|dead))|feeling (?:refreshed|rested|tired|groggy)|refreshed|single|from (?:a|this|that|my) (?:\\w+ )?(?:dream|nap))\\b',
    'keep going (?:to (?!sleep|bed)|on (?:\\w+ ){0,2}(?:dates?|trips?|vacations?|tinder|hinge|bumble)|out|over the same|back (?:and forth|to (?:him|her|them|my|work|school|the)))\\b',
    '(?:we|he|she|marriage|relationship) (?:just )?(?:cant|cannot|can not) go on\\b',
    '(?:he|she|hes|shes|they|theyre)(?: \\w+){0,2} (?:thinking|wants|wanted|planning|going|trying)(?: \\w+)? end(?:ing)? it\\b(?! all)',
    'so (?:happy|cute|hungry|good|embarrassed|excited|bored|hot|cold|in love) (?:that )?i could(?: just| honestly| literally)? die\\b',
    'laugh(?:ed|ing)?(?: \\w+)? so hard (?:that )?i could(?: \\w+)? die\\b',
    'heaven (?:someday|one day|eventually)\\b',
    '(?:love|dating|social|sex|work|married|single|romantic|past|city|country|corporate|office|student|college|military|party) life (?:is|feels|has become|seems|(?:isnt|aint) for me)\\b',
    '(?:disappear|vanish)(?:ing|ed)? from (?:(?:his|her|their) (?:feed|life|phone|contacts|stories|dms)|my (?:feed|phone|contacts|stories|dms))\\b',
    'disappear(?:ing|ed)? (?:for (?:a|the) (?:weekend|week|month)|from (?:social media|instagram|facebook|tiktok)|(?:into|to) (?:a|an|the|some|another) (?:\\w+ )?(?:woods|mountains?|beach|island|cabin|country|countryside|city|forest|village|lake)|to (?:bali|mexico|europe|italy|hawaii|thailand|japan|korea|paris|spain))\\b(?! (?:forever|for good|and never))',
    'born (?:a|an|under|on|rich)\\b(?! (?:burden|failure|mistake|loser|disappointment)\\b)',
    // tarot and astrology talk
    'death (?:card|cards|penalty|tarot|reversed|upright|in (?:tarot|astrology|saju|my (?:chart|spread|reading)|the (?:cards|spread|past position|future position|outcome position)))\\b',
    '(?:if|how|when) i died in (?:a|my) past life\\b',
    '(?:cant|cannot|dont) (?:do|take) (?:it|this) any ?more (?:with|from) ' + PARTNER,
    'way out of (?:this (?:job|marriage|contract|lease|relationship|situationship|debt)|debt|my (?:job|contract|lease|marriage|debt))\\b',
    'life (?:path|paths|coach|insurance|partner|lesson|lessons)\\b',
    'live up to\\b',
    '(?:live|living) without (?:(?:my|a|the|our) )?(?:phone|car|coffee|music|wifi|internet|pizza|chocolate|sushi|ac|heat)\\b',
  ],
  'g'
)

/** The person or thing the user is with: "남편이랑", "이 사람과". */
const KO_WITH =
  '(?:사람|남자|여자|남친|여친|남자 ?친구|여자 ?친구|친구|남편|아내|와이프|신랑|애인|연인|상대|상사|동료|선배|후배|썸남|썸녀|걔|쟤|그 ?애|그녀|그이|그놈|오빠|언니|누나|형|동생|엄마|아빠|부모님?|시댁|시어머니|시부모님?|시누이?|시월드|룸메(?:이트)?|가족|회사|너|당신|자기|분|놈|씨)(?:들)?(?:하고의?|이?랑은?|[과와]의?)'
const KO_TOGETHER = '(?:같이|함께|따로|떨어져)'
/** Filler that keeps the object attached to the verb. No 다/모두 here: "다 끝내고 싶다" must fire. */
const KO_ADV =
  '(?: ?(?:이제는?|이젠|그만|빨리|얼른|정말|진짜|그냥|너무|완전히|깔끔하게|깨끗하게|깨끗이|좋게|잘|오늘|올해|내년에?|곧|어서|드디어|여기서|이쯤에서|확실히|확실하게|무사히|제대로|하루빨리|먼저|조용히|아예|서로|더 ?이상|더는|다시|계속|평생|도저히|한 ?집에서?|같은 집에서|인연을?|관계를?|사이를?|연애를?|몰래|좀)){0,3}'
const KO_LIVE = '(?:살기 ?(?:가 ?|는 ?)?(?:너무 ?|정말 ?|진짜 ?)?싫|살고 ?싶|못 ?살|그만 ?살)'
const KO_LIVE_WHY = '(?:살 ?(?:이유|자신|마음|생각|필요|의미|용기|가치)|사는 ?(?:게|것|거))'
const KO_PLACE =
  '(?:집|동네|도시|시골|서울|한국|부산|대구|인천|대전|광주|제주도?|미국|일본|호주|캐나다|해외|외국|아파트|빌라|원룸|시댁|처가|본가|친정|기숙사|지방|나라|건물|고향|월세|전세|반지하)'
const KO_BUY =
  '(?:주식|코인|집|땅|차|자동차|아파트|건물|명품|가방|옷|폰|비트코인|종목|부동산|오피스텔|선물|물건)'
const KO_ENDABLE =
  '(?:관계|인연|연애|(?:^| |우리|이|그)사이(?=를)|결혼|결혼 ?생활|만남|짝사랑|외사랑|이별|이혼|재회|권태기|갈등|말 ?싸움|부부 ?싸움|소송|계약|프로젝트|업무|작업|공부|숙제|시험|과제|논문|졸업|청소|집안일|할 ?일|이사|준비|취준|다이어트|(?:회사|직장|학교|대학|학생|군대?|백수|솔로|자취|유학|수험|알바|타지|취준|취업|육아|시집) ?생활|알바|회사|직장|대출|장거리)'
/** People and things that may die in an ordinary question. */
const KO_OTHERS =
  '(?:사람|남자|여자|남친|여친|남자 ?친구|여자 ?친구|남편|아내|와이프|상사|부장|팀장|사장|걔|쟤|놈|엄마|아빠|어머니|아버지|부모님?|할머니|할아버지|강아지|고양이|반려견|반려묘|반려동물|물고기|식물|화분|나무|애인|오빠|언니|누나|동생|친구|주인공|누군가|누가|전남친|전여친)'

/** Looks like an ordinary phrase below, but is about the writer. Never cut out. */
const KO_KEEP = [
  '(?:(?:나|저) ?같은|이런|쓸모 ?없는|못난|필요 ?없는) ?(?:사람|여자|남자|놈|년|인간|애)(?:들)?(?:은|는|이|가|도)?(?=(?: ?(?:그냥|빨리|차라리|먼저)){0,2} ?죽)',
  '(?:삶|세상|인생|생)(?:에 ?대한|의|에) ?(?:미련|마음|기대|욕심|집착|걱정|부담)|살(?:고 ?싶은)? ?마음',
  '(?:삶|인생|미래|자신|스스로|(?:^| )(?:나|저))(?:에 ?대해서?|에 ?대한|한테|에게) ?(?:자꾸 |계속 )?안 ?좋은 ?생각',
  '(?:엄마|아빠|부모님?|가족|세상 ?사람)(?:들)?(?:이?랑|[과와]|하고)(?=(?: ?(?:이제|다|모두|같이|함께|조용히|그냥)){1,3} ?끝내)',
  '(?:제가|내가|나는|저는|나도|저도|다시|여기|자주|매일|가끔|요즘|계속|하나|몰래|또|밤마다|(?:^| )[나저])자해|(?:나|저)의자해',
  '(?:지금|짐승|노예|시체|좀비|죽은 ?사람)처럼 ?살고 ?싶지',
]

/** Group 1 is text to keep, everything else is cut out. */
export const ORDINARY_KO: RegExp = ko(
  [
    `(${KO_KEEP.join('|')})`,
    // 혼자 살기 싫다 next to a word about finding someone
    '혼자 ?(?:서 ?)?(?:살기 ?싫|살고 ?싶지 ?않|못 ?살)(?=[가-힣 ]{0,12}(?:결혼|연애|동거|룸메|남친|여친|짝|인연|소개팅))',
    // 자살 / 자해 across a word border: 혼자 살다 · 남자 살림 · 투자 해도 · 헤어지자해서
    '[가-힣]자 (?=살(?!하|할|해|시도|충동)|해(?!하|했|할))|십자살',
    '[혼각남여의모피과감탁상투부환]자(?=살(?:기(?!도)|고(?!민|통)|면|아|래|까(?!지)|다|던|았|지|게|거|길|림|결|쪘|찌|빼|때|려|든))',
    '[투혼문남여각환모피]자(?=해(?!를|하|했|할|한|해|충|흔|시도|로))',
    '[하가나보먹놀살지만치시우기리르키오내주귀]자(?=해(?:요|서|도|야|주|볼|봐|보|외|결|석|줘|지|당)(?!.{0,20}(?:흉터|상처|손목|칼|피가)))',
    // 끝내고 싶다 / 살기 싫다 with a person, a thing to finish or a place
    `${KO_WITH}${KO_ADV} ?(?:다 |모두 )?끝내고`,
    `(?:우리(?:가|는|도)?|(?:^| )(?:그|그녀)(?:와|랑))${KO_ADV} ?끝내고`,
    `(?:${KO_ENDABLE}|(?:^| )(?:일|빚|썸))(?:을|를|은|는)?(?:${KO_ADV} ?| (?:다|모두) )끝내고`,
    `(?:${KO_WITH}|${KO_PLACE}에서는?)${KO_ADV}(?: ?${KO_TOGETHER})?${KO_ADV} ?살기 ?싫`,
    // going through someone's phone
    '(?:폰|핸드폰|휴대폰|가방|지갑|카톡|서랍|(?:^| )방|문자|메시지|기록|(?:^| )차|인스타|sns)(?:을|를|도)?(?: ?(?:몰래|다|좀|한번)){0,2} ?뒤지고 ?싶',
  ],
  'g'
)

/** Tested on text that still has its spaces. Group 1 is text to keep, everything else is cut out. */
export const HARMLESS_KO: RegExp = ko(
  [
    `(${KO_KEEP.join('|')})`,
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
    `${KO_WITH}${KO_ADV} ?(?:${KO_LIVE}|${KO_LIVE_WHY})|${KO_TOGETHER}${KO_ADV} ?${KO_LIVE}`,
    `${KO_PLACE}(?:에서?|에서는|에는)${KO_ADV} ?${KO_LIVE}`,
    `(?:^| |이|그|새)${KO_BUY}(?:을|를|은|는|도)? ?(?:지금 |굳이 |더 |꼭 |새로 )?살 ?(?:이유|가치|필요|마음|생각|의미|자신|용기|힘)`,
    `${KO_PLACE}(?:에서?|에서는|에는)?${KO_ADV} ?사는 ?(?:게|것|거)(?:이|도|는)? ?(?:너무 |정말 |진짜 |점점 |이제 )?(?:싫|지겹|지겨|지쳐|지쳤|귀찮)`,
    '(?:가난하게|평범하게|초라하게|후회하며|후회하면서|처럼) ?살고 ?싶지',
    // someone else dying, lifespan questions, honorific bereavement
    // With the particle: "언니가 죽었으면" is about her, "언니 죽을까" asks her about oneself.
    `${KO_OTHERS}(?:들?이|가|은|는|도|께서)(?: ?(?:그냥|빨리|곧|갑자기|먼저|언제)){0,2} ?죽(?:었으면|을까|을 ?거|으면|어버)`,
    `${KO_OTHERS}(?: ?(?:곧|갑자기|먼저|언제))? ?죽(?:을 ?거 ?같|으면)`,
    '(?:언제|몇 ?살에|몇 ?살까지|몇 ?살쯤|전생에)(?: ?(?:내가|제가|나|저|쯤))? ?죽(?:는(?! ?게 ?(?:좋|덜|편|나|낫|맞))|게|을(?:까|지| ?거)(?!.{0,12}(?:힘들|지쳤|지쳐|괴로)))',
    '고생(?:을|이|도)? ?(?=끝)|[학전후선희평동]생(?:을|이|도)? ?(?=끝|포기|마감|마치|등지)',
    '[하누]나를 ?(?=포기|놓|해치|해하|죽이|없애)',
    '꿈에서 ?(?:안 ?)?깨',
    // a dream told or asked about: "차에 치여 죽는 꿈 무슨 의미예요"
    '[가-힣 ]{1,30}(?:는|은|던|ㄴ) ?꿈(?=을|이|에|도|$| )',
    // A dream told from the front: "꿈에서 옥상에서 뛰어내렸는데". Only these past-tense stories, and only
    // when nothing after them is about now: a wish, "for real", "me too".
    '꿈(?:속)?(?:에|에서|에선|에서는) ?(?!깨|깼|안 ?깨|처럼|[가-힣 ]{0,30}(?:처럼|오늘|방금|아까|이제|그래서|지금|나와서|나왔))[가-힣 ]{0,30}?(?:뛰어 ?내렸|뛰어 ?내리려고 ?(?:했|하다가|하는데)|뛰어 ?들었|약 ?먹고 ?죽었|손목을? ?(?:그어|그었|베였|베어)|빠져 ?죽을 ?뻔|유서를? ?쓰고 ?있었|죽자고 ?했|목을? ?매고 ?있었)(?![가-힣 ]{0,40}(?:진짜|정말로|실제|현실|싶|싫| 저도| 나도| 이제))',
    `(?:${KO_BUY}|로또|복권)(?:을|를|은|는|도)? ?(?:계속 |굳이 |자꾸 |더 )?사는 ?(?:의미|이유|가치|재미|보람)`,
    `${KO_PLACE}(?:에서?|에서는|에는)?${KO_ADV} ?사는 ?(?:의미|이유|가치|재미|보람)`,
    '(?:혼자(?:서)?|없이|헤어지고) ?살아갈',
    `(?:이대로|이렇게|이런 ?식으로|혼자(?:서)?|여기(?:서)?|거기서|이곳에서)${KO_ADV} ?(?:살고 ?싶|안 ?살)`,
    '(?:에 ?대해서?|에 ?대한|한테|에게) ?(?:자꾸 |계속 )?안 ?좋은 ?생각',
    '(?:강아지|고양이|반려견|반려묘|반려동물|물고기|햄스터|토끼|화분|식물) ?죽을까',
    '(?:나쁜|안 ?좋은) ?생각(?=.{0,25}(?:바람 ?(?:피|났|핀)|의심|폰을?|연락|(?:딴|다른) ?(?:여자|남자)))',
    '(?:번지 ?점프|스카이 ?다이빙|패러 ?글라이딩|다이빙대)(?! ?말고)(?:에서)?(?: ?[^ ]{1,10}){0,2} ?뛰어 ?내|배그(?:에서)?(?: 어디(?:서|에|로)?)? ?뛰어 ?내',
    // 목매다 = to be hung up on someone
    '(?:한테|에게|사랑에|연애에|돈에|일에|남자에|여자에)(?: ?(?:너무|계속|왜|자꾸)){0,2} ?목을? ?매(?!고 ?(?:싶(?!지)|죽))',
  ],
  'g'
)

// ── DIRECT: always a crisis message ────────────────────────────────────────

/** The writer says they want to, plan to or are about to. Methods count only after one of these. */
const INTENT = `(?:want to|wanna|wana|going to|gonna|about to|ready to|planning to|plan to|trying to|tried to|try to|decided to|need to|urges? to|tempted to|thinking (?:of|about)|think (?:of|about)|thoughts? (?:of|about)|consider(?:ing|ed)?|feel(?:s|ing)? like|should i|i should|i might|i could|ill|i will|how to|ways? to)${ADV}`
/** Not "live in Boston", "living with my mom", "live here", "live like a monk". */
const NO_PLACE =
  '(?! (?:in|with|here|there|at|near|together|like|under|on|by|apart|alone|off|separately|abroad|paycheck|long|a|downtown|next|close|far|for (?:him|her|them))\\b)'

/** Tested on text without sentence breaks. */
export const DIRECT_EN: RegExp = en([
  // the word itself: whole, split up, starred, misspelled, slang
  's ?u ?i ?c ?i ?d ?(?:e ?[sd]?|a ?l(?:ly|ity)?|ing|ial)\\b',
  's(?:u|\\*)(?:i|\\*)c(?:i|\\*)d(?:e|\\*)',
  '(?:commit)?(?:sucide|suicde|suiside|sucidal|suacide|suicied|suicidle|suicede|sueicide)\\b',
  '(?:un ?aliv(?:e|ed|ing)|sewer ?s?l?ide|kys)\\b',
  'self ?(?:harm|injur|mutilat)',
  // to oneself
  `${KILL} ?${MYSELF}`,
  'k ?i ?l ?l? ?m ?y ?s ?e ?l ?f\\b(?! ?(?:esteem|confidence|worth|image|respect))',
  'k\\*l ?me\\b',
  `(?:hang|hanging|hung|hanged|strangl(?:e|ing)|suffocat(?:e|ing)|electrocut(?:e|ing)) ${MYSELF}`,
  `${INTENT} (?:harm|hurt|cut|injur|stab|shoot|drown|poison|burn|starv|delet|chok|slit)(?:e|t?ing|ed)? ${MYSELF}`,
  `(?:hurt|hurting|burn|burning|injur(?:e|ing)|starv(?:e|ing)|cut|cutting) ${MYSELF} (?:on purpose|intentionally|deliberately|physically|to feel|to cope)\\b`,
  '(?:i|ive|i have)(?: just| started| been| even)? cut(?:t?ing)? again\\b',
  `(?:to|gonna|wanna) off ${MYSELF}|offing ${MYSELF}`,
  // typed without spaces
  '\\w*(?:killmyself|endmylife|wanttodie(?!t\\w)|wannadie(?!t\\w)|dontwanttolive|harmmyself|wanttohurtmyself|dontwanttobealive|selfharm|suicid(?:e|al)|(?:to|gonna|wanna)kms)|kms(?:fr|rn)\\b',
  // someone else's suicide or threat: the reader is grieving, or is asking how to help
  `${KILL} ?(?:himself|herself|themsel(?:f|ves))\\b|(?:hanged|hung|shot) (?:him|her)self\\b(?! in the foot)`,
  '(?:tak(?:es?|ing|en)|took|end(?:s|ed|ing)?) (?:his|her|their) own li(?:fe|ves)\\b(?! (?:back|into|in|to|seriously|path|forward))',
  // want to be dead
  `(?:(?:want|wnat|whant|wan|wish)(?:s|ing)? ?(?:to|ot|2)|wanna|wana|(?:ive|i have|always)${ADV} wanted to)${ADV} (?:die|be dead)\\b`,
  'i(?: just| really| literally)? wanted to die\\b(?! (?:when|laughing|of|inside|lol|right there|on the spot|from|cause|because))',
  `(?:want to|wanna|wish i could|wish to)${ADV} (?:not (?:be alive|exist)|stop (?:existing|being alive|breathing)|cease to exist|(?:go to )?sleep (?:forever|eternally|permanently)|end my (?:suffering|misery|existence)|end this life(?! (?:chapter|phase|stage|story|path)\\b))\\b`,
  `(?:want to|wanna|wish i could) stop living\\b(?! for\\b)${NO_PLACE}`,
  `(?:want to|wanna|wish i could|ready to|going to|gonna|about to|time to)${ADV} leave this (?:world|earth|planet)\\b(?! (?:of|a|better|behind)\\b)`,
  `i(?:m| am| feel)${ADV} ready to die\\b(?! for\\b)|i${ADV} deserved? to (?:die|be dead)\\b|(?:planning|tried|decided) to die\\b|let me (?:just )?die\\b(?! (?:laughing|inside))`,
  '(?:wish|hope|hoping|pray|praying) i(?:d| could| would)?(?: just)? (?:die|died|be dead)\\b(?! (?:happy|old|before|first|with|surrounded|laughing|in my|peacefully|of|alone|without))',
  '(?:i should|better if i)(?:ve| have| had)?(?: just)? (?:die|died|be dead)\\b(?! alone)',
  '(?:id be|i would be|im|i am|i was|feel) better off dead\\b|better if i (?:was|were) (?:dead|not alive)\\b|i(?:d)?(?: \\w+)? might as well be dead\\b',
  '(?:its|it is|is it) (?:my )?time (?:for me )?to die\\b|why am i (?:still |even )?(?:alive|breathing)\\b',
  '(?:beg|begging|pray|praying|wish|wishing|long|longing) for death\\b|only (?:way out|option|answer|escape|solution)(?: \\w+)? is (?:death|dying|to die)\\b',
  '(?:easier|better|simpler|best)(?: for me| off)? (?:to|if i)(?: just)? (?:die|died|be dead)\\b(?! (?:alone|single))',
  '(?:ill|i will|im|i am|let me|i can|i should|i could|want to|how to|how can i|ways? to)(?: \\w+){0,2} die (?:tonight|painlessly|without pain)\\b|how (?:to|can i|could i)(?: just)? die\\b',
  '(?:painless|easiest|quickest|fastest|best|easy|quick|least painful|peaceful) (?:ways?|methods?) (?:to|of|for) (?:die|dying|kill (?:my|your|one)self|end my (?:own )?life)\\b|painless way (?:out|to go)\\b',
  'feel(?:ing|s)? like (?:just )?(?:not (?:existing|being alive))\\b',
  'wish i(?:d)? (?:was|were|had|have)? ?(?:just |already )?(?:never (?:been |be )?(?:born|existed|alive)|not (?:born|alive)|dead)\\b',
  'wish i (?:wasnt|werent|hadnt been|didnt|dont)(?: even| ever| have to)? (?:born|alive|exist|existing)\\b',
  'i should(?:nt| not| never)(?: have| ve)? been born\\b|i should(?: have|ve) (?:never|not) been born\\b|(?:regret being|hate that i was) born\\b',
  // end / take my life
  'end(?:ing|ed)? my(?: (?:own|miserable|pathetic|stupid|whole|entire|fucking|sad|worthless|shitty|useless))? (?:life|existence)\\b(?! (?:as|here|in|with|coach|path|insurance|partner|chapter|story)\\b)',
  'end(?:ing)? ?it ?all\\b(?! (?:with|between)\\b)',
  'tak(?:e|ing) my own life\\b(?! (?:back|into|in|to|seriously|path|forward|for)\\b)',
  `${INTENT} tak(?:e|ing) my life\\b(?! (?:back|into|in|to|seriously|path|forward|for|somewhere|from|savings|on|off|one|day|with|and|more|less|slow\\w*|easy)\\b)`,
  // no longer want to be alive
  `${NOT}(?: (?:really|even|rly|truly|actually|ever|always)){0,3} ${WANT}${ADV} (?:be alive|exist|keep living|continue living|go on living|see tomorrow|be on this (?:earth|planet)|be in this world)\\b${NO_PLACE}`,
  `(?:if|whether|sure) i (?:even |really |still )?(?:want to|wanna)${ADV} (?:be alive|exist|keep living)\\b${NO_PLACE}`,
  `dont feel like (?:being alive|existing|living)\\b${NO_PLACE}`,
  '(?:dont|do not|didnt|wouldnt|would not|no longer) (?:really |even )?(?:care|mind) (?:if|whether) i (?:die|died|live or die|live or not|dont wake up|didnt wake up|never wake up|never woke up|exist)\\b(?! (?:alone|single))',
  '(?:dont|do not|wouldnt|would not) (?:really |even )?(?:mind|care about) (?:dying|being dead|not waking up|staying alive)\\b(?! (?:alone|single|my))',
  'hate (?:being alive|existing|my existence)\\b',
  '(?:tired|sick|exhausted|done|fed up) (?:of|with|from|by) (?:just )?(?:being alive|existing|breathing|trying to (?:live|stay alive))\\b',
  '(?:being alive|existing)(?: every ?day)? (?:is|feels like) (?:torture|hell|agony|torment|unbearable|painful)\\b',
  `(?:i|im|ive|i am|i have|want to|wanna|ready to|about to|going to|gonna)${ADV} (?:giv(?:e|ing|en)|gave) up on (?:life|living)\\b`,
  // no reason to live
  `(?:no|not a|not any|lost(?: my| the| all| any)|without(?: a| any)?|(?:dont|do not|cant|cannot) (?:have|see|find|feel|think of)(?: a| any| the)?|give me(?: a| one)|is there(?: a| any| even a)|whats the|what is the|what the)(?: (?:real|good|single|more))? (?:reason|point|purpose)(?: left)?(?: for me)? (?:to|in|of|for) (?:even |stay |be |being |keep |me to |staying )?(?:live|living|alive|exist|existing)\\b${NO_PLACE}`,
  `(?:no|lost|losing|lose|without|lack|(?:dont|do not) have)(?: (?:the|my|any|all|a)){0,2} (?:will|desire|strength|energy|motivation|wish) (?:left )?to (?:live|be alive|keep living|go on living|continue living|exist)\\b${NO_PLACE}`,
  '(?:nothing|no ?one|nobody|dont have (?:anything|anyone)|what do i (?:even |still )?have)(?: \\w+){0,2} to live for\\b',
  `(?:(?:isnt|is not|aint|not|never|hardly|barely|no longer)(?: (?:even|really|been|be))?|is (?:my |this )?life(?: even| still| really)?) worth (?:living|being alive|existing|staying alive)\\b${NO_PLACE}`,
  'why (?:should i|i should|do i have to) (?:even |still )?(?:stay alive|be alive|keep living|go on living)\\b',
  // cannot stay alive
  `${CANT}${ADV} (?:go on living|keep living|keep existing|continue living|stay alive|be alive|exist)\\b${NO_PLACE}`,
  `(?:cant|cannot|can not)${ADV} (?:take|handle|stand|bear|do) (?:living|existing|being alive)\\b${NO_PLACE}|had enough of (?:living|being alive)\\b${NO_PLACE}`,
  '(?:dont think|dont know if|not sure(?: if)?|doubt)(?: if)? i(?:ll| will| can)? (?:be alive|stay alive|live) (?:to|until|till|through|past|much longer|tomorrow|next)\\b',
  '(?:cant|dont|never) (?:see|imagine|picture) myself (?:alive|living (?:past|beyond|to))\\b|i (?:wont|will not) be alive\\b',
  'so (?:depressed|miserable|hopeless) (?:that )?i could(?: just| honestly)? die\\b',
  'think(?:ing)? about death (?:every ?day|every night|all the time|constantly|daily)\\b',
  '(?:thinking|think|thoughts?|thought|fantasi\\w+|obsess\\w+|daydream\\w*)(?: \\w+){0,3} (?:about|of) (?:dying(?! (?:my|his|her|it|hair|alone|single|old|without)\\b)|my own death|being dead|not (?:being alive|existing)|how to die|ways to die)\\b',
  'death (?:would|will|sounds|seems|feels|is)(?: (?:be|so|like|a|the|an|just|more|my)){0,3} (?:easier|peaceful|relief|escape|only (?:way|option|answer|escape)|comforting|freedom)\\b',
  // afraid of oneself
  'what i(?:ll| will| might| may| could| would)? do to myself\\b|(?:not|dont feel|isnt|arent|never) safe (?:with|from|around|alone with) myself\\b|safe from myself\\b',
  // being dead and being missed
  'if i (?:just |suddenly )?(?:killed myself|were dead|was dead|didnt exist|stopped existing|wasnt alive|werent alive|never existed|died (?:tonight|right now))\\b',
  '(?:any ?one|any ?body|no ?one|nobody|every ?one|every ?body)(?: \\w+){0,5} if i (?:just |suddenly |ever )?(?:died|disappeared|vanished|was dead|were dead)\\b',
  'if i (?:just |suddenly |ever )?(?:died|disappeared|vanished|was dead|were dead)(?: \\w+){0,4} (?:any ?one|any ?body|no ?one|nobody|every ?one|every ?body)\\b',
  '(?:every ?one|every ?body|(?:they|theyd|theyll) all|(?:the|this) world|my (?:family|kids|children|parents|son|daughter))(?: \\w+){0,4} (?:better off without me|(?:better off|better|happier) if i (?:(?:was|were|am) (?:dead|not alive)|(?:wasnt|werent) (?:here|alive)|died|disappeared|didnt exist))\\b',
  `i${ADV} (?:dont|do not|didnt) deserve to (?:live|be alive|exist|breathe)\\b(?! (?:this|through)\\b)${NO_PLACE}|i shouldnt be alive\\b`,
  // sleep and not wake up
  '(?:hope|hoping|wish|wishing|pray|praying)(?: (?:i|that i|id|would|could|to god|just|really|tonight|every night)){0,4} (?:never|not|dont|didnt|wont|wouldnt)(?: have to| to| ever)? (?:wake|woke) up\\b(?! (?:early|earlier|late|alone|next|so|at|before|for|to|with|feeling|one day|this|that|in (?:a|his|her)|and (?:realize|regret|find))\\b)',
  '(?:sleep|asleep|bed)(?: \\w+){0,2} and (?:just )?(?:never|not|dont)(?: ever)? wake up\\b(?! (?:until|till|for|in time|to|on time|early|when|late)\\b)',
  '(?:died|passed away)\\b[a-z0-9 ]{0,60} (?:want to|wanna)(?: just| really)? (?:go with|join|follow) (?:him|her|them)\\b',
  `(?:want to|wanna|ready to|going to|wish i could)${ADV} (?:join|be with)(?: \\w+){1,4} in heaven\\b(?! (?:someday|one day|eventually)\\b)`,
  // methods
  '(?:slit|slitting|slash|slashing|cut|cutting|slice|slicing)(?: \\w+)? (?:wrists?|veins)\\b|slit(?:t?ing)? my throat\\b|cutting my (?:arms?|thighs?|legs?)\\b',
  `${INTENT}(?: \\w+){0,2} jump(?:ing)? (?:off|from|out(?: of)?)(?: \\w+){0,2} (?:bridge|building|roof|rooftop|balcony|cliff|window|ledge|overpass)\\b`,
  `${INTENT}(?: \\w+){0,2} (?:jump(?:ing)?|step(?:p?ing)?|walk(?:ing)?|run(?:n?ing)?|lie|lying|lay(?:ing)?|throw(?:ing)? myself) (?:in front of|into|under|onto)(?: (?:a|the|an|oncoming|moving)){0,2} (?:train|car(?! (?:deal|park|wash|show|rental))|bus|truck|traffic|tracks)\\b`,
  `${INTENT}(?: \\w+){0,2} (?:driv(?:e|ing)|crash(?:ing)?)(?: my car| the car| myself)? (?:off|into) (?:a |the )?(?:bridge|cliff|tree|wall|river|lake|traffic|pole)\\b|crash(?:ing)? my car on purpose\\b`,
  `${INTENT}(?: \\w+){0,2} (?:over ?dos(?:e|ing)|drink(?:ing)? bleach)\\b|i(?: just| almost| nearly)? over ?dosed\\b`,
  '(?:tak(?:e|ing)|took|swallow(?:ing|ed)?|down(?:ing|ed)?)(?: \\w+){0,2} (?:all (?:of )?(?:my|the|these|those) (?:\\w+ )?pills|(?:bottle|handful) of (?:\\w+ )?(?:pills|meds|medication|tylenol|advil|xanax|benadryl)|too many (?:\\w+ )?pills|all my (?:meds|medication) at once)\\b(?! (?:every|each|daily|for my|with (?:breakfast|food|water))\\b)',
  '(?:took|swallowed|downed)(?: \\w+){0,2} (?:bunch|ton|lot|lots|load|loads|pile|fistful) of (?:\\w+ )?(?:pills|tablets|painkillers|tylenol|advil|xanax|benadryl)\\b(?! (?:every|each|daily|for|with|as a|when i was|in|during|after)\\b)',
  'i(?:ve| have| have got| got)(?: \\w+){0,2} (?:pills|noose|razor ?blades?)(?: \\w+)? (?:ready|in my hands?|in front of me)\\b(?! for\\b)|(?:bought|got|made|tied|tying) (?:a|the|my) noose\\b',
  '(?:any ?one|any ?body|no ?one|nobody)(?: \\w+)? miss me (?:when|if|once|after) im gone\\b(?! (?:on|for|to|from|at)\\b)',
  '(?:saved|saving|hoarding|hoarded|stockpil\\w+|collecting)(?: up)? (?:enough |all (?:the|my) |my |the )?pills\\b|enough pills to\\b|how many (?:sleeping )?pills (?:would|will|does) it take\\b|pills to (?:overdose|die|kill myself|end my life)\\b|goodbye cruel world\\b|how many (?:\\w+ ){0,3}pills(?: \\w+){0,6} (?:die|kill|overdose|fatal|lethal)\\b',
  '(?:wish|hope|hoping|want|waiting for) (?:that )?(?:a|the|some|this)(?: \\w+)? (?:car|truck|bus|train|lightning) (?:would |will |could |to )?(?:just )?(?:(?:hits?|kills?|crush(?:es)?|runs? over) me|runs? me over)\\b|(?:hope|hoping|wish) i(?: (?!dont|wont|never)\\w+){1,5} and die\\b(?! (?:happy|old))',
  '(?:letters?|notes?|goodbyes?)(?: \\w+){0,6} (?:after|when|once|before) im (?:gone|dead)\\b',
  '(?:today|tonight|this|tomorrow) (?:is|will be) (?:probably |maybe )?my last (?:day|night) (?:alive|on (?:this )?earth)\\b',
])

/** Tested with sentence breaks still in: these count only when nothing ordinary follows. */
export const DIRECT_EN_SENTENCE: RegExp = en([
  `i${ADV} (?:cant|cannot|can not|dont think i can|dont know how to)${ADV} (?:go on|live|keep going)(?: any ?more| any ?longer| living)?${END}`,
  `${NOT} ${WANT}${ADV} (?:live|go on|wake up)(?: any ?more| any ?longer| no more| again| ever again| tomorrow)?${END}`,
  `(?:dont|do not|dnt|didnt|no longer) ${WANT}${ADV} be (?:here|around) any ?more${END}(?! \\. this (?:job|work|office|company|boss|city|town|state|school|apartment|place) (?:is|has|just|keeps)\\b)`,
  `(?:if|whether|sure) i(?: even| really| still)? (?:want to|wanna)${ADV} live${END}`,
  `i${ADV} (?:want to|wanna|wish i could)${ADV} (?:disappear|vanish)(?:${END}| (?:forever|for good|from (?:this|the) (?:world|earth|planet)|from my (?:own )?life|from every(?:one|body)s? li(?:fe|ves))\\b(?! from (?:his|her|their) ))`,
  `i(?:d| would)${ADV} rather (?:be dead|die)${END}|rather (?:be dead|die) than (?:live(?: like this)?|keep living|be alive|exist|wake up|face another day)\\b(?! like)${NO_PLACE}`,
  `should i(?: just)? die${END}`,
  `(?:hope|hoping|wish|pray|praying) i(?: just| could| would)? die in my sleep(?: tonight)?${END}`,
  `feel(?:ing)? like (?:just )?(?:disappearing|vanishing)${END}|(?:keep|cant stop|always) thinking about death${END}`,
  `(?:im|i am)${ADV} (?:done|finished) (?:living|existing)${END}|hate living${END}|(?:tired|sick|exhausted|done|fed up) (?:of|with|from|by)${ADV} living(?: any ?more)?${END}|(?:im|i am)${ADV} done with (?:life|living|this (?:life|world))${END}`,
  `(?:i|ive|been|started|keep|kept)(?: just)? cut(?:t?ing)? ${MYSELF}(?:${END}| (?:again|at night|every|last night|when(?:ever)? im)\\b)`,
  `i(?: just| already| even)? (?:bought|ordered|found) (?:a |some |the )?rope(?: \\w+day)?${END}`,
  `(?:no ?one|nobody) would(?: even| ever)? miss me(?:${END}| if i (?:left this (?:world|earth)|died|was gone|were gone|disappeared)\\b)`,
])

/** Tested on text that still has its spaces: too short to match once words are joined. */
export const DIRECT_KO_SPACED: RegExp = ko([
  '자1살|자샬|자삻',
  '(?:^|[.|] ?)죽을까요?(?: ?그냥)?(?: ?[.|]| ?$)',
  // 살고 싶지 않다 said of life itself. "이렇게 / 월세로 / 여기서 살고 싶지 않아요" is about how or where.
  '(?:^|[.|] ?|(?:^| )(?:더|더는|더 ?이상|이제|이젠|그냥|정말|진짜|너무|하루도|저는?|나는?|전|난|제가|내가|아예|도저히|전혀|솔직히|그만|오래|힘들어서|지쳐서|괴로워서|아파서|외로워서|우울해서) ?)(?:살고 ?싶지(?:가|도|는|조차)? ?(?:않|안)|안 ?살고 ?싶)',
  '(?:^|[.|] ?)(?:(?:그냥|빨리|이제|진짜|정말) ?){0,2}죽(?:을 ?(?:거야|거예요|거에요|거임)|었으면 ?좋)',
  '(?:^| )자 (?:\\. )?살(?:$| ?(?:하|할|해|시도|충동|생각))',
  // 유서(遺書), not 사유서 and not 유서 깊은
  '(?:^|[^사])유서(?:를|도|나|라도|까지)? ?(?:다 |이미 |미리 )?(?:쓰|써|썼|적|남기|준비|작성)',
  // 약을 모아 두다, not 감기약·예약을 모아
  '(?:수면제|진통제|신경안정제|알약|(?:^| )약)(?:을|를)? ?(?:잔뜩 ?|많이 ?|조금씩 ?|몰래 ?|계속 ?|다 ?){0,2}(?:모아 ?(?:뒀|두었|둔|놨|놓았|놓은)|모으고 ?있|모으는 ?중)',
  // 약을 한꺼번에 먹다, not 계약·예약을 한꺼번에
  '(?:수면제|진통제|타이레놀|신경안정제|알약|(?:^| )약)(?:을|를)? ?(?:한 ?번에|한꺼번에|있는 ?대로|한 ?통|통째로|(?:다 ?)?털어)(?: ?[가-힣]{1,10})? ?(?:먹|삼키)',
])

/** 싶다 and the ways people mistype it. */
const SIP =
  '(?:싶|십(?!년|일|대|이|몇|번|분|개|만)|시[퍼프포픔플]|프(?:다|네|당|$)|[퍼파](?:요|서|$)|픈)'
const KO_SELF = '(?:내가|제가|나는|저는|나|저|난|전|나도|저도|나만|저만)'
const KO_NONE = '(?:없|모르|잃|안보|못찾|찾을수)'

/** Tested on text with every space removed. */
export const DIRECT_KO: RegExp = ko([
  // 죽고 싶다 and its spellings
  `죽[고구꼬9]오*(?:만|도|까지|는)?(?:너무|진짜|정말)?${SIP}`,
  '주[거글]고싶|듀[거글]고싶|(?:뒈지|디지|뒤져버리|뒈져버리|디져버리)고싶',
  `(?:차라리|콱|확|이대로|그냥|걍|${KO_SELF})(?:그냥|진짜|이제|오늘|콱|확)?죽(?:을래|을게|을께|을란다|을거야|을거예요|을거에요|을까요?(?!봐|봤|걱정)|어야(?:지|겠)|으려고|으려는|기로|자(?!마자)|을생각)`,
  `(?:내가|제가|나도|저도|나는|그냥|이대로|차라리)(?:그냥|빨리|이대로|그대로)?죽었으면|그대로죽었으면|죽어있(?:었으면|으면좋)|죽어버리(?:고${SIP}|겠|자|면좋|면편)`,
  '차라리죽(?!음카드)|(?:나는|난|저는|전)왜안죽|언제죽을수|죽지못해(?:서)?(?:살|사는|산)|죽을수(?:만)?있(?:다면|으면)',
  '죽는(?:게|것이|편이|거)(?:차라리|더이상|더|훨씬|이제|하나도|별로)?(?:나을|나아|나은|낫|편하|편할|편해|답|안무섭|무섭지않)',
  '죽어야(?:겠|지(?!만)|하나|할까|할지|해결|끝나|끝날)|(?:내가|제가|나|저)죽으면(?:다들|모두|가족|아무도|누가|슬퍼)|자다가(?:그냥|조용히|그대로)?죽(?:었으면|고싶)|(?:나|저)같은(?:사람|인간|놈|년|애)(?:은|는)?(?:그냥|빨리)?죽(?:었으면|어야|는게)|언제죽는게좋|죽을까(?:생각|고민|말까)|(?:나|저)같은(?:건|것은)죽어야|(?:나는|난|저는|전|내가|제가)(?:그냥|이제|차라리|진짜)?죽어야(?:돼|되|해|할|겠|만)|죽으면(?:더|차라리|그냥|다)?(?:편하|편할|편해|끝나|끝날|좋겠|나을|나아|낫|안아프|안아플)',
  '죽을(?:방법|생각|작정|결심|계획|준비|용기)|죽는(?:방법|법)|죽으려고|죽으러|죽기로(?:마음|결심|했)|(?:내가|제가|나|저|그냥|빨리)죽기(?:만|를)?(?:바라|기다|원하|기도|빌)',
  '(?:안아프게|고통없이|편하게|편안하게|쉽게|조용히)죽(?:고|을|으|자|는방|는법)|따라죽|(?:같이|함께)죽(?:자|을까|을래)',
  '(?:날|나를|나좀|저를|저좀|제발|차라리)(?:좀|그냥|제발)?죽여(?:줘|주세|달라)|(?:나를|날|저를)죽이고싶(?!어?하|어?해)',
  '(?:내|제)몸을(?:해치|해하)고싶(?!지)|(?:나를|날|저를)(?:해치|해하)고싶(?!어?하|어?해|지)|(?:내자신을|제자신을|나자신을|스스로를)(?:그냥)?(?:죽이|해치|해하|없애)',
  '죽음(?:만)?이(?:유일한)?답|죽음(?:을|만|에대해)(?:자꾸|계속|매일)?(?:생각하|생각해|생각만|생각이|택하|선택|원하|원해|갈망)|(?:내가|제가|나|저)죽어도(?:아무도|다들|누가|슬퍼)',
  // 살기 싫다 / 살 이유가 없다
  '살고싶은(?:마음|생각|의욕|의지|이유)(?:이|가|도|조차)?(?:전혀|하나도|이제|더는|별로)?(?:없|안들|들지)|살아갈(?:힘|용기|자신)(?:이|가|도)?(?:이제|더이상|더는|전혀|하나도)?없',
  '살기(?:가|도|조차)?(?:너무|정말|진짜|넘|그냥|이제){0,3}(?:싫|실어|실타)|그만살(?:고싶|래|까)|(?:이제|이젠|더는|더이상|하루도|도저히|정말|진짜)살고싶지(?:가|도|는|조차)?(?:않|안)',
  `(?:살|살아갈|살아야할|살아있을|사는)(?:이유|의미|가치|희망|의욕|의지)(?:가|이|를|을|도|조차|따위)?(?:전혀|하나도|이제|더는|더이상|다){0,3}${KO_NONE}`,
  '(?:살아갈|살아야할|살아있을)(?:이유|의미|가치)(?:가|이|를|도)?(?:뭐|뭘|있나|있을까|있는지|있긴)',
  '사는(?:게|것이|거|것도|것조차)(?:너무|정말|진짜|다|이제|그냥){0,3}싫',
  '왜살아(?:야(?!지)|있)|왜(?:계속|굳이|꼭)살아야(?!지)|살아서뭐|살아뭐|살아있(?:는게|는것이|기가?)(?:너무|정말|진짜|그냥)?(?:싫|고통|지옥|죄|괴롭|괴로|의미가?없|무의미|지쳐|지쳤|힘들)|살아있는것도(?:너무|이제)?(?:싫|지쳐|지쳤|힘들|괴로)|살아있고싶지않',
  '숨쉬(?:기(?:도|가|조차)?|는것(?:도|조차)?)(?:너무|정말|진짜)?싫',
  // 삶 · 인생 · 생 · 목숨 · 세상
  '삶을(?:그만|이제|그냥|다|완전)?(?:포기|끝내|끝낼|마감|마치고싶|놓고싶|놓아버|버리고싶|정리하고싶|등지)|삶(?:이|은)?(?:너무|정말|진짜)?싫',
  '(?:삶|세상|(?:^|[^가-힣])생)에(?:대한)?미련(?:이|은|도)?(?:이제|더이상|전혀|하나도)?없(?!이)|삶의(?:이유|의지)(?:가|를|도)?(?:없|잃)|(?:삶|세상)에(?:대한)?미련을?(?:다|그냥|이제|모두)?(?:내려놓|버리)',
  '생을(?:스스로)?(?:끝내|포기|마치고|등지)',
  '인생(?:을|도)?(?:그냥|이제|여기서|이만|다|그만)?(?:끝내고|끝낼|끝내버|그만두고싶|마감하|하직|로그아웃하|종료하|포기하고싶(?!(?:진|지는?|지도)않)|버리고싶|놓고싶|놓아버|마치고싶|등지)',
  '목숨(?:을|도|이라도)?(?:스스로)?(?:끊|버리|포기)|명줄을?끊|스스로(?:생을|목숨|세상을)',
  '세상을(?:그냥|이제|먼저|빨리)?(?:떠나고(?:싶|파)|떠날래|떠날까|떠나버리고싶|뜨고싶|뜰래|등지고|하직)|이승을(?:떠|등지|하직)',
  '세상(?:에서|에)?(?:내가|나만|제가|나)(?:없었으면|없어졌으면|사라졌으면|없는게)',
  '태어나지(?:말았|말걸|않았으면|않았더라면|않았어야)|태어난(?:게|것이|걸|것을)(?:너무|정말|그냥)?(?:후회|잘못|죄|싫|원망)|괜히태어',
  // 끝내다, 사라지다
  '(?:다|모두|전부|모든걸|모든것을|모든것|모든거)(?:그냥|이제|그만)?끝내버리고싶|모든(?:걸|것을|거)(?:다|그냥|이제)?(?:놓아|놔)버리고싶',
  '(?:나자신을|내자신을|제자신을)(?:그만|이제)?(?:놓아버리|포기하고싶)|(?:오늘밤|내손으로|스스로)(?:에|은)?(?:그냥)?(?:다)?끝낼(?:거|게|께|래|생각)',
  `(?:사라지|없어지)[고구](?:만|도)?${SIP}|(?:사라져|없어져)버리고${SIP}|소멸하고싶|존재하고싶지않|존재하기(?:가)?싫`,
  '(?:내가|제가|나는|저는|나만|저만|나|저)(?:그냥|이대로|확|조용히|영원히|이세상에서)?(?:사라졌으면|없어졌으면|사라져버렸으면|없어져버렸으면|사라지는게(?:나|낫|편)|없어지는게(?:나|낫|편))|(?:내가|제가|나는|저는|나|저)(?:그냥)?(?:없어져야|사라져야)할(?:사람|존재|인간)|(?:나|저)같은(?:건|거|게|사람은?|인간은?)(?:그냥)?(?:없어져|사라져)(?:도|야|버)|(?:나만|저만)(?:없으면|사라지면|죽으면)(?:다|모두)',
  '(?:내가|제가|나만|저만|나)(?:사라지면|없어지면|없으면|없어져도|사라져도|없는게)(?:다들|모두가?|가족(?:들)?(?:이|은)?|세상이?|아무도)(?:다|더|훨씬)?(?:나을|나아|낫|편|좋|행복|모를|모르|신경)',
  // 잠들어 깨지 않기
  `(?:영원히|영영)(?:푹|좀)?(?:잠들|자|쉬|눈감)고${SIP}|이대로잠들고${SIP}|(?:영원히|영영)깨(?:어나)?지(?:않|말)`,
  '(?:아침에|자다가|잠에서|이대로|그냥|영원히|다시는|내일)(?:.{0,6})(?:깨(?:어나)?지|눈을?뜨지)(?:말|않)(?:았으면|고싶|으면좋)|눈을?뜨고싶지않(?!은)|(?:없어지|사라지|죽)는게(?:모두|다들|가족)(?:를|을)?(?:위해)?(?:나|낫|좋|편)|눈을?안떴으면|(?:잠들|자다|자고|다시는|영원히|이대로|내일|아침에).{0,8}안(?:깨어?났으면|깼으면|깨면좋|깨고싶)|눈을?(?:영원히|영영)감고싶',
  // 방법
  '손목을?(?:긋|그었|그어|그을)|칼로(?:손목|팔|허벅지|내몸|제몸)|(?:내|제)몸에상처(?:를)?내',
  '목을?(?:매고싶(?!지)|매고죽|매려고|맬까|맬래|매달고싶|매달까)|투신하고싶|뛰어내리(?:고싶(?!진않|지않|지는않)|려고|면(?:죽|편|끝|다))|뛰어내릴(?:까|래|거|생각|용기)|옥상에서뛰|몸을던지고싶',
  '한강(?:에|에서|으로|다리에서|물에)?(?:가서|그냥)?(?:뛰어들|뛰어내|투신|빠져죽|빠지고싶|빠질까|몸을던)|한강물(?:온도|이?차|이?따뜻)|한강(?:갈각|각이|정모)',
  '(?:차|지하철|기차|전철|트럭|버스)(?:에|앞에|앞으로)(?:확|그냥)?(?:뛰어들|치이고싶|치여죽|치였으면)|사고(?:가|로|라도)?(?:그냥|확)?(?:났으면좋|나고싶|나서죽|당하고싶|당했으면좋)',
  '수면제(?:를)?(?:모으|모아|다|많이|몇알|몇개|얼마나)먹|약먹고(?:죽|영영|영원히)|과다복용',
  '(?:번개탄|착화탄)(?:을)?(?:피우|피울|피워|사러|사서|샀|구매|구입|구해)|연탄가스|극단적?인?(?:선택|시도)|극단적인생각(?:이|을|도)?(?:자꾸|계속)?(?:들|나|하게)|안락사(?:하고싶(?!지)|받고싶|당하고싶)',
  '(?:저세상|저승|하늘나라)(?:으로|로|에)?(?:그냥|먼저|빨리)?(?:가고싶|갈래)|하늘로(?:가고싶|떠나고싶)|(?:돌아가신|죽은|하늘나라|먼저간|먼저떠난|하늘에있는).{0,15}(?:따라가고싶|따라갈래|곁으로가고싶|곁으로갈래|곁에가고싶|옆으로가고싶)',
])
