/**
 * 긴 메모만 아는 낱말 — 사람들이 실제로 치는 말('금전운', '공무원시험', 'move to Austin', 'im broke'). 짧은 메모는 모르는
 * 질문에 메모를 주지 않지만 긴 메모는 두루의 목록을 주고 때도 두루의 것으로 센다. 그래서 낱말 하나를 모르면 같은 바람에
 * 다른 때를 말한다. 주제의 차례와 규칙은 kind.ts 에 있다. 순수.
 */
import type { SoloTopic } from '@/lib/destiny/mustTell/kind'

export const re = (...parts: string[]) => new RegExp(parts.join('|'), 'i')
/** 한 글자 낱말 — 앞이 한글이면 다른 낱말의 끝이다('사돈', '꿀잠'은 따로 받는다). */
export const START = '(?<![가-힣])'

const MATE = '(?:남편|아내|와이프|신랑|신부|배우자|색시)'
/** 아직 만나지 않은 짝 — '제 남편은 언제 만나요?', 'When do I meet my wife?'. 이미 결혼한 사람의 말이 아니다. */
export const FUTURE_SPOUSE = re(
  `미래의?\\s*${MATE}|${MATE}(?:이|가|감이)?\\s*될|${MATE}(?:감)?[을를은는이가]?\\s*(?:언제|어디서?|몇\\s*살)[^.?!\\n]{0,8}?(?:만나(?!고\\s*있|[^.?!\\n]{0,4}[았었])|만날|나타[나날]|생[기길겨]|올까)`,
  "\\b(?:meet|find|marry)\\s+(?:my|a)\\s+(?:future\\s+)?(?:husband|wife|spouse)\\b(?!['’]s)|\\bfuture\\s+(?:husband|wife|spouse|partner)\\b",
  '\\b(?:who|what)\\s+(?:will|would|does|is\\s+going\\s+to)\\s+my\\s+(?:husband|wife|spouse)\\s+(?:be|look)\\b|\\bwill\\s+i\\s+(?:ever\\s+)?have\\s+a\\s+(?:husband|wife)\\b|\\bsome(?:one|body)(?:\\W)?s\\s+(?:wife|husband)\\b',
  '\\b(?:who|(?:what|which)\\s+(?:kind|type|sort)\\s+of\\s+(?:person|people|guy|girl|man|woman|partner|husband|wife))\\s+(?:will|would|do|am|should)\\s+i\\s+(?:[a-z]+\\s+){0,3}(?:marry(?:ing)?|end\\s+up\\s+with)\\b'
)
/** 다시 하는 결혼 — 이혼을 함께 말해도 앞으로의 결혼을 묻는다. */
export const WED_AGAIN = re(
  '재혼',
  '\\b(?:re-?marr(?:y|ied|iage|ying)|(?:marry|married)\\s+again|second\\s+(?:marriage|wedding))\\b'
)

/** 늘 있는 몸의 불편 — 건강을 돌보는 이야기로 답하되, 때를 주면 '그때 낫는다'로 읽힌다. */
export const ACHES = re(
  `${START}허리(?!띠)|두통|${START}속이\\s*(?:안|쓰|더부|답답|울렁)|소화(?!기)|${START}(?:어깨|무릎|관절|손목|발목)|${START}목이\\s*(?:아|뻐|결)|(?:술|담배)[을를도]?\\s*(?:(?:언제쯤?|좀|이제|꼭)\\s*)*끊|금연|금주|갱년기|머리(?:카락|숱)?[가이]?\\s*(?:(?:자꾸|많이|너무|계속)\\s*)*빠[지져질졌]|탈모|여드름|${START}피부(?!과)`,
  '\\b(?:(?:my|lower|bad)\\s+back\\s+(?:hurts?|aches?|pain|is|has|still)|back\\s?(?:pain|ache)|knees?|headaches?|(?:my|upset)\\s+stomach|stomach\\s?ache|(?:los(?:e|ing)|falling)\\s+(?:my\\s+)?hair|hair\\s+(?:loss|is\\s+falling)|(?:quit|stop|give\\s+up)\\s+(?:drinking|smoking|vaping|alcohol|cigarettes)|acne|menopause|(?:shoulder|neck|joint)s?\\s+(?:hurts?|pain|aches?))\\b'
)

/** 주제마다 더 아는 말. */
export const MORE: Partial<Record<SoloTopic, readonly string[]>> = {
  wedding: [
    WED_AGAIN.source,
    `예식|웨딩|혼수|시집\\s*장가|${START}식은?\\s*(?:언제\\s*)?올[리릴려]`,
    '\\b(?:marrying|t(?:ie|ying)\\s+the\\s+knot|bride|groom|fianc[eé]e?|get\\s+hitched|(?:the|a|my)\\s+ring|ring(?=\\s*(?:when|[?.!]|$)))(?![a-z])',
  ],
  love: [
    `애정|이성\\s*(?:운|친구|을?\\s*만나|문제|관계)|${START}짝[을이은]?\\s*(?:(?:언제|어디서?)\\s*)?(?:만나|만날|생[기길겨]|나타|있을|있긴)|${START}(?:제|내|저의|나의)\\s*짝|맞선|${START}선\\s?(?:을\\s*)?(?:볼|봤|봐|본|보(?!이|여|다))`,
    `(?:좋아하는|맞는|(?:마음|맘)에\\s*드는|끌리는|관심\\s*(?:있는|가는))\\s*(?:애|분|남자|여자|오빠|누나|형|언니|친구|선배|후배|동료|직원)|소개로\\s*만|소개\\s*(?:받은|해\\s*준)\\s*(?:분|사람|남자|여자)|(?:헤어진|전에\\s*만나던|사귀던|만나는)\\s*(?:사람|남자|여자|애|분|그)|(?<!(?<!남자\\s?|여자\\s?)친구[들를을도]?\\s?(?:[가-힣]{1,3}\\s)?)사[귀겨]|데이트|남사친|여사친|구남친|구여친`,
    '(?:(?:마음|맘)에\\s*드는|끌리는|관심\\s*(?:있는|가는))\\s*사람|재결합|헤어(?:졌|진\\s*지)|(?:나쁜|이상한)\\s*(?:남자|여자)|(?:나쁜|이상한)\\s*(?:사람|애|놈)[들한테만을를]{0,3}\\s*(?:만|끌|꼬|엮)|똥차(?!\\s*를?\\s*(?:바꾸|바꿀|팔|폐차|고치|고칠|수리))|(?:남자|여자)\\s*복',
    '\\b(?:(?:wrong|bad|toxic|unavailable)\\s+(?:guys?|men|man|women|woman|girls?|boys?|person)|(?:keep|always)\\s+attracting|fall(?:ing)?\\s+for(?!\\s+(?:(?:an?|another|the|this|every|any|such|their|his|her)\\s+)?(?:scams?|tricks?|traps?|lies?|fakes?|it)\\b)|(?<!\\b(?:family|class|school)\\s)reunion|(?:way|chance)\\s+back\\s+(?:for\\s+us|together))\\b',
    `${START}바람\\s*(?:[을은]\\s*)?(?:났|나서|[피폈핀])|외도|불륜`,
    `(?:좋은|어떤|괜찮은|새로운|새)\\s*(?:사람|분|남자|여자)[을를도이]?\\s*(?:언제\\s*)?만[나날났]|${START}(?:누구|누군가)[을를]?\\s*만[나날]|(?:사람|남자|여자|걔)[은는이가]?\\s*(?:나|저)[를에]\\s*(?:대해\\s*)?어떻게\\s*생각|${START}(?:나|저|절)[를]?\\s*좋아(?:할까|하나|하는\\s*(?:걸까|건가|거|것|지))`,
    '\\b(?:(?:single|alone)\\s+(?:forever|for\\s+(?:life|good|ever)|again)|(?:be|end\\s+up|die|stay)\\s+(?:single|alone)|(?:a|on|first|second|our|my)\\s+dates?(?!\\s+(?:for|of|to|with\\s+destiny))\\s*(?:on|this|with|tonight|tomorrow|night|[?.!]|$)|go(?:ing)?\\s+on\\s+dates?|should\\s+i\\s+date|to\\s+date(?=\\s*(?:[?.!]|$))|ask(?:ed|ing)?\\s+(?:him|her|me|them)\\s+out|situationship|talking\\s+stage)(?![a-z])',
    '\\b(?:back\\s+with\\s+(?:him|her|them|my\\s+(?:ex|bf|gf))|take\\s+(?:him|her|them)\\s+back|(?:he|she|they)\\s+(?:be\\s+)?(?:com(?:e|ing)\\s+back)|forgive\\s+(?:him|her)|trust\\s+(?:him|her)|leave\\s+(?:him|her)|cheat(?:s|ed|ing|er)?|ghost(?:ed|ing|s)|dumped|break\\s?up|broke\\s+up|heart\\s?(?:break|broken))\\b',
    '\\b(?:is|was|could|are)\\s+(?:he|she|they|this)\\s+(?:be\\s+)?(?:really\\s+|actually\\s+|even\\s+)?(?:the\\s+(?:right\\s+)?one|my\\s+(?:person|soul\\s?mate|match|twin\\s+flame))\\b|\\b(?:is|are)\\s+(?:he|she|they)\\s+(?:really\\s+)?right\\s+for\\s+me\\b|\\bthe\\s+one\\s+for\\s+me\\b|\\bright\\s+(?:guy|man|girl|woman|person)\\b|\\b(?:someone|somebody|anyone|(?:guy|girl|man|woman)\\s+right)\\s+(?:out\\s+there\\s+)?for\\s+me\\b|\\blove\\s+in\\s+20\\d\\d\\b|\\btwin\\s+flame|\\b(?:my\\s+)?(?:bf|gf)\\b',
    '\\bi\\s+(?:(?:really|kind\\s+of|sort\\s+of|think\\s+i)\\s+)?(?:like|love)\\s+(?:him|her|someone|somebody|(?:a|this|that)\\s+(?:guy|girl|man|woman|boy))\\b|\\b(?:he|she|they)\\s+(?:(?:really|even|still|might|actually)\\s+)?(?:likes?|loves?|misses?)\\s+me\\b|\\bhow\\s+i\\s+feel\\s+about\\s+(?:him|her)\\b|\\b(?:he|she)\\s+thinks?\\s+(?:of|about)\\s+me\\b|\\bwill\\s+we\\s+last\\b|\\b(?:tell|telling)\\s+(?:him|her)\\s+(?:how\\s+i\\s+feel|i\\s+(?:like|love))|\\bfeelings\\s+for\\b',
    // 'ok and love?' — 낱말 하나로 묻는 말. 'what do i love' 는 아니다.
    '(?<!\\b(?:i|you|we|they|to|would|my|people|do|in)\\s)\\blove\\s*[?.!]*\\s*$',
  ],
  money: [
    '생활비|형편|용돈|통장|적금|가계부|씀씀이|경제권',
    `금전|횡재|노후\\s*(?:준비|자금|대비|대책)|연금|${START}보증(?=[을을]?\\s*(?:서|섰|선|설|때문))|파산|신용\\s*(?:불량|등급|점수|회복)|한\\s?몫|목돈|떼돈|돈벌이`,
    '\\b(?:loans?|mortgages?|borrow(?:ing)?|bills|expenses|budget(?:ing)?|(?:joint|bank)\\s+accounts?|(?:split|share|pay)\\s+(?:the\\s+|our\\s+)?rent|spend(?:s|ing)?\\s+(?:so\\s+much|too\\s+much|money))\\b',
    '(?<!\\b(?:lost|found|dropped|forgot|left|stole)\\s+(?:my|the|his|her)\\s)\\bwallet\\b|돈벼락|살림살이',
    "\\b(?:(?:im|ive\\s+been|still|feel(?:ing)?|we['’]?re|are)\\s+(?:so\\s+|always\\s+)?broke|broke(?=\\s*(?:[?!]|$))|cash|millionaire|(?:a|make|made)\\s+millions?|bankrupt\\w*|credit\\s+(?:cards?|score)|(?:win|won|strike)\\s+(?:it\\s+)?big|windfall|well[\\s-]off|bonus|retirement\\s+(?:savings|fund|money|plan)|save\\s+(?:up|enough)|pay(?:ing)?\\s+(?:it\\s+|them\\s+)?off)\\b|\\${2,}",
  ],
  work: [
    '(?:어떤|무슨)\\s*일[이을]?\\s*(?:(?:저|나|제|내)(?:한테|에게|게|랑)?\\s*)?(?:(?:제일|가장|잘)\\s*)?(?:맞|어울|하면|해야)',
    `(?:맞는|어울리는)\\s*(?:일(?=[이을은]|\\s|$)|직업|직장)|${START}일이\\s*(?:(?:너무|많이|정말|진짜|요즘|자꾸)\\s*){0,2}(?:힘[들든드]|지[겨치쳐루긋]|싫|재미)|${START}일\\s*때문에|팀장|(?:부장|과장|대리|사장|이사)님|직장\\s*동료`,
    `${START}일할\\s*(?:수|때|데)|${START}일은(?:요|\\s*(?:어때|어떨|어떤|어떻))|${START}(?:내|제)\\s+일[은이도]?(?=\\s)|${START}(?:가게|[카까]페|식당|매장|점포)[를을는은도]?\\s*(?:(?:하나|같이|함께|둘이|새로|언제쯤?)\\s*)*(?:열|여는|연다|차[려리릴]|내[고도려면서]|낼|냈|시작|오픈|해(?=도|볼|보|서|요)|하(?:면|고\\s*싶|려|는\\s*[게거것])|할(?=\\s*(?:까|수|지)))|${START}장사(?=[를을는은도]?\\s|[하해할]|$)`,
    `알바|아르바이트|투잡|쓰리잡|자영업|${START}백수|해고|권고\\s*사직|구조\\s*조정|잘(?:렸|릴|리[면는나])|짤(?:렸|릴|리[면는나])|복직|휴직|은퇴|${START}정년|취준|이력서|자소서|${START}인턴(?!넷)|정규직|계약직|스카우트|스카웃|일거리|일감|폐업|${START}가게\\s*(?:문을?\\s*)?(?:닫|접|정리)|밥벌이|생계|(?:뭐|뭘|무엇을)\\s*(?:해\\s*)?먹고\\s*[살사]|먹고\\s*살\\s*(?:길|걱정|수)`,
    `치킨집|빵집|미용실|네일\\s*[샵숍]|편의점|분식집|술집|고깃집|꽃집|피시방|PC방|노래방|공방|${START}(?:샵|숍)[을를]?\\s|스마트\\s*스토어|쇼핑몰|(?:온라인|인터넷)\\s*(?:판매|장사|스토어)|(?:병원|학원|약국|의원)[을를]?\\s*(?:열|차[려리릴]|내[고도려면서]|낼|개원|오픈)|개원|${START}오픈(?=[을를은]?\\s*(?:할|해|하|은|$|[?.!]))|차릴(?=\\s*(?:까|수|때))`,
    `진급|(?:대리|과장|차장|부장|팀장)\\s*(?:달|될|되|승진)|사표|사직서|때려\\s?[치쳐]|천직|(?<!(?:이민|유학|비자|대출|이혼|입학|대학원?|학교|전세|보험)\\s*)서류[를]?\\s*(?:(?:[^\\s]{1,8}\\s*)?(?:넣|냈)|합격|탈락|통과|붙|떨어)|${START}장사가|매출|(?<!집에\\s*)손님[이도은]?\\s*(?:(?:뚝|너무|거의|많이|점점)\\s*)*(?:끊|없|줄|안\\s*[와오])|${START}망[할하][까면]`,
    "\\b(?:hand(?:ing|ed)?\\s+in\\s+(?:my|a)\\s+(?:notice|resignation)|(?:two\\s+weeks['’]?|my)\\s+notice|find(?:ing)?\\s+(?:any\\s+|new\\s+|steady\\s+)?work|(?:until|till|before)\\s+i(?:\\W?m|\\s+am)\\s+(?:working|employed)|hire\\s+me|land(?:ing)?\\s+(?:an?|the|this|that)\\s+(?:new\\s+)?(?:offer|gig|role)|job\\s+offers?|(?:get|got)\\s+an\\s+offer|(?:manager|lead|senior|director|supervisor|leadership)\\s+(?:role|position|title))\\b",
    '\\b(?:open|start|run)(?:n?ing)?\\s+(?:up\\s+)?(?:a|an|my|our)\\s+(?:own\\s+|new\\s+|small\\s+|little\\s+)?(?:[a-z]+\\s+)?(?:shop|store|cafe|café|restaurant|bakery|salon|studio|bar|gym|clinic)(?![a-z])',
    '\\bmy\\s+(?:own\\s+)?(?:shop|store|cafe|café|restaurant|bakery|salon)(?![a-z])',
    '\\b(?:retir(?:e|es|ed|ing|ement)|food\\s+trucks?|(?:for|make|earn)\\s+a\\s+living|self[\\s-]?employed|own\\s+boss|unemployed|layoffs?|part[\\s-]?time|full[\\s-]?time|nine\\s+to\\s+five|remote(?:ly)?\\s+(?:work|job)|work\\s+from\\s+home|online\\s+(?:store|shop)|etsy|shopify|sell(?:ing)?\\s+(?:[a-z]+\\s+)?online|work(?:ing)?\\s+for\\s+myself|work\\s+is|start(?:ing)?\\s+youtube|(?:does|will)\\s+work\\s+(?:look|go)|content\\s+creator|influencer|start\\s?up|(?:start|launch)(?:ing)?\\s+(?:a|my|our)\\s+(?:own\\s+)?(?:podcast|channel|brand|youtube|app|website|product|line)|(?:barber|nail|coffee|flower)\\s?(?:shop|salon))\\b',
    '\\b(?:be|become|becoming|being)\\s+an?\\s+(?:(?:good|great|full[\\s-]?time|professional|successful|registered)\\s+)?(?:nurse|teacher|doctor|lawyer|engineer|artist|writer|author|singer|musician|actor|actress|model|pilot|chef|baker|designer|programmer|developer|therapist|coach|realtor|manager|youtuber|streamer|photographer|entrepreneur|firefighter|police\\s+officer|cop|dentist|pharmacist|electrician|plumber|mechanic|accountant|vet|trainer|flight\\s+attendant|stylist|barber)\\b',
    '\\bis\\s+(?:teaching|nursing|coding|writing|acting|sales|law|medicine|tech|real\\s+estate|cooking|design|music|marketing|finance)\\s+(?:really\\s+)?(?:right|good|a\\s+good\\s+fit|a\\s+good\\s+idea)\\b',
    `^\\s*(?:(?:ok(?:ay)?|and|so|what\\s+about|how\\s+about|then|now|also)[\\s,]+)*(?:my\\s+)?work\\s*[?.!]*\\s*$|\\bwork(?:ing)?\\s+together\\b`,
  ],
  study: [
    // '운전면허 딸 수 있을까요?' 의 딸은 가족이 아니다. 시험 이름은 붙여 쓴다 — '공무원시험', '임용시험'.
    '(?:다시\\s*학교|학교\\s*다시)|면허|시험(?!관|\\s*삼아)|공무원|임용|토익|토플|아이엘츠|텝스|오픽|수강|학점|졸업|복학|휴학|자퇴|반수|재수(?=\\s*(?:를|하|할|해|중|생))|삼수|로스쿨|의대|약대|박사|석사|논문',
    "\\b(?:nclex|(?:the|my|take|taking|retake|pass)\\s+sats?|sats?\\s+(?:scores?|exam|test|prep|is)|^\\s*sats?(?=\\s*[?.!]*\\s*$)|gre|gmat|lsat|mcat|toefl|ielts|cpa|the\\s+boards|(?:driving|driver['’]?s?|road)\\s+(?:test|licen[sc]e)|(?:my|the|a)\\s+(?:test|certification|degree|thesis|major)|major\\s+in|majoring|graduat(?:e|ing|ion)|scholarship|homework|will\\s+i\\s+pass|(?:into|to|in)\\s+(?:high\\s+)?school)\\b",
  ],
  health: [
    ACHES.source,
    `${START}살[을이도]?\\s*(?:빼|뺄|빠|뺐|찌|쪄|쪘)|체중|몸무게|지쳤|쉬어도|쉬고\\s*싶|헬스장|필라테스|요가`,
    '\\b(?:(?:los(?:e|ing)|gain(?:ing)?)\\s+(?:some\\s+|my\\s+)?weight|my\\s+weight|work(?:ing)?\\s+out(?!\\s+(?:between|for|with|in\\s+the))|get\\s+(?:fit|in\\s+shape)|no\\s+energy|drained|worn\\s+out|(?:the|a)\\s+gym|(?:a|on\\s+a|my)\\s+diet)\\b',
  ],
  moving: [
    `${START}(?:집|방|아파트|빌라|오피스텔|주택)[은을도이]?\\s*(?:(?:언제쯤?|같이|함께|둘이|새로|먼저|빨리)\\s*)*(?:구[하해할]|사(?:는|도|야|면|고|려|서)|살\\s*(?:때|수|까|지)|보러|알아\\s*보|계약|팔|장만|마련)|청약|분양|새\\s?집`,
    `부동산|${START}(?:땅|토지|건물)[을를은도]?\\s*(?:(?:언제쯤?|지금|하나)\\s*)*(?:사[도고면려야서]|살\\s*(?:때|수|까|지)|구하|구해|팔|매입|매매)|${START}집은(?:요|\\s*(?:어때|어떨|어떻))|워홀|워킹\\s*홀리데이|${START}타지(?=에|로|\\s*(?:생활|살))|상경|${START}이주(?=[를을하할해]|\\s*(?:하|할|해))|자취`,
    `(?:해외|외국|지방|시골|서울|부산|대구|대전|광주|인천|제주도?|미국|캐나다|호주|일본|독일|영국|유럽|뉴질랜드|다른\\s*(?:나라|도시|동네))(?:에서?|으?로|에)?\\s*(?:나가(?:서)?\\s*|가서\\s*|올라가(?:서)?\\s*|내려가(?:서)?\\s*)?(?:사는|살(?!아\\s*(?:왔|남)|\\s*[빼뺄빠])|이주|정착|올라\\s?[가갈]|내려\\s?[가갈]|나[가갈])`,
    '\\b(?:(?:look(?:ing)?\\s+for|find(?:ing)?|found|get(?:ting)?|rent(?:ing)?|buy(?:ing)?|sell(?:ing)?|own(?:ing)?)\\s+(?:an?|our|my|the|another)\\s+(?:[a-z]+\\s+){0,2}(?:house|home|condo|apartment|flat|place)|new\\s+place|house[\\s-]?hunt\\w*)\\b',
    '\\b(?:mov(?:e|ing)|relocat\\w*)\\s+(?:back\\s+|down\\s+|up\\s+|out\\s+)?(?:to|in\\s+with)\\s+(?!(?:the\\s+|a\\s+)?(?:next|better|new\\s+(?:job|role|team|company|position|department)|different\\s+(?:job|role|team|company)|management|another\\s+(?:job|role|team|company|department|level))\\b)[a-z]|\\bmove\\s+back\\s+home\\b',
    '\\b(?:(?:should|will|can|could|do|would)\\s+(?:i|we)\\s+(?:ever\\s+|even\\s+|just\\s+)?|(?:time|year|month|season|want|ready|going|plan(?:ning)?|have|need)\\s+(?:for\\s+(?:us|me)\\s+)?to\\s+)move\\b(?!\\s+(?:in\\s+(?:together|with)|on|forward|past|up|fast|too|to\\s+(?:the|a)\\s+(?:next|new\\s+(?:job|role|team))))',
    `(?:서울|부산|대구|대전|광주|인천|제주도?|수도권|지방|시골|다른\\s*(?:도시|동네|지역))(?:으로|로)\\s*(?:옮[기길긴겨]|가서\\s*살)|제주도?\\s*가서\\s*살`,
    '\\bgo\\s+(?:and\\s+)?live\\s+in\\b|\\b(?:liv(?:e|ing)\\s+(?:abroad|overseas|somewhere\\s+(?:else|new)|in\\s+(?:another|a\\s+(?:different|new|big)|the\\s+(?:city|country|us|uk|states|suburbs)))|where\\s+(?:should|will|would|can|do)\\s+i\\s+(?:\\w+\\s+)?live|rent\\s+or\\s+buy|buy\\s+or\\s+rent|(?:buy(?:ing)?|sell(?:ing)?|own(?:ing)?)\\s+(?:some\\s+)?(?:land|property|real\\s+estate)|clos(?:e|ing)\\s+on\\s+(?:a|an|the|my|our)|(?:my|the|our|a)\\s+lease|home\\s?owners?)\\b',
  ],
  family: [
    `시누이?|며느리|${START}사위|조카|할머니|할아버지|손[주자녀](?!\\s*수)|${START}(?:이모(?!티콘|지)|고모|삼촌|사촌|친척|올케|형수|처제|처남|시동생|시엄마)|상속|유산|${START}(?:첫째|둘째|막내|큰애|작은애|애기|애들)`,
    '\\b(?:in\\s?laws?|(?:mother|father|sister|brother|parents)[\\s-]in[\\s-]law|grand(?:ma|pa|mother|father|parents?|kids?|son|daughter)|aunts?|uncles?|cousins?|nieces?|nephews?|step(?:mom|mother|dad|father|son|daughter|kids?)|relatives|inherit\\w*|teen(?:ager)?s?|toddler|little\\s+one|my\\s+(?:bro|sis))\\b',
  ],
}

/** 인생 전체나 먼 앞날을 달리 말한 것 — '총운', '말년운', '대운 언제 바뀌어요?'. */
export const FAR_AHEAD = re(
  `총운|종합운|말년|노년|${START}노후|초년(?!생)|중년|환갑|칠순|${START}대운[은이을]?\\s*(?:언제|바뀌|바뀐|어때|어떨|어떻|들어|좋)|평생\\s*운|${START}(?:내|제)\\s*(?:미래|앞날)[가는은]?\\s*(?:궁금|알)|앞으로\\s*(?:내|제)\\s*(?:삶|인생)|${START}(?:내|제)\\s*(?:삶|인생)[은이]?\\s*(?:앞으로\\s*)?(?:어떻|어때|어떨)`,
  "\\b(?:later\\s+(?:years|life|in\\s+life)|old\\s+age|when\\s+i['’]?\\s*(?:a?m)\\s+old|golden\\s+years|big\\s+picture|(?:how|what)\\s+(?:does|will|is)\\s+my\\s+life(?!\\s+(?:get|improve|change|partner|ever))|(?:ahead|in\\s+store)\\s+for\\s+me|luck\\s+cycles?)\\b"
)

// ─── 사람 ─────────────────────────────────────────────────────────────────────────────

/** 만난 곳으로만 말한 일터 — 'I like a guy at work', '회사에서 만났어요'. 일을 묻는 말이 아니다. 'propose a raise' 도 청혼이 아니다. */
export const MET_AT = re(
  '(?:회사|직장|학교|대학교?|학원|알바)\\s*에서\\s*(?=만[나난났]|알게)',
  '\\b(?:(?<=\\b(?:guy|girl|man|woman|someone|somebody|him|her|met)\\s)(?:at|from|through)\\s+(?:my\\s+)?(?:work|school|college)|(?<=\\bmet\\s)(?:in|at)\\s+(?:college|school)|propos(?:e|ed|ing|al)\\s+(?:for\\s+)?(?:an?|the|some|this|my)\\s+(?=(?:[a-z]+\\s+)?(?:raise|idea|budget|plan|project|change|deal|trip|business)\\b))\\b'
)
/** 친구 사이 — 짝이 아니라 사람들 사이에서의 나를 묻는다. */
export const FRIENDS = re(
  '(?<!(?:남자|여자)\\s?)친구[가들를을도이랑하고]{0,3}\\s*(?:(?:많이|별로|거의|잘|어떻게|왜|못|안|자꾸|다|오래|점점)\\s*){0,2}(?:없|적[을은어]|사[귀겨]|만[들나날]|떠나|떠난|멀어|못\\s*가|안\\s*가)',
  '\\b(?:(?:make|making|have|find|keep|get)\\s+(?:any\\s+|new\\s+|no\\s+|good\\s+|more\\s+|real\\s+)?friends|friendships?|no\\s+friends|(?:los(?:e|ing)|lost)\\s+(?:all\\s+)?(?:my\\s+)?friends|friends\\s+(?:(?:always|all|keep|just)\\s+)*(?:leav(?:e|ing)|drift(?:ing)?|disappear(?:ing)?))\\b'
)
/** 고칠 점과 약한 점 — '제가 고쳐야 할 점이 뭐예요?', 'What is my biggest weakness?'. */
export const WEAK_SIDES = re(
  '(?:고쳐야\\s*할|고칠|부족한|나쁜|안\\s*좋은)\\s*(?:점|버릇|습관|부분|면)(?=[이은을도]|\\s|[?.!]|$)|(?:내|제|나의|저의)\\s*(?:(?:제일|가장)\\s*)?(?:큰\\s*)?(?:단점|약점|문제점)',
  '\\bam\\s+i\\s+(?:bad|worst)\\s+at\\b|\\bmy\\s+(?:(?:biggest|worst|main|greatest|real|hidden|own|top)\\s+)?(?:weak(?:ness(?:es)?|\\s+(?:spots?|points?|sides?))|flaws?|faults?|blind\\s+spots?|(?:worst|bad)\\s+(?:traits?|habits?|sides?|quality|qualities))\\b'
)

const HOW_MUCH =
  '(?:(?:많이|거의|자꾸|점점|갑자기|너무|좀|잘|먼저|자주|통|아예|이렇게|그렇게|전혀|요즘|저한테|나한테|왜|더|부쩍)\\s*){0,3}'
/** 짝이나 가까운 사람, 또는 그 사람의 마음과 태도. */
const CLOSE =
  '(?:친구|남친|여친|애인|남편|아내|와이프|사람(?!들)|분|상대방?|걔|오빠|썸[남녀]|배우자|딸|아들|엄마|아빠|언니|누나|형|동생|태도|마음|사랑|애정|말투|행동|사이|관계|둘)[가이은는도]?'
const GONE_COLD =
  '(?:변[했한해]|달라[졌진져]|식[었은어]|차[가갑]|무심|소홀|무뚝뚝|냉정|쌀쌀|시큰둥|멀어[졌진져]|예전\\s*같지|말이?\\s*(?:없|안|줄))'
const THEY =
  '(?:he|she|they|(?:boy|girl)friend|partner|husband|wife|crush|ex|bf|gf|fianc[eé]e?|this\\s+(?:guy|girl|man|woman))'
const SO =
  '(?:(?:so|really|very|kind\\s+of|sort\\s+of|a\\s+(?:bit|little)|more|being|been|acting|suddenly|always|all)\\s+){0,3}'
const CONTACTS =
  '(?:text|call|repl(?:y|ie)|respond|answer|messag|writ|written|talk|speak|spoken|reach|open)'
/**
 * 상대가 달라졌거나 조용해졌다는 말 — '연락이 뜸해졌어요', '남자친구가 변했어요', "He doesn't text me anymore". '요즘'이라는
 * 말이 없어도 지금 일이고, 할 일은 말을 걸 좋은 날이다. 인생이나 회사가 변한 것, 추위('cold feet')는 아니다.
 */
export const DRIFTING = re(
  `(?:연락|답장|답|전화|카톡|문자|말수|대화|만남)[이가도은는을를]?\\s*${HOW_MUCH}(?:뜸[해하한]|줄[었어]|끊[겼기긴었어]|안\\s*(?:와|오|옴|돼|해|하|받|줘|보)|늦[어게은고]|느[려리])|(?:연락|답장|전화|카톡|문자)[이가도]?\\s*${HOW_MUCH}없`,
  `${CLOSE}\\s*${HOW_MUCH}(?:${GONE_COLD}|답이\\s*없|피하|거리[를]?\\s*[두둬])|(?:^|[.?!,\\n]\\s*)${HOW_MUCH}(?:변했|달라졌|식은\\s*(?:거|것|건)|차가워|차갑|무심|소홀|무뚝뚝|예전\\s*같지)`,
  `(?:멀어|차가워|소홀해|서먹해|어색해)(?:졌|진|지고|지는)|${START}(?:저|나)(?:한테|에게)\\s*(?:더\\s*이상\\s*)?관심이?\\s*${HOW_MUCH}(?:없|줄|식)|읽씹|(?:^|읽고|[.?!,]\\s)\\s*답이\\s*없|(?<![가-힣]|[아애기][이]?가\\s)말을?\\s*안\\s*(?:해|하(?!면))|잠수\\s*[를]?\\s*[타탔]`,
  '\\b(?:(?:stopped|did\\s+(?:he|she|they)\\s+stop)\\s+(?:texting|calling|replying|answering|talking|writing)|(?:gone|went|going|got|gotten|getting|become|became|been|being)\\s+(?:so\\s+|really\\s+|very\\s+|kind\\s+of\\s+)?(?:quiet|cold(?!\\s+(?:feet|hands|sweats?))|distant)|so\\s+distant|pull(?:ing|ed)\\s+away|ghost(?:ed|ing)\\s+me|(?:hardly|barely|rarely|never)\\s+(?:texts?|calls?|talks?|repl(?:y|ies)|answers?)(?=\\s+(?:to\\s+)?(?:me|us|back|anymore|first)|\\s*(?:[.,!?]|$)))(?![a-z])',
  `\\b(?:does|has|is|wo|did)(?:n['’]?t|\\s+not)\\s+(?:(?:he|she|they|even|really|been|ever)\\s+){0,2}${CONTACTS}(?:s|d|ed|e|ing|ting|ten)?\\s+(?:to\\s+|out\\s+to\\s+)?(?:me|us|back|my)\\b|\\bnot\\s+${CONTACTS}(?:e|ing|ting)?\\s+(?:to\\s+)?(?:me|us|back|my)\\b|\\b${THEY}\\s+(?:hasn['’]?t|isn['’]?t|has\\s+not|is\\s+not|doesn['’]?t|does\\s+not|won['’]?t|will\\s+not)\\s+${CONTACTS}(?:e|ed|d|ing|ten)?\\b(?!\\s+(?:up|about|to\\s+(?!me|us)))|\\bno\\s+(?:reply|answer|texts?|calls?|response)\\s+from\\s+(?:him|her|my)\\b|\\bwhy\\s+(?:did|does)\\s+(?:my\\s+)?${THEY}\\s+change\\b(?!\\s+(?:his|her|jobs?|careers?))`,
  `\\bignor(?:es|ing|ed)\\s+(?:me|us|my)\\b|\\bon\\s+(?:read|seen)\\b|\\b(?:silent|cold)\\s+(?:treatment|shoulder)\\b|\\blost\\s+(?:interest|feelings)(?:\\s+(?:in|for)\\s+(?:me|us))|\\bdrift(?:ed|ing)\\s+apart\\b|\\bnot\\s+the\\s+same\\s+(?:with|to|towards?)\\s+(?:me|us)\\b`,
  `\\b${THEY}\\s*(?:['’]s\\s+|(?:is|seems?|acts?|sounds?|feels?|has\\s+been|has|have|had|just)\\s+)?${SO}(?:distant|withdrawn|aloof|cold(?!\\s+(?:feet|hands|sweats?))|chang(?:ed|ing)(?!\\s+(?:jobs?|careers?|schools?|majors?))|not\\s+the\\s+same|(?:act(?:s|ing)?\\s+)?different\\s+(?:lately|now|with\\s+me)|act(?:s|ing)\\s+(?:so\\s+|really\\s+|very\\s+)?(?:different|weird|strange))\\b`
)

// ─── 때 ───────────────────────────────────────────────────────────────────────────────

const MONTH_NAMES =
  'january|february|march|april|may|june|july|august|september|october|november|december'

/** 때를 묻는 다른 말 — '제일 조심할 달은?', '다른 때는 없어요?', 'worst month', 'and if I wait a year?'. */
export const MORE_WHEN = re(
  `(?:조심|주의)(?:할|해야\\s*(?:할|되는|하는))\\s*(?:해|달|때|시기|날)|(?:힘든|힘들|나쁜|안\\s*좋은|피할|피해야\\s*할|어려운)\\s*(?:해[는가]|달|때[는가]|시기)|다른\\s*(?:때|시기|달|해|날짜?)(?=[는은도로가]|\\s|[?.!]|$)|(?:더|\\d+\\s*년|몇\\s*[년달]|[한두세]\\s*달|반년)\\s*(?:더\\s*)?(?:기다리|있다가|미루|버티)(?:면|다|는)`,
  '\\bhow\\s+much\\s+longer\\b|\\bhow\\s+(?:long|soon)\\s+(?:until|till|before|will\\s+it\\s+take)\\b|\\bhow\\s+soon\\b|(?:얼마나|언제까지)\\s*(?:더\\s*)?(?:기다려|기다리|있어야|걸[릴려리])',
  '\\b(?:another|other|different)\\s+(?:times?|months?|dates?|years?)\\b|\\b(?:worst|hardest|toughest|bad|worse)\\s+(?:times?|months?|years?)\\b|\\b(?:months?|times?)\\s+(?:to\\s+avoid|should\\s+i\\s+avoid)\\b|\\bwhat\\s+should\\s+i\\s+avoid\\b|\\b(?:good|best|right|lucky)\\s+dates?\\b',
  `\\b(?:is|would|will)\\s+(?:${MONTH_NAMES})\\s+(?:be\\s+)?(?:any\\s+)?(?:worse|better)\\b|\\bif\\s+i\\s+(?:just\\s+)?wait(?:ed)?\\b|\\bwait(?:ing)?\\s+(?:a|another|one\\s+more|until)\\s+(?:year|month|bit)\\b`
)
/** 좋은 때가 아니라 힘든 때를 묻나 — '제일 조심할 달은?', 'which months should I avoid?'. */
export const HARD_WHEN = re(
  '(?:조심|주의)(?:할|해야\\s*(?:할|되는|하는))\\s*(?:해|달|때|시기|날)|(?:힘든|힘들|나쁜|안\\s*좋은|피할|피해야\\s*할|어려운)\\s*(?:해[는가]|달|때[는가]|시기)|언제[^.?!\\n]{0,8}(?:제일|가장)\\s*(?:힘들|안\\s*좋|나쁠|나빠|어려)',
  '\\b(?:worst|hardest|toughest|bad)\\s+(?:times?|months?|years?)\\b|\\b(?:month|time|year)\\s+is\\s+(?:the\\s+)?(?:worst|hardest|toughest)\\b|\\b(?:months?|times?)\\s+(?:to|(?:should|do)\\s+i(?:\\s+need\\s+to)?)\\s+avoid\\b|\\bwhat\\s+should\\s+i\\s+avoid\\b'
)
/** 앞에서 물은 것 모두의 때 — 'when is the best time for all of this?'. */
export const ALL_OF_IT =
  /\b(?:for|to\s+do)\s+(?:all\s+(?:of\s+)?(?:this|that|it|these)|everything)\b|(?:이|그)\s*(?:모든|모두)|전부\s*다/i
/** 며칠이나 몇 주 안의 일 — 요일, 주말, '곧', 'in two weeks'. */
const WEEKDAY = '(?:mon|tues|wednes|thurs|fri|satur|sun)day'
const FEW_EN = '(?:an?|a\\s+(?:few|couple(?:\\s+of)?)|one|two|three|\\d{1,2})'
export const NEAR_MORE = re(
  '\\bmy\\s+week\\b',
  '(?<![가-힣])(?<!매주\\s*)[월화수목금토일]요일(?!\\s*마다|\\s*(?:부부|생))|(?<!매\\s*주?\\s*)(?<![가-힣])주말(?=[에이은엔]|\\s|$)(?!\\s*(?:부부|마다|알바))|다다음\\s*주|(?<![가-힣])담\\s?[주달]|(?<![가-힣])낼\\s+(?=면접|시험|발표|소개팅|만나|약속|뭐)|(?<![가-힣])(?:이틀|사흘|나흘|열흘|보름|며칠|[1-9]\\d?\\s*일|[한두세\\d]\\s*주일?|일주일|한\\s*달)\\s*(?:뒤|후|안에|있으면)|(?<![가-힣])곧\\s+(?:[가-힣]{1,8}(?:인데|이에요|예요|이야|이라|입니다)|(?:시험|면접|발표|결혼식|수술|이사|개업|오픈|여행)|있[을는])',
  `\\b(?:on|this|next|coming)\\s+${WEEKDAY}(?!s)\\b|\\b${WEEKDAY}\\s+(?:morning|night|evening|afternoon)\\b`,
  `\\bin\\s+(?:${FEW_EN}\\s+(?:days?|weeks?)|a\\s+(?:week|month))\\b`,
  '(?:일간|주간|월간|매일|매주)\\s*운세|(?<![가-힣])월운|\\b(?:daily|weekly|monthly)\\s+(?:horoscope|forecast|reading|fortune|outlook)\\b'
)
/** 어느 때의 운세를 달라는 말 — 달과 함께면 그달의 이야기다. 태어난 달을 말한 것은 아니다. */
export const FORTUNE =
  /운세|(?<![가-힣])(?:운|신수)(?=[은이을도]|\s|[?.!]|$)|\b(?:horoscopes?|forecast|reading|outlook|fortune)\b/i
export const BORN = /태어|생일|\b(?:born|birthday)\b/i
/** 새해 — 해를 말하지 않아도 어느 해인지 안다. 인사('새해 복')와 음력 설은 아니다. */
const NEW_YEAR = re(
  '(?:신년|새해)(?!\\s*(?:복|인사|첫\\s*날|전))|토정비결',
  "(?<!\\b(?:lunar|chinese|korean|happy)\\s)\\bnew\\s+year\\b(?!['’]?s?\\s+(?:eve|day))|\\byear\\s+ahead\\b|\\b(?:coming|upcoming)\\s+year\\b"
)
/** 가을이 오기 전의 '신년'은 올해다. */
const LATE = 9
export function newYearIn(text: string, today: string): number[] {
  if (!NEW_YEAR.test(text)) return []
  const [year, month] = today.split('-').map(Number)
  return [month >= LATE ? year + 1 : year]
}
