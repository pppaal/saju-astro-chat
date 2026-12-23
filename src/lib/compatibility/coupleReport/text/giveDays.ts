/**
 * What somebody gives, by the own birth day: one scene for each of the sixty days of saju. {A} was
 * born on it, {B} gets it. The strength comes from the site's own table of the sixty days
 * (src/lib/chart-dictionary/ilju-60.json), and the reason under the line names it.
 *
 * All sixty work for a couple, for friends and for somebody under 18: no car, no job, no clock.
 */
import type { Row } from './fill'

/** The strength of a day in plain words, after "the kind that ...". */
export const DAY_KIND = {
  starts: ['the kind that gets things going', '일을 시작하는 힘이 좋은 날'],
  finishes: ['the kind that sees things through', '끝까지 해내는 날'],
  steady: ['the kind that doesn’t rattle', '쉽게 흔들리지 않는 날'],
  quick: ['the kind that decides fast', '결정이 빠른 날'],
  first: ['the kind that goes first', '먼저 나서는 날'],
  eye: ['the kind with a good eye', '보는 눈이 좋은 날'],
  reads: ['the kind that reads people', '사람 마음을 잘 읽는 날'],
  words: ['the kind that finds the words', '딱 맞는 말을 찾는 날'],
  gathers: ['the kind people gather around', '사람이 모이는 날'],
  cares: ['the kind that looks after people', '사람을 잘 챙기는 날'],
  learns: ['the kind that picks things up fast', '뭐든 빨리 익히는 날'],
  sense: ['the kind with both feet on the ground', '현실 감각이 좋은 날'],
} as const satisfies Record<string, Row>
export type DayKind = keyof typeof DAY_KIND

export const GIVE_BY_DAY: Readonly<Record<string, readonly [DayKind, Row]>> = {
  甲子: [
    'starts',
    [
      '{B} has talked about a garden box for years. {A} comes back with wood and seeds.',
      '{B}은 몇 년째 텃밭 얘기만 해요. {A}이 나무판자와 씨앗을 사 와요.',
    ],
  ],
  乙丑: [
    'steady',
    [
      '{B} burns the second batch, too. {A} gets the flour out again and says nothing about it.',
      '{B}이 두 번째 반죽도 태웠어요. {A}은 아무 말 없이 밀가루를 다시 꺼내요.',
    ],
  ],
  丙寅: [
    'first',
    [
      'Nobody wants to go in first. {A} goes, and {B} walks in behind like it’s normal.',
      '아무도 먼저 안 들어가려고 해요. {A}이 앞장서고, {B}은 당연하다는 듯 따라 들어가요.',
    ],
  ],
  丁卯: [
    'reads',
    [
      '{B} smiles all through dinner. On the way out {A} asks, “Which part was bad?”',
      '{B}은 저녁 내내 웃고 있었어요. 나오는 길에 {A}이 물어요. “어느 부분이 별로였어?”',
    ],
  ],
  戊辰: [
    'finishes',
    [
      'It starts raining on moving day. {A} keeps carrying, and {B} stops looking at the sky.',
      '이삿날에 비가 와요. {A}은 계속 짐을 나르고, {B}도 하늘을 그만 쳐다봐요.',
    ],
  ],
  己巳: [
    'gathers',
    [
      '{B} knows nobody at the table. {A} says one sentence, and {B} has two new friends.',
      '{B}은 그 자리에 아는 사람이 없어요. {A}이 한마디 하자 {B}에게 친구가 둘 생겨요.',
    ],
  ],
  庚午: [
    'quick',
    [
      'Somebody cuts in front of {B} in line. {A} says it before {B} has to.',
      '누가 {B} 앞으로 새치기를 해요. {B}이 말하기도 전에 {A}이 한마디 해요.',
    ],
  ],
  辛未: [
    'eye',
    [
      '{B} tries on six coats. {A} points at the second one, and {B} still wears it.',
      '{B}이 외투를 여섯 벌 입어 봐요. {A}이 두 번째 걸 가리켜요. {B}은 지금도 그걸 입어요.',
    ],
  ],
  壬申: [
    'learns',
    [
      'The game has forty pages of rules. {A} skims two, and five minutes later {B} is playing.',
      '게임 설명서가 마흔 쪽이에요. {A}이 두 쪽만 훑어보더니, 오 분 뒤에는 {B}도 게임을 하고 있어요.',
    ],
  ],
  癸酉: [
    'words',
    [
      '{B} has been looking for the word all evening. {A} says it while washing a cup.',
      '{B}은 저녁 내내 딱 맞는 말을 찾고 있었어요. {A}이 컵을 씻다가 그 말을 해요.',
    ],
  ],
  甲戌: [
    'finishes',
    [
      '{A} said, “I’ll be there,” three months ago. {B} looks up, and there’s {A}.',
      '{A}은 석 달 전에 “갈게”라고 했어요. {B}이 고개를 들면 {A}이 와 있어요.',
    ],
  ],
  乙亥: [
    'reads',
    [
      '{B} changes the subject. {A} lets it go and comes back to it on the way home.',
      '{B}이 말을 돌려요. {A}은 그냥 두었다가, 집에 가는 길에 다시 물어봐요.',
    ],
  ],
  丙子: [
    'gathers',
    [
      '{B} planned to leave early. {A} tells one story, and {B} is the last one out.',
      '{B}은 일찍 가려고 했어요. {A}이 얘기 하나를 꺼내자, {B}이 제일 늦게 나와요.',
    ],
  ],
  丁丑: [
    'cares',
    [
      '{B} comes back from a long trip. {A} already got the groceries, with the good butter.',
      '{B}이 긴 여행에서 돌아와요. {A}이 벌써 장을 봐 놨어요. 맛있는 버터까지요.',
    ],
  ],
  戊寅: [
    'first',
    [
      '{A} carries the heavy end down four floors and asks {B} if the lamp is okay.',
      '{A}은 무거운 쪽을 들고 네 층을 내려가면서 {B}에게 전등은 괜찮냐고 물어요.',
    ],
  ],
  己卯: [
    'cares',
    [
      '{B} forgot whose birthday it is. {A} has a card in the drawer for exactly this.',
      '{B}이 누구 생일인지 깜빡했어요. {A}의 서랍에는 이럴 때 쓰는 카드가 있어요.',
    ],
  ],
  庚辰: [
    'steady',
    [
      'The lights go out in the whole building. {A} has a flashlight and a plan, and {B} has {A}.',
      '건물 전체가 정전이에요. {A}에게는 손전등과 계획이 있고, {B}에게는 {A}이 있어요.',
    ],
  ],
  辛巳: [
    'quick',
    [
      '{B} has read forty reviews. {A} looks at the thing once and says, “Not this one.”',
      '{B}은 후기를 마흔 개나 읽었어요. {A}은 물건을 한 번 보고 말해요. “이건 아니야.”',
    ],
  ],
  壬午: [
    'gathers',
    [
      '{B} wanted a small picnic. {A} made three calls, and now there’s a band.',
      '{B}은 조촐한 소풍을 원했어요. {A}이 전화를 세 통 하더니 밴드까지 와 있어요.',
    ],
  ],
  癸未: [
    'reads',
    [
      '{B} laughs a little too loud. {A} picks up both coats and says, “Walk with me.”',
      '{B}이 조금 크게 웃어요. {A}은 외투 두 벌을 집어 들고 말해요. “좀 걷자.”',
    ],
  ],
  甲申: [
    'sense',
    [
      '{B} has one drawer nobody dares to open. {A} sorts it in an afternoon and labels the tape.',
      '{B}에게는 아무도 못 여는 서랍이 하나 있어요. {A}이 반나절 만에 정리하고 이름표까지 붙여요.',
    ],
  ],
  乙酉: [
    'finishes',
    [
      '{B} stops at almost done. {A} hangs the last picture, and it’s straight.',
      '{B}은 거의 다 된 데서 멈춰요. {A}이 마지막 액자를 걸어요. 반듯하게요.',
    ],
  ],
  丙戌: [
    'cares',
    [
      '{B} shows up without calling. {A} is already setting another plate.',
      '{B}이 연락도 없이 찾아와요. {A}은 벌써 접시를 하나 더 놓고 있어요.',
    ],
  ],
  丁亥: [
    'words',
    [
      '{B} keeps a birthday card from {A}. It has three lines, and they’re all true.',
      '{B}은 {A}이 써 준 생일 카드를 간직하고 있어요. 딱 세 줄인데, 전부 맞는 말이에요.',
    ],
  ],
  戊子: [
    'steady',
    [
      'The flight is canceled, and {B}’s phone is at four percent. {A} already found the hotel shuttle.',
      '비행기는 취소됐고 {B}의 휴대폰은 4퍼센트. {A}은 벌써 호텔 셔틀을 찾았어요.',
    ],
  ],
  己丑: [
    'cares',
    [
      '{B} had a long week. There’s a pot on the stove and a note from {A}: “Eat.”',
      '{B}에게 긴 한 주였어요. 가스레인지 위에 냄비가 있고, {A}의 쪽지가 있어요. “먹어.”',
    ],
  ],
  庚寅: [
    'first',
    [
      '{B} is still reading the sign about the cold water. {A} is already in, and waving.',
      '{B}은 아직 물이 차다는 안내문을 읽고 있어요. {A}은 벌써 들어가서 손을 흔들어요.',
    ],
  ],
  辛卯: [
    'eye',
    [
      '{B}’s room looked like a waiting room. {A} moved one lamp and two chairs.',
      '{B}의 방은 꼭 대기실 같았어요. {A}이 스탠드 하나와 의자 두 개를 옮겼어요.',
    ],
  ],
  壬辰: [
    'gathers',
    [
      '{B} needs four chairs for a party. {A} knows somebody with a truck and twelve.',
      '{B}은 의자 네 개가 필요해요. {A}은 트럭과 의자 열두 개를 가진 사람을 알아요.',
    ],
  ],
  癸巳: [
    'learns',
    [
      'It’s the first day in a new place, and {B} feels lost. {A} already knows the baker’s name.',
      '낯선 곳에서의 첫날, {B}은 모든 게 어색해요. {A}은 벌써 빵집 주인 이름을 알아요.',
    ],
  ],
  甲午: [
    'gathers',
    [
      '{B} is ready to call it a day. {A} turns the music up, and {B} dances with a dish towel.',
      '{B}은 오늘은 그만하려고 했어요. {A}이 음악을 키우자, {B}은 행주를 들고 춤을 춰요.',
    ],
  ],
  乙未: [
    'cares',
    [
      '{B} and the neighbor haven’t talked since the fence. {A} brings over a pie.',
      '울타리 일 뒤로 {B}은 이웃과 말을 안 했어요. {A}이 파이를 들고 찾아가요.',
    ],
  ],
  丙申: [
    'learns',
    [
      '{A} walks into the wrong party, and an hour later {B} is having a good time there, too.',
      '{A}이 엉뚱한 파티에 들어가도, 한 시간 뒤에는 {B}까지 거기서 잘 놀고 있어요.',
    ],
  ],
  丁酉: [
    'eye',
    [
      '{B} wraps a present with half a roll of tape. {A} does it again, and nobody can find the tape.',
      '{B}은 테이프를 반 통이나 써서 선물을 포장해요. {A}이 다시 싸면 테이프가 안 보여요.',
    ],
  ],
  戊戌: [
    'steady',
    [
      '{B} knocked over the mailbox. {A} looks at it, says, “It was ugly,” and gets the shovel.',
      '{B}이 우체통을 넘어뜨렸어요. {A}은 보더니 “원래 못생겼었어” 하고 삽을 가져와요.',
    ],
  ],
  己亥: [
    'sense',
    [
      '{B} gets the wrong bill and is furious. {A} calls, is nice about it, and it’s fixed.',
      '{B}은 잘못 나온 청구서를 보고 화가 나요. {A}이 친절하게 전화 한 통 하고, 일이 풀려요.',
    ],
  ],
  庚子: [
    'quick',
    [
      '{B} has a list with two columns, for and against. {A} crosses out one line, and it’s clear.',
      '{B}은 좋은 점과 나쁜 점을 두 줄로 적어 놨어요. {A}이 하나를 지우자 답이 보여요.',
    ],
  ],
  辛丑: [
    'finishes',
    [
      '{B}’s favorite chair has had three legs since March. {A} sands, glues and hands it back.',
      '{B}이 아끼는 의자는 삼월부터 다리가 세 개였어요. {A}이 갈고 붙여서 돌려줘요.',
    ],
  ],
  壬寅: [
    'gathers',
    [
      '{B} drew something on a napkin. {A} showed it around, and four people want to help.',
      '{B}이 냅킨에 뭔가를 그렸어요. {A}이 보여 주고 다니더니, 네 사람이 돕겠대요.',
    ],
  ],
  癸卯: [
    'reads',
    [
      'Everybody says it’s fine. {A} looks at {B} once and moves the whole thing to Sunday.',
      '다들 괜찮대요. {A}은 {B}을 한 번 보더니 약속을 통째로 일요일로 옮겨요.',
    ],
  ],
  甲辰: [
    'finishes',
    [
      '{A} is still on it in February, when everybody else has quit. {B} goes along and finishes, too.',
      '이월에도 {A}은 아직 하고 있어요. 남들은 다 그만뒀는데요. {B}도 따라가다 끝까지 해요.',
    ],
  ],
  乙巳: [
    'gathers',
    [
      '{B} dreads small talk. {A} does the talking, and {B} gets to eat the cake.',
      '{B}은 낯선 사람과 얘기하는 게 힘들어요. 말은 {A}이 하고, {B}은 케이크를 먹어요.',
    ],
  ],
  丙午: [
    'starts',
    [
      'It’s gray out, and {B} is still in pajamas. {A} opens the curtains and asks where you’re going.',
      '날은 흐리고 {B}은 아직 잠옷이에요. {A}이 커튼을 열고 오늘은 어디 가냐고 물어요.',
    ],
  ],
  丁未: [
    'cares',
    [
      '{B} talked about a cookie from grade school once. {A} found the recipe.',
      '{B}이 어릴 때 좋아하던 쿠키 얘기를 한 번 했어요. {A}이 그 요리법을 찾아냈어요.',
    ],
  ],
  戊申: [
    'steady',
    [
      'The cake slides off the counter before the guests come. {A} buys twelve donuts, and {B} laughs again.',
      '손님이 오기 직전에 케이크가 바닥에 떨어져요. {A}이 도넛 열두 개를 사 오고, {B}은 다시 웃어요.',
    ],
  ],
  己酉: [
    'finishes',
    [
      '{B} writes four pages. {A} crosses out three, and the last one is good.',
      '{B}은 네 쪽을 써요. {A}이 세 쪽을 지우고, 남은 한 쪽이 정말 좋아요.',
    ],
  ],
  庚戌: [
    'cares',
    [
      'Somebody makes a joke about {B}. Nobody laughs, because {A} put down the fork.',
      '누가 {B}을 두고 농담을 해요. {A}이 포크를 내려놓자 아무도 안 웃어요.',
    ],
  ],
  辛亥: [
    'learns',
    [
      '{B}’s new phone has been in its box for a week. {A} sets it up during one commercial break.',
      '{B}의 새 휴대폰은 일주일째 상자 안에 있어요. {A}이 광고 나오는 사이에 다 설정해 줘요.',
    ],
  ],
  壬子: [
    'reads',
    [
      '{B} tells {A} the whole mess. {A} asks, “And what would you do if it were easy?”',
      '{B}이 뒤엉킨 일을 전부 얘기해요. {A}이 물어요. “그게 쉬운 일이라면 어떻게 할 거야?”',
    ],
  ],
  癸丑: [
    'steady',
    [
      'The tent leaks all night. {A} moves the bags and makes room in the dry corner for {B}.',
      '밤새 텐트에 비가 새요. {A}이 가방을 옮기고 마른 자리를 {B}에게 내줘요.',
    ],
  ],
  甲寅: [
    'first',
    [
      '{B} says, “Somebody should ask.” {A} is already walking over.',
      '{B}이 “누가 좀 물어봐야 하는데” 해요. {A}은 벌써 걸어가고 있어요.',
    ],
  ],
  乙卯: [
    'learns',
    [
      '{B} can’t remember a single name. {A} whispers it just in time, every time.',
      '{B}은 이름을 하나도 못 외워요. {A}이 늘 딱 맞춰 귓속말로 알려 줘요.',
    ],
  ],
  丙辰: [
    'starts',
    [
      'Nine people stand on a corner and can’t agree. {A} points at a door, and {B} finally gets to sit down.',
      '아홉 명이 길모퉁이에서 의견을 못 모아요. {A}이 문 하나를 가리키고, {B}은 드디어 앉아요.',
    ],
  ],
  丁巳: [
    'words',
    [
      '{B} says, “I can’t explain it.” {A} explains it in one sentence, and {B} writes it down.',
      '{B}이 “설명을 못 하겠어” 해요. {A}이 한 문장으로 설명하고, {B}은 그걸 적어 놔요.',
    ],
  ],
  戊午: [
    'cares',
    [
      '{B} has to give a speech. {A} sits in the front row and nods at every sentence.',
      '{B}은 사람들 앞에서 말해야 해요. {A}은 맨 앞줄에 앉아 문장마다 고개를 끄덕여요.',
    ],
  ],
  己未: [
    'cares',
    [
      '{B} saves the last piece for later. {A} puts a note on it, and nobody touches it.',
      '{B}이 마지막 한 조각을 아껴 둬요. {A}이 쪽지를 붙여 놓으면 아무도 손을 안 대요.',
    ],
  ],
  庚申: [
    'quick',
    [
      '{B} has been on hold for twenty minutes. {A} walks over there and comes back with it fixed.',
      '{B}은 이십 분째 통화 대기 중이에요. {A}이 직접 걸어가서 해결하고 와요.',
    ],
  ],
  辛酉: [
    'eye',
    [
      '{B} puts everything on one plate. {A} moves three things, and people take pictures of it.',
      '{B}은 전부 접시 하나에 담아요. {A}이 세 가지를 옮기면 사람들이 사진을 찍어요.',
    ],
  ],
  壬戌: [
    'finishes',
    [
      '{B} wants to give back the puzzle with two thousand pieces. {A} sits down and finds the corners.',
      '{B}은 이천 조각 퍼즐을 돌려주고 싶어 해요. {A}이 앉아서 귀퉁이부터 찾아요.',
    ],
  ],
  癸亥: [
    'reads',
    [
      '{B} talks for an hour and never gets to the point. {A} got it in the first minute.',
      '{B}은 한 시간을 얘기해도 본론이 안 나와요. {A}은 첫 일 분에 알아들었어요.',
    ],
  ],
}

/**
 * In the first scene of these days {A} acts while {B} hesitates. When the report already shows {B}
 * as the one who acts first, this scene is used instead.
 */
export const GIVE_BY_DAY_BESIDE: Readonly<Record<string, Row>> = {
  甲子: [
    '{A} shows up with wood, seeds and a drill. By dinner {B} has a garden box.',
    '{A}이 나무판자와 씨앗, 드릴을 들고 와요. 저녁때면 {B}에게 텃밭이 생겨 있어요.',
  ],
  丙寅: [
    'The room is full of strangers. {A} walks in, looks around and waves {B} over.',
    '모르는 사람으로 가득한 방이에요. {A}이 들어가서 둘러보고 {B}을 손짓해 불러요.',
  ],
  庚寅: [
    'The lake is freezing. {A} tries it out and tells {B} the truth about it.',
    '호수 물이 얼음장 같아요. {A}이 먼저 들어가 보고 {B}에게 솔직하게 말해 줘요.',
  ],
  甲寅: [
    'Somebody has to ask the hard question. {A} does, so {B} doesn’t have to.',
    '누군가는 그 어려운 질문을 해야 해요. {A}이 해요. {B}이 안 해도 되게요.',
  ],
  丙午: [
    'It’s gray out. {A} opens the curtains and puts music on, and {B} brushes teeth to the beat.',
    '날이 흐려요. {A}이 커튼을 열고 음악을 틀어요. {B}은 박자에 맞춰 이를 닦고요.',
  ],
  辛巳: [
    'Forty of them look the same to {B}. {A} holds one up and says, “This one.”',
    '{B} 눈에는 마흔 개가 다 똑같아 보여요. {A}이 하나를 들고 “이거” 해요.',
  ],
  庚子: [
    'There are nine good reasons and one bad feeling. {A} tells {B} which one counts.',
    '좋은 이유가 아홉 개, 찜찜한 느낌이 하나예요. 뭐가 중요한지 {A}이 {B}에게 말해 줘요.',
  ],
}
