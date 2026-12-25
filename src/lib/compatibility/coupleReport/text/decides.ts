/**
 * Who decides, for all 55 pairs of pictures. {A} has the first picture of the key, {B} the second;
 * for the same picture twice {A} is the older one.
 *
 *  - opener: opens the report when the two have nothing rarer. Both names, at most 15 words.
 *  - row: the first line of "A normal week" when something rarer opens the report.
 *  - married: the scene needs a shared home.
 *  - friends, young: another scene where the first one is about a couple, and for under 18 one
 *    without car keys, night drives or somebody's place.
 */
import type { DayPicture } from '../types'
import type { Row } from './fill'

export interface Decides {
  opener: Row
  openerFriends?: Row
  openerYoung?: Row
  /** Ends the reason: what the two letters have to do with this very scene. Fits opener and row. */
  so: Row
  row: Row
  married?: Row
  friends?: Row
  young?: Row
}

export const DECIDES: Readonly<Record<string, Decides>> = {
  'tree+sun': {
    opener: [
      '{B} has an idea halfway through the movie. {A} already has one shoe on.',
      '영화를 보다가 {B}에게 생각이 떠올라요. {A}은 벌써 신발 한 짝을 신었어요.',
    ],
    so: [
      'So when {B} has an idea, {A} is in.',
      '그래서 {B}에게 생각이 떠오르면 {A}이 바로 따라나서요.',
    ],
    row: [
      '{B}, usually before dessert. By the time the idea is out, {A} has one shoe on.',
      '{B}이요, 그것도 주로 디저트가 나오기 전에요. 말이 끝나기도 전에 {A}은 신발 한 짝을 신었어요.',
    ],
  },
  'tree+candle': {
    opener: [
      '{B} had the idea. {A} asks, “So are we going?” and gets the coats.',
      '가자는 생각은 {B}이 했어요. {A}이 “그래서 가는 거야?” 하면서 외투를 가져와요.',
    ],
    so: ['So {A} gets {B} out the door.', '그래서 {A}이 {B}을 데리고 나가요.'],
    row: [
      '{B} decides and forgets to say so. {A} asks, “So are we going?” and gets the coats.',
      '{B}이 정해 놓고 말하는 걸 깜빡해요. {A}이 “그래서 가는 거야?” 하면서 외투를 가져와요.',
    ],
  },
  'flower+sun': {
    opener: [
      '{B} announces the plan. {A} already changed two details, and both are better.',
      '{B}이 계획을 발표해요. {A}은 벌써 두 가지를 바꿔 놨고, 둘 다 더 좋아졌어요.',
    ],
    so: ['So {A} makes {B}’s plans better.', '그래서 {B}의 계획은 {A}이 손보면 더 좋아져요.'],
    row: [
      '{B} announces it. {A} already changed two details, and both are better now.',
      '{B}이 발표해요. {A}은 벌써 두 가지를 바꿔 놨고, 둘 다 더 좋아졌어요.',
    ],
  },
  'flower+candle': {
    opener: [
      '{B} thinks about it for a week. {A} settles it over one coffee.',
      '{B}은 일주일을 생각해요. {A}은 커피 한 잔에 끝내요.',
    ],
    so: ['So {A} helps {B} decide.', '그래서 {B}이 오래 고민하면 {A}이 정하게 도와줘요.'],
    row: [
      '{B} thinks about it for a week. {A} says one sentence over coffee and it’s decided.',
      '{B}은 일주일을 생각해요. 커피를 마시다 {A}이 한마디 하면 정해져요.',
    ],
  },
  'sun+mountain': {
    opener: [
      '{A} has five plans for Saturday. {B} says yes to one.',
      '{A}에게는 토요일 계획이 다섯 개 있어요. {B}은 그중 하나에 좋다고 해요.',
    ],
    so: ['So {A} gets {B} off the couch.', '그래서 {A}이 {B}을 소파에서 일으켜요.'],
    row: [
      '{A} has five plans for Saturday. {B} says yes to one, and that’s the one you do.',
      '{A}에게는 토요일 계획이 다섯 개 있어요. {B}이 하나에 좋다고 하면, 그날은 그걸 해요.',
    ],
  },
  'sun+garden': {
    opener: [
      '{A} invites everybody. {B} is the reason they all get fed.',
      '{A}은 모두를 불러요. 다들 배부르게 가는 건 {B} 덕분이에요.',
    ],
    so: ['So {A} starts it and {B} makes it good.', '그래서 {A}이 일을 벌이면 {B}이 잘 챙겨요.'],
    row: [
      '{A} picks the place. {B} picks who comes, and everybody gets fed.',
      '장소는 {A}이 골라요. 누가 올지는 {B}이 고르고, 다들 배부르게 먹고 가요.',
    ],
  },
  'candle+mountain': {
    opener: [
      '{B} says, “Whatever you want.” {A} knows which place that means.',
      '{B}은 “아무거나 좋아” 해요. 그게 어느 집인지 {A}은 알아요.',
    ],
    so: ['So {A} looks out for {B}.', '그래서 {A}은 {B}이 말 안 한 것까지 챙겨요.'],
    row: [
      '{B} says, “Whatever you want.” {A} knows which place that means, and books it.',
      '{B}은 “아무거나 좋아” 해요. 그게 어느 집인지 {A}은 알고, 바로 예약해요.',
    ],
  },
  'candle+garden': {
    opener: [
      '{B} asks what everybody wants. Only {A} asks {B}.',
      '{B}은 모두에게 뭘 원하는지 물어요. {B}에게 묻는 사람은 {A}뿐이에요.',
    ],
    so: ['So {A} looks after {B}.', '그래서 {A}이 {B}을 챙겨요.'],
    row: [
      '{B} decides for everybody else. {A} is the one who asks what {B} wants.',
      '{B}은 남들 것을 다 정해 줘요. {B}이 뭘 원하는지 묻는 사람은 {A}이에요.',
    ],
  },
  'mountain+steel': {
    opener: [
      '{B} orders in ten seconds. {A} says, “Same for me.”',
      '{B}은 십 초면 주문해요. {A}은 “나도 같은 걸로” 해요.',
    ],
    so: ['So {A} lets {B} go first.', '그래서 {A}은 {B}이 먼저 하게 둬요.'],
    row: [
      '{B} decides in ten seconds. {A} decided long ago to let that happen.',
      '{B}은 십 초면 정해요. 그러라고 {A}이 진작에 정해 뒀어요.',
    ],
  },
  'mountain+jewel': {
    opener: [
      '{B} sends one thing back. {A} holds the coats and doesn’t mind.',
      '{B}은 하나를 돌려보내요. {A}은 외투를 들고 기다리면서도 괜찮대요.',
    ],
    so: [
      'So {A} gives {B} the time to choose well.',
      '그래서 {A}은 {B}이 다 고를 때까지 기다려 줘요.',
    ],
    row: [
      '{B} sends one thing back. {A} waits at the counter and doesn’t mind.',
      '{B}은 하나를 돌려보내요. {A}은 카운터에서 기다리면서도 괜찮대요.',
    ],
  },
  'garden+steel': {
    opener: [
      '{B} makes the call. {A} already called ahead.',
      '결정은 {B}이 해요. {A}은 벌써 전화를 해 뒀고요.',
    ],
    so: ['So {A} gets things ready for {B}.', '그래서 {A}이 {B}을 위해 미리 준비해 둬요.'],
    row: [
      '{B} makes the call. {A} already called ahead.',
      '결정은 {B}이 해요. {A}은 벌써 전화를 해 뒀고요.',
    ],
  },
  'garden+jewel': {
    opener: [
      '{B} picks the restaurant. {A} already has the table.',
      '식당은 {B}이 골라요. 자리는 {A}이 벌써 잡아 놨어요.',
    ],
    so: [
      'So {B} gets to pick, and {A} makes it work.',
      '그래서 {B}이 고르면 {A}이 그대로 되게 해요.',
    ],
    row: [
      '{B} has the better eye, so {B} picks. {A} makes sure there’s a table.',
      '눈은 {B}이 더 좋으니까 {B}이 골라요. 자리는 {A}이 잡아 놔요.',
    ],
  },
  'steel+river': {
    opener: [
      '{B} wants to see what happens. {A} says, “Left.”',
      '{B}은 어떻게 되나 보고 싶어 해요. {A}은 “왼쪽” 해요.',
    ],
    so: ['So {A} gets {B} moving.', '그래서 {A}이 {B}을 움직이게 해요.'],
    row: [
      '{B} wants to see what happens. {A} says, “Left,” and you’re finally moving.',
      '{B}은 어떻게 되나 보고 싶어 해요. {A}이 “왼쪽” 하면 그제야 움직여요.',
    ],
  },
  'steel+rain': {
    opener: [
      '{B} has a feeling about it. {A} says, “Good enough,” and books.',
      '{B}은 느낌이 온대요. {A}은 “그럼 됐어” 하고 예약해요.',
    ],
    so: ['So {A} acts on {B}’s hunches.', '그래서 {B}이 느낌을 말하면 {A}이 행동으로 옮겨요.'],
    row: [
      '{B} has a feeling about it. {A} says, “Good, that settles it,” and books.',
      '{B}은 느낌이 온대요. {A}은 “좋아, 그럼 됐어” 하고 예약해요.',
    ],
  },
  'jewel+river': {
    opener: [
      '{B} changes the plan on the way. {A} already has the other address.',
      '{B}은 가는 길에 계획을 바꿔요. {A}은 새로 갈 데 주소도 벌써 갖고 있어요.',
    ],
    so: [
      'So {A} is ready when {B} changes plans.',
      '그래서 {B}이 마음을 바꿔도 {A}은 준비돼 있어요.',
    ],
    row: [
      '{B} changes the plan on the way there. {A} had the other address ready.',
      '{B}은 가는 길에 계획을 바꿔요. {A}은 새로 갈 데 주소도 준비해 뒀고요.',
    ],
  },
  'jewel+rain': {
    opener: [
      '{B} says, “I don’t mind.” {A} holds up two options until {B} minds.',
      '{B}은 “난 상관없어” 해요. {A}은 {B}이 고를 때까지 둘을 들고 있어요.',
    ],
    so: ['So {A} helps {B} say it.', '그래서 {A}은 {B}이 말할 수 있게 도와줘요.'],
    row: [
      '{B} says, “I don’t mind.” {A} holds up two options until {B} minds.',
      '{B}은 “난 상관없어” 해요. {A}은 {B}이 고를 때까지 둘을 들고 있어요.',
    ],
  },
  'river+tree': {
    opener: [
      '{B} wanted a weekend at the lake. {A} is the reason it’s five days.',
      '{B}은 주말만 호수에 가려고 했어요. 닷새가 된 건 {A} 덕분이에요.',
    ],
    so: ['So {A} makes {B}’s plans bigger.', '그래서 {B}의 계획은 {A} 덕분에 커져요.'],
    row: [
      '{B} books a weekend at the lake. {A} makes it five days.',
      '{B}이 주말에 갈 호숫가 숙소를 예약해요. {A}은 닷새로 늘리고요.',
    ],
  },
  'river+flower': {
    opener: [
      '{B} finds a way around every no. {A} keeps asking, “And then?”',
      '{B}은 안 된다는 말마다 돌아갈 길을 찾아요. {A}은 계속 물어요. “그다음엔?”',
    ],
    so: ['So {A} keeps {B} going.', '그래서 {B}이 멈추지 않게 {A}이 거들어요.'],
    row: [
      '{B} finds the way around every no. {A} keeps asking, “And then?”',
      '{B}은 안 된다는 말마다 돌아갈 길을 찾아요. {A}은 계속 물어요. “그다음엔?”',
    ],
  },
  'rain+tree': {
    opener: [
      '{B} says it out loud on Friday. It was {A}’s idea on Monday.',
      '금요일에 말로 꺼낸 건 {B}이에요. 생각은 월요일에 {A}이 했고요.',
    ],
    so: [
      'So {A} has the idea and {B} gets it going.',
      '그래서 생각은 {A}이 하고 시작은 {B}이 해요.',
    ],
    row: [
      '{B} puts it on the calendar. It was {A}’s idea two weeks ago.',
      '달력에 적는 건 {B}이에요. 생각은 두 주 전에 {A}이 했고요.',
    ],
  },
  'rain+flower': {
    opener: [
      '{B} asks {A} three times if it’s okay. It was okay the first time.',
      '{B}은 괜찮은지 {A}에게 세 번 물어요. 처음부터 괜찮았어요.',
    ],
    so: [
      'So {B} likes to hear a yes from {A}.',
      '그래서 {B}은 {A}에게 괜찮다는 말을 듣고 싶어 해요.',
    ],
    row: [
      '{B} picks, and asks {A} three times if that’s okay. It was okay the first time.',
      '{B}이 고르고, 괜찮은지 {A}에게 세 번 물어요. 처음부터 괜찮았어요.',
    ],
  },
  'tree+mountain': {
    opener: [
      '{A} pushes for a month. {B} says it was the plan all along.',
      '{A}은 한 달을 졸라요. {B}은 원래 그럴 생각이었대요.',
    ],
    so: [
      'So {A} keeps at it until {B} says yes.',
      '그래서 {A}은 {B}이 좋다고 할 때까지 계속 말해요.',
    ],
    row: [
      '{A} pushes, {B} sits. It takes a month, and then you’re both signed up.',
      '{A}은 밀고 {B}은 버텨요. 한 달이 지나면 둘 다 등록돼 있어요.',
    ],
    married: [
      '{A} pushes, {B} sits. It takes a month, and then the couch is where {A} wanted it.',
      '{A}은 밀고 {B}은 버텨요. 한 달이 지나면 소파는 {A}이 말한 자리에 있어요.',
    ],
  },
  'flower+garden': {
    opener: [
      '{B} says the car is full. {A}’s cooler is already on the back seat.',
      '{B}은 차가 꽉 찼대요. {A}의 아이스박스는 벌써 뒷자리에 있어요.',
    ],
    so: [
      'So {B}’s no doesn’t last long with {A}.',
      '그래서 {B}의 “안 돼”가 {A}에게는 오래 못 가요.',
    ],
    row: [
      '{B} says the car is full. Ten minutes later {A}’s cooler is on the back seat.',
      '{B}은 차가 꽉 찼대요. 십 분 뒤 {A}의 아이스박스가 뒷자리에 있어요.',
    ],
    married: [
      '{B} says there’s no room for it. Two weeks later {A}’s plants are on every windowsill.',
      '{B}은 자리가 없대요. 두 주 뒤에는 창가마다 {A}의 화분이 있어요.',
    ],
  },
  'flower+mountain': {
    opener: [
      '{B} looks like the one in charge. The restaurant was {A}’s idea.',
      '겉으로는 {B}이 정하는 것 같아요. 그 식당은 {A}의 생각이었고요.',
    ],
    so: ['So {A} quietly steers {B}.', '그래서 {A}이 티 안 나게 {B}을 움직여요.'],
    row: [
      '{B} looks like the one in charge. Then Friday comes and you’re at the restaurant {A} mentioned on Monday.',
      '겉으로는 {B}이 정하는 것 같아요. 그런데 금요일이 되면 {A}이 월요일에 말한 그 식당에 가 있어요.',
    ],
  },
  'mountain+river': {
    opener: [
      '{B} says yes to three parties. {A} picks one and stays till the end.',
      '{B}은 파티 세 개에 다 간다고 했어요. {A}은 하나를 골라 끝까지 있어요.',
    ],
    so: ['So {A} helps {B} stick to one thing.', '그래서 {A}이 있으면 {B}은 하나를 끝까지 해요.'],
    row: [
      '{B} would say yes to all three invitations. {A} picks one, and you stay till the end.',
      '{B}이라면 초대 세 개에 다 간다고 했을 거예요. {A}이 하나를 고르고, 둘은 끝까지 있어요.',
    ],
  },
  'garden+rain': {
    opener: [
      '{B} worries out loud. {A} hands over a list, and by line two it’s decided.',
      '{B}은 소리 내어 걱정해요. {A}이 목록을 건네면 두 번째 줄에서 정해져요.',
    ],
    so: ['So {A} calms {B} down.', '그래서 {A}이 {B}의 걱정을 덜어 줘요.'],
    row: [
      '{B} worries about it out loud. {A} hands over a list, and by line two it’s decided.',
      '{B}은 소리 내어 걱정해요. {A}이 목록을 건네면, 두 번째 줄에서 정해져요.',
    ],
  },
  'garden+river': {
    opener: [
      '{B} wants to drive all night. {A} packed sandwiches.',
      '{B}은 밤새 달리고 싶어 해요. {A}은 샌드위치를 싸 왔고요.',
    ],
    openerYoung: [
      '{B} wants to see everything in one day. {A} packed sandwiches.',
      '{B}은 하루에 다 보고 싶어 해요. {A}은 샌드위치를 싸 왔고요.',
    ],
    so: ['So {A} makes sure {B} takes a break.', '그래서 {A}이 {B}을 쉬었다 가게 해요.'],
    row: [
      '{B} wants to drive all night. {A} packed sandwiches, so you stop at the lake.',
      '{B}은 밤새 달리고 싶어 해요. {A}이 샌드위치를 싸 왔으니 호숫가에서 쉬어요.',
    ],
    young: [
      '{B} wants to see everything in one day. {A} packed sandwiches, so you stop at the lake.',
      '{B}은 하루에 다 보고 싶어 해요. {A}이 샌드위치를 싸 왔으니 호숫가에서 쉬어요.',
    ],
  },
  'rain+sun': {
    opener: [
      '{B} tells everybody the plan. One word from {A} in the car, and there’s a new one.',
      '{B}은 모두에게 계획을 말해요. 차 안에서 {A}이 한마디 하면 새 계획이 생겨요.',
    ],
    openerYoung: [
      '{B} tells everybody the plan. One word from {A} on the stairs, and there’s a new one.',
      '{B}은 모두에게 계획을 말해요. 계단에서 {A}이 한마디 하면 새 계획이 생겨요.',
    ],
    so: ['So {B} listens when {A} says something.', '그래서 {A}이 한마디 하면 {B}이 들어요.'],
    row: [
      '{B} tells everybody the plan. One word from {A} in the car, and there’s a new one.',
      '{B}은 모두에게 계획을 말해요. 차 안에서 {A}이 한마디 하면 새 계획이 생겨요.',
    ],
    young: [
      '{B} tells everybody the plan. One word from {A} on the stairs, and there’s a new one.',
      '{B}은 모두에게 계획을 말해요. 계단에서 {A}이 한마디 하면 새 계획이 생겨요.',
    ],
  },
  'sun+steel': {
    opener: [
      '{B} has a rule for everything. {A} is the exception.',
      '{B}에게는 규칙이 다 있어요. 예외는 {A}이에요.',
    ],
    so: ['So {B} bends the rules for {A}.', '그래서 {B}은 {A}에게만은 봐줘요.'],
    row: [
      '{B} has a rule for everything. {A} gets the exception, every time.',
      '{B}에게는 규칙이 다 있어요. 예외는 매번 {A}이에요.',
    ],
  },
  'candle+jewel': {
    opener: [
      '{B} knows what’s wrong with every couch in the store. {A} asks, “So which one?”',
      '{B}은 가게에 있는 소파마다 뭐가 별로인지 알아요. {A}은 “그래서 뭘로 할까?” 해요.',
    ],
    so: ['So {A} gets {B} to pick one.', '그래서 {B}이 하나를 고르게 {A}이 물어봐요.'],
    row: [
      '{B} knows what’s wrong with every couch in the store. {A} asks, “So which one?” and that ends it.',
      '{B}은 가게에 있는 소파마다 뭐가 별로인지 알아요. {A}이 “그래서 뭘로 할까?” 하면 끝나요.',
    ],
  },
  'candle+steel': {
    opener: [
      '{B} decides fast. {A} asks one question, and it goes the other way.',
      '{B}은 빨리 정해요. {A}이 질문 하나를 하면 결정이 뒤집혀요.',
    ],
    so: ['So {A} can change {B}’s mind.', '그래서 {A}은 {B}의 마음을 돌릴 수 있어요.'],
    row: [
      '{B} decides fast and loud. {A} waits an hour, asks one question, and it goes the other way.',
      '{B}은 빠르고 크게 정해요. {A}은 한 시간 기다렸다가 질문 하나를 하고, 결정은 뒤집혀요.',
    ],
  },
  'jewel+tree': {
    opener: [
      '{B} wants all of it. {A} crosses out half, and the rest is good.',
      '{B}은 전부 하고 싶어요. {A}이 절반을 지우면, 남은 건 다 좋아요.',
    ],
    so: ['So {A} trims {B}’s plans.', '그래서 {B}의 계획을 {A}이 다듬어요.'],
    row: [
      '{B} wants all of it. {A} crosses out half, and the half that’s left is good.',
      '{B}은 전부 하고 싶어요. {A}이 절반을 지우면, 남은 절반은 다 좋아요.',
    ],
  },
  'tree+garden': {
    opener: [
      '{A} says what. {B} says when. It’s on the calendar before the coffee’s gone.',
      '{A}이 무엇을, {B}이 언제를 말해요. 커피가 식기 전에 달력에 적혀 있어요.',
    ],
    so: ['So you two make a plan in no time.', '그래서 둘이 계획을 짜면 금방이에요.'],
    row: [
      'Nobody has to. {A} says what, {B} says when, and it’s on the calendar before the coffee is gone.',
      '정할 필요가 없어요. {A}이 무엇을, {B}이 언제를 말하면 커피가 식기 전에 달력에 적혀 있어요.',
    ],
  },
  'flower+steel': {
    opener: [
      '{B} tells everybody no. {A} gets a yes before the sentence is finished.',
      '{B}은 모두에게 안 된다고 해요. {A}은 말을 끝내기도 전에 된다는 답을 들어요.',
    ],
    so: ['So {B} has a soft spot for {A}.', '그래서 {B}은 {A}에게 약해요.'],
    row: [
      '{B} tells everybody else no. {A} gets a yes before the sentence is finished.',
      '{B}은 남들에게는 안 된다고 해요. {A}은 말을 끝내기도 전에 된다는 답을 들어요.',
    ],
  },
  'sun+jewel': {
    opener: [
      '{A} says yes to anything with {B} in it. {B} knows.',
      '{B}이 낀 일이면 {A}은 뭐든 좋대요. {B}도 알아요.',
    ],
    so: ['So {A} rarely says no to {B}.', '그래서 {A}은 {B}에게 싫다는 말을 잘 못 해요.'],
    row: [
      '{A} would say yes to anything with {B} in it. {B} knows, and picks carefully.',
      '{B}이 낀 일이면 {A}은 뭐든 좋대요. {B}도 그걸 알아서 신중하게 골라요.',
    ],
  },
  'candle+river': {
    opener: [
      '{A} gives one look across the table. {B} already has the coats.',
      '{A}이 식탁 너머로 눈짓을 해요. {B}은 벌써 외투를 챙기고 있어요.',
    ],
    so: ['So one look is enough.', '그래서 눈짓 한 번이면 통해요.'],
    row: [
      'Neither of you, out loud. One look across the table and you’re both getting your coats.',
      '말로는 아무도요. 식탁 너머로 눈 한 번 마주치면 둘 다 외투를 챙기고 있어요.',
    ],
  },
  'mountain+rain': {
    opener: [
      '{B} says, “Should we just stay in?” {A} already has the blanket.',
      '{B}이 “그냥 집에 있을까?” 해요. {A}은 벌써 담요를 들고 있어요.',
    ],
    openerFriends: [
      '{B} says, “My place?” {A} is already at the door with chips.',
      '{B}이 “우리 집?” 해요. {A}은 벌써 과자를 들고 문 앞이에요.',
    ],
    openerYoung: [
      '{B} says, “Movie?” {A} already has the snacks.',
      '{B}이 “영화 볼까?” 해요. {A}은 벌써 과자를 들고 있어요.',
    ],
    so: ['So you often want the same thing.', '그래서 하고 싶은 게 자주 같아요.'],
    row: [
      'Nobody, mostly. One of you says, “Should we just stay in?” and the other already has the blanket.',
      '대부분 아무도요. 한 사람이 “그냥 집에 있을까?” 하면 다른 사람은 벌써 담요를 들고 있어요.',
    ],
    friends: [
      'One of you says, “My place?” and the other is at the door with chips.',
      '한 사람이 “우리 집?” 하면 다른 사람은 벌써 과자를 들고 문 앞이에요.',
    ],
    young: [
      'One of you says, “Movie?” and the other already has the snacks.',
      '한 사람이 “영화 볼까?” 하면 다른 사람은 벌써 과자를 들고 있어요.',
    ],
  },
  'tree+steel': {
    opener: [
      '{A} says left. {B} says right. Whoever has the car keys wins.',
      '{A}은 왼쪽, {B}은 오른쪽이래요. 차 키를 든 사람이 이겨요.',
    ],
    openerYoung: [
      '{A} says left. {B} says right. Whoever has the snacks wins.',
      '{A}은 왼쪽, {B}은 오른쪽이래요. 과자를 든 사람이 이겨요.',
    ],
    so: ['So neither of you gives in first.', '그래서 둘 다 먼저 안 져요.'],
    row: [
      'Both of you, at the same time, in different directions. Whoever has the car keys wins.',
      '둘 다요, 동시에, 다른 방향으로요. 차 키를 든 사람이 이겨요.',
    ],
    young: [
      'Both of you, at the same time, in different directions. Whoever has the snacks wins.',
      '둘 다요, 동시에, 다른 방향으로요. 과자를 든 사람이 이겨요.',
    ],
  },
  'flower+jewel': {
    opener: [
      '{B} says what’s wrong with the plan. {A} does it anyway and sends a photo.',
      '{B}이 계획의 문제점을 말해요. {A}은 그래도 하고 사진을 보내요.',
    ],
    so: ['So {B} objects and {A} goes ahead.', '그래서 {B}이 말려도 {A}은 해요.'],
    row: [
      '{B} says what’s wrong with the plan. {A} does it anyway and sends a photo.',
      '{B}이 계획의 문제점을 말해요. {A}은 그래도 하고 사진을 보내요.',
    ],
  },
  'sun+river': {
    opener: [
      '{A} says it’s settled. {B} says, “Unless.”',
      '{A}은 다 정해졌대요. {B}은 “아니면” 해요.',
    ],
    so: ['So what {A} settles, {B} opens again.', '그래서 {A}이 정해 놓으면 {B}이 다시 물어요.'],
    row: [
      '{A} says it’s settled. {B} says, “Unless,” and you’re both wide awake again.',
      '{A}은 다 정해졌대요. {B}이 “아니면” 하는 순간 둘 다 잠이 깨요.',
    ],
  },
  'candle+rain': {
    opener: [
      '{A} goes with a feeling. {B} already checked the weather, twice.',
      '{A}은 느낌으로 정해요. {B}은 날씨를 벌써 두 번 확인했어요.',
    ],
    so: [
      'So {A} trusts a feeling and {B} double-checks.',
      '그래서 {A}은 느낌을 믿고 {B}은 한 번 더 봐요.',
    ],
    row: [
      '{A} decides by feel, {B} by worry. Write it down tonight, before you both sleep on it.',
      '{A}은 느낌으로, {B}은 걱정으로 정해요. 자고 일어나기 전에 적어 두세요.',
    ],
  },
  'tree+flower': {
    opener: [
      '{A} goes straight at it. {B} goes around. Both say, “Told you.”',
      '{A}은 곧장 가고 {B}은 돌아서 가요. 도착하면 둘 다 “거봐” 해요.',
    ],
    so: [
      'So you want the same thing and get there differently.',
      '그래서 원하는 건 같고 가는 길만 달라요.',
    ],
    row: [
      '{A} goes straight at it. {B} goes around. You meet at the same door, both saying, “Told you.”',
      '{A}은 곧장 가고 {B}은 돌아서 가요. 같은 문 앞에서 만나 둘 다 “거봐” 해요.',
    ],
  },
  'sun+candle': {
    opener: [
      '{A} decides for the whole group. {B} notices who’s missing.',
      '{A}은 모두를 위해 정해요. {B}은 누가 빠졌는지 알아채요.',
    ],
    so: [
      'So {A} sees the group and {B} sees each person.',
      '그래서 {A}은 모두를 보고 {B}은 한 사람씩 봐요.',
    ],
    row: [
      '{A} decides for the whole group. {B} decides for the two people who matter that night.',
      '{A}은 모두를 위해 정하고, {B}은 그날 밤 제일 중요한 두 사람을 위해 정해요.',
    ],
    friends: [
      '{A} decides for the whole group. {B} notices who’s missing.',
      '{A}은 모두를 위해 정해요. {B}은 누가 빠졌는지 알아채요.',
    ],
  },
  'mountain+garden': {
    opener: [
      '{A} says no by not moving. {B} says no by cooking something else.',
      '{A}은 안 움직이는 걸로 싫다고 해요. {B}은 다른 요리를 하는 걸로요.',
    ],
    so: ['So neither of you says no out loud.', '그래서 둘 다 싫다는 말을 대놓고 안 해요.'],
    row: [
      '{A} says no by not moving. {B} says no by cooking something else.',
      '{A}은 안 움직이는 걸로 싫다고 해요. {B}은 다른 요리를 하는 걸로요.',
    ],
  },
  'steel+jewel': {
    opener: [
      '{A} cuts the list to three. {B} knows which one isn’t good enough.',
      '{A}이 셋으로 줄여요. 모자란 하나는 {B}이 알아요.',
    ],
    so: ['So {A} cuts fast and {B} looks closely.', '그래서 {A}은 빨리 줄이고 {B}은 꼼꼼히 봐요.'],
    row: [
      '{A} cuts the list to three. {B} knows which of the three isn’t good enough.',
      '{A}이 셋으로 줄여요. 그중에 모자란 하나는 {B}이 알아요.',
    ],
  },
  'river+rain': {
    opener: [
      '{A} and {B} talked until it was decided. Neither one knows who decided.',
      '{A}과 {B}은 정해질 때까지 얘기했어요. 누가 정했는지는 둘 다 몰라요.',
    ],
    so: ['So you two decide by talking.', '그래서 둘은 얘기하다 보면 정해져요.'],
    row: [
      'You talk about it until it’s decided, and neither of you can say who decided.',
      '정해질 때까지 얘기해요. 누가 정했는지는 둘 다 몰라요.',
    ],
  },
  'tree+tree': {
    opener: [
      '{A} won’t bend. {B} won’t bend. One “Fine, your turn,” and the weekend can start.',
      '{A}도 안 굽히고 {B}도 안 굽혀요. “그래, 네 차례” 한마디면 주말이 시작돼요.',
    ],
    so: ['So neither of you likes to give in.', '그래서 둘 다 져 주는 걸 싫어해요.'],
    row: [
      'Both of you. The weekend starts when somebody finally says, “Fine, your turn.”',
      '둘 다요. 누군가 드디어 “그래, 네 차례”라고 해야 주말이 시작돼요.',
    ],
  },
  'flower+flower': {
    opener: [
      '{A} says, “I’m easy.” So does {B}. Both already looked at the menu.',
      '{A}은 “난 아무거나” 해요. {B}도요. 둘 다 메뉴는 벌써 봐 뒀어요.',
    ],
    so: [
      'So you both know what you want and don’t say it.',
      '그래서 둘 다 원하는 게 있어도 말은 안 해요.',
    ],
    row: [
      'You both say, “I’m easy,” and you both already looked at the menu.',
      '둘 다 “난 아무거나” 해요. 그리고 둘 다 메뉴는 벌써 봐 뒀어요.',
    ],
  },
  'sun+sun': {
    opener: [
      '{A} leads the way. So does {B}. Half the group follows each.',
      '{A}도 앞장서고 {B}도 앞장서요. 절반은 이쪽을, 절반은 저쪽을 따라가요.',
    ],
    so: ['So you both like to be in front.', '그래서 둘 다 앞에 서는 걸 좋아해요.'],
    row: [
      'Both of you, out loud, at once. Half the group follows one, half the other.',
      '둘 다요, 큰 소리로, 동시에요. 절반은 이쪽을, 절반은 저쪽을 따라가요.',
    ],
  },
  'candle+candle': {
    opener: [
      '{A} and {B} each noticed the other was tired. Both left the party early.',
      '{A}과 {B}은 서로 상대가 피곤한 걸 알아챘어요. 그래서 둘 다 일찍 나왔어요.',
    ],
    so: ['So you both look out for the other one.', '그래서 둘 다 상대부터 살펴요.'],
    row: [
      'You each notice the other one is tired. Nobody says so, and you both leave early.',
      '서로 상대가 피곤한 걸 알아채요. 아무도 말은 안 하고, 둘이 같이 일찍 자리에서 일어나요.',
    ],
  },
  'mountain+mountain': {
    opener: [
      '{A} won’t pick first. Neither will {B}. The pizza place knows the order.',
      '{A}도 먼저 안 고르고 {B}도 안 골라요. 피자집이 두 분 주문을 외우고 있어요.',
    ],
    so: ['So neither of you wants to go first.', '그래서 둘 다 먼저 정하기 싫어해요.'],
    row: [
      'Nobody moves first. By now the pizza place knows the order for both of you.',
      '아무도 먼저 안 움직여요. 이제는 피자집이 두 분 주문을 외우고 있어요.',
    ],
  },
  'garden+garden': {
    opener: [
      '{A} asks, “What do you want?” {B} asks, “What do you want?”',
      '{A}이 “너 뭐 먹고 싶어?” 하면, {B}이 “너는 뭐 먹고 싶어?” 해요.',
    ],
    so: ['So you both ask first and answer last.', '그래서 둘 다 묻는 건 먼저, 대답은 나중이에요.'],
    row: [
      'You both ask, “What do you want?” until somebody gets hungry enough to answer.',
      '둘 다 “너 뭐 먹고 싶어?”만 물어요. 먼저 배고픈 사람이 대답할 때까지요.',
    ],
  },
  'steel+steel': {
    opener: [
      '{A} and {B} decide in under a minute. The group photo took twenty.',
      '{A}과 {B}은 일 분이면 정해요. 단체 사진은 이십 분이 걸렸어요.',
    ],
    so: ['So neither of you thinks about it for long.', '그래서 둘 다 오래 고민하지 않아요.'],
    row: [
      'Both of you, in under a minute. The group photo still took twenty.',
      '둘 다요, 일 분 안에요. 그래도 단체 사진은 이십 분이 걸렸어요.',
    ],
    married: [
      'Both of you, in under a minute. The paint color still took a month.',
      '둘 다요, 일 분 안에요. 그래도 페인트 색은 한 달이 걸렸어요.',
    ],
  },
  'jewel+jewel': {
    opener: [
      '{A} has a better idea. So does {B}. The links keep coming.',
      '{A}에게 더 좋은 생각이 있대요. {B}에게도요. 링크가 계속 오가요.',
    ],
    so: ['So you both keep looking for the better one.', '그래서 둘 다 더 나은 걸 계속 찾아요.'],
    row: [
      'You both have a better idea. The links go back and forth until one of you writes, “Okay, yours.”',
      '둘 다 더 좋은 게 있대요. 한 사람이 “그래, 네 걸로”라고 쓸 때까지 링크가 오가요.',
    ],
  },
  'river+river': {
    opener: [
      '{A} and {B} went out for milk. Three hours later they own a lamp.',
      '{A}과 {B}은 우유를 사러 나갔어요. 세 시간 뒤에 스탠드를 들고 왔어요.',
    ],
    so: ['So neither of you sticks to the list.', '그래서 둘 다 적어 둔 대로 안 해요.'],
    row: [
      'Nobody. You leave for groceries and come back three hours later with a lamp.',
      '아무도요. 장 보러 나갔다가 세 시간 뒤에 스탠드를 사 들고 와요.',
    ],
  },
  'rain+rain': {
    opener: [
      '{A} says, “It’s fine.” {B} says, “It’s fine.” Neither one believes it.',
      '{A}도 “괜찮아”, {B}도 “괜찮아”. 둘 다 안 믿어요.',
    ],
    so: ['So you both worry and don’t say it.', '그래서 둘 다 걱정하면서 말은 안 해요.'],
    row: [
      'You both say, “It’s fine,” and you both know it isn’t. The second try is always better.',
      '둘 다 “괜찮아” 하고, 둘 다 안 괜찮은 걸 알아요. 두 번째 얘기할 때가 늘 더 나아요.',
    ],
  },
}

/**
 * Who acts first in the scene of a pair, so that no other part of the report says the opposite.
 *  - A, B: that one. onlyA: that one, and the other one doesn't move at all.
 *  - both: they do the same thing.
 *  - either: the scene doesn't say.
 *  - beside: the scene has its own order, so only START_BESIDE fits next to it.
 *  - nobody: the scene says so, and there is no row about who goes first.
 */
export type Mover = 'A' | 'B' | 'onlyA' | 'both' | 'either' | 'beside' | 'nobody'

export const MOVES_FIRST: Readonly<Record<string, Mover>> = {
  'tree+sun': 'B',
  'tree+candle': 'A',
  'flower+sun': 'B',
  'flower+candle': 'beside',
  'sun+mountain': 'A',
  'sun+garden': 'A',
  'candle+mountain': 'beside',
  'candle+garden': 'beside',
  'mountain+steel': 'B',
  'mountain+jewel': 'either',
  'garden+steel': 'B',
  'garden+jewel': 'beside',
  'steel+river': 'A',
  'steel+rain': 'A',
  'jewel+river': 'either',
  'jewel+rain': 'beside',
  'river+tree': 'B',
  'river+flower': 'beside',
  'rain+tree': 'B',
  'rain+flower': 'beside',
  'tree+mountain': 'onlyA',
  'flower+garden': 'beside',
  'flower+mountain': 'B',
  'mountain+river': 'beside',
  'garden+rain': 'beside',
  'garden+river': 'B',
  'rain+sun': 'B',
  'sun+steel': 'either',
  'candle+jewel': 'beside',
  'candle+steel': 'B',
  'jewel+tree': 'B',
  'tree+garden': 'beside',
  'flower+steel': 'either',
  'sun+jewel': 'A',
  'candle+river': 'nobody',
  'mountain+rain': 'nobody',
  'tree+steel': 'both',
  'flower+jewel': 'beside',
  'sun+river': 'beside',
  'candle+rain': 'beside',
  'tree+flower': 'A',
  'sun+candle': 'A',
  'mountain+garden': 'nobody',
  'steel+jewel': 'A',
  'river+rain': 'nobody',
  'tree+tree': 'both',
  'flower+flower': 'both',
  'sun+sun': 'both',
  'candle+candle': 'both',
  'mountain+mountain': 'nobody',
  'garden+garden': 'both',
  'steel+steel': 'both',
  'jewel+jewel': 'beside',
  'river+river': 'beside',
  'rain+rain': 'both',
}

/**
 * Whom the scene shows asking or noticing what the other one wants. Nothing else in the report may
 * say that this one didn't ask or didn't see it.
 */
export const LOOKS_OUT: Readonly<Record<string, 'A' | 'B' | 'both'>> = {
  'tree+candle': 'A',
  'candle+mountain': 'A',
  'candle+garden': 'both',
  'jewel+rain': 'A',
  'rain+flower': 'B',
  'garden+rain': 'A',
  'candle+jewel': 'A',
  'candle+steel': 'A',
  'sun+candle': 'B',
  'candle+candle': 'both',
  'garden+garden': 'both',
  'rain+rain': 'both',
}

/** The row of two pictures, and whether the first person has the first picture of the key. */
export function decidesOf(
  a: DayPicture,
  b: DayPicture
): { key: string; text: Decides; swapped: boolean } {
  const key = `${a}+${b}`
  if (DECIDES[key]) return { key, text: DECIDES[key], swapped: false }
  const other = `${b}+${a}`
  return { key: other, text: DECIDES[other], swapped: true }
}
