/**
 * Where the person is met. The place comes from the birth chart once and stays the same for every
 * date of the year; the day only picks the row: weekday, weekend (and public holidays), or the week
 * between the holidays. `at` is the old rule in everyday words. The scenes and errands are our own
 * examples for it and are listed as such under "How sure is each part?".
 *
 * {who} is the person's work, or "someone new" when the birth time is missing. {d} is "Tuesday the 3rd";
 * {on} is "on August 3", or "in August" in the free part.
 */
import type { Bi, PlaceId } from '../types'
import type { DayKind } from '../facts/dates'
import { b } from '../words'

export interface PlaceRow {
  /** The order of the month. */
  order: Bi
  /** The same day as a short line under the scene, after the weekday. */
  line: Bi
}
export interface PlaceScene {
  headline: Bi
  text: Bi
}
export interface Place {
  /** Ends the sentence "Most likely …" / "… 만나기 쉬워요". */
  at: Bi
  /** What the house or the letter stands for, for the reason. */
  means: Bi
  /** Screen 1 without a face. Only where no birth time is needed for the place. */
  top?: Bi
  scene: Readonly<Record<DayKind, PlaceScene>>
  rows: Readonly<Record<DayKind, readonly PlaceRow[]>>
}

const row = (order: Bi, line: Bi): PlaceRow => ({ order, line })
const scene = (headline: Bi, text: Bi): PlaceScene => ({ headline, text })

export const PLACES: Readonly<Record<PlaceId, Place>> = {
  h2: {
    at: b('where you shop or pay for something', '물건을 사거나 맡기는 곳에서'),
    means: b('money and the things you pay for', '돈과 물건'),
    scene: {
      weekday: scene(
        b('Two people at one counter.', '계산대 앞에 둘이 서 있어요.'),
        b(
          'You finally pick up the thing you kept putting off. The other person at the counter is {who}, and neither of you is in a hurry.',
          '한참 미루던 물건을 드디어 찾으러 갔어요. 계산대 앞에 같이 선 사람은 {who:이에요}. 둘 다 서두르지 않아요.'
        )
      ),
      weekend: scene(
        b('You both reach for the same lamp.', '같은 조명에 동시에 손이 가요.'),
        b(
          'A flea market, a crowded table. The other hand on the lamp belongs to {who}.',
          '벼룩시장, 물건이 가득한 테이블이에요. 같은 조명을 잡은 사람은 {who:이에요}.'
        )
      ),
      holiday: scene(
        b('One good gift is left.', '괜찮은 선물이 하나 남았어요.'),
        b(
          'The shop is full, and you are late with a present. The other person looking at the same shelf is {who}.',
          '가게는 붐비고, 선물은 아직 못 샀어요. 같은 선반을 보고 있는 사람은 {who:이에요}.'
        )
      ),
    },
    rows: {
      weekday: [
        row(
          b('Run the errand you put off, on {d}.', '{d}, 미뤄 둔 볼일을 보러 가세요.'),
          b('Pick up your order in person.', '주문한 물건을 직접 찾으러 가세요.')
        ),
        row(
          b('Buy it at the shop on {d}, not online.', '{d}엔 온라인 말고 가게에 가서 사세요.'),
          b('A small shop, on your way home.', '집에 오는 길에 작은 가게요.')
        ),
        row(
          b('Get something repaired on {d}.', '{d}, 고장 난 물건을 맡기러 가세요.'),
          b('A repair shop. Bring the old jacket.', '수선집이요. 오래된 재킷을 들고 가세요.')
        ),
      ],
      weekend: [
        row(
          b('Go to a flea market on {d}.', '{d}, 벼룩시장에 가세요.'),
          b('A flea market, before noon.', '벼룩시장이요. 점심 전에 가세요.')
        ),
        row(
          b('Go to the farmers market on {d}.', '{d}, 농산물 시장에 가세요.'),
          b('A farmers market. Take the slow lane.', '농산물 시장이요. 천천히 둘러보세요.')
        ),
        row(
          b('Browse a secondhand shop on {d}.', '{d}, 중고 가게를 둘러보세요.'),
          b('A secondhand shop, one full hour.', '중고 가게에서 딱 한 시간이요.')
        ),
      ],
      holiday: [
        row(
          b('Return that gift in person on {d}.', '{d}, 선물을 직접 바꾸러 가세요.'),
          b('The return counter. Go yourself.', '교환 창구요. 직접 가세요.')
        ),
      ],
    },
  },
  h3: {
    at: b('close to home, on your block or in a class', '집 가까운 데서, 동네나 저녁 수업에서'),
    means: b('your neighborhood, classes and messages', '동네와 수업, 연락'),
    scene: {
      weekday: scene(
        b('You already know the face.', '이미 아는 얼굴이에요.'),
        b(
          'An evening class, ten minutes from your door. Two seats down sits somebody you have seen on your street: {who}.',
          '집에서 10분 거리, 저녁 수업이에요. 두 자리 옆에 동네에서 본 얼굴이 앉아 있어요. {who:이에요}.'
        )
      ),
      weekend: scene(
        b('Somebody from your own street.', '우리 동네 사람이에요.'),
        b(
          'A yard sale three doors down. You stop to look at the same box of records as {who}.',
          '세 집 건너에서 안 쓰는 물건을 팔아요. 같은 상자를 들여다보는 사람은 {who:이에요}.'
        )
      ),
      holiday: scene(
        b('The neighbor you never talked to.', '말 한번 안 해 본 이웃이에요.'),
        b(
          'Your street is quiet this week. You take the trash out at the same time as {who}, two doors down.',
          '연휴라 동네가 조용해요. 쓰레기를 버리러 나갔다가 두 집 건너 사는 {who:과} 마주쳐요.'
        )
      ),
    },
    rows: {
      weekday: [
        row(
          b('Go to a class near home on {d}.', '{d}, 집 근처 저녁 수업에 가세요.'),
          b('An evening class near home.', '집 근처 저녁 수업이요.')
        ),
        row(
          b(
            'Take your usual train on {d}, and look up.',
            '{d}엔 늘 타는 지하철에서 고개를 들어 보세요.'
          ),
          b('Your usual ride, with the phone away.', '늘 타는 지하철이요. 휴대폰은 넣어 두세요.')
        ),
        row(
          b('Run your errands on foot on {d}.', '{d}, 동네 볼일은 걸어서 보세요.'),
          b('Errands on foot, on your own block.', '우리 동네를 걸어서 볼일 보기요.')
        ),
      ],
      weekend: [
        row(
          b('Go to something on your street on {d}.', '{d}, 동네에서 열리는 행사에 가세요.'),
          b('A yard sale or a block party.', '동네 벼룩시장이나 주민 행사요.')
        ),
        row(
          b('Walk your own neighborhood on {d}.', '{d}, 우리 동네를 한 바퀴 걸으세요.'),
          b('A long walk, starting at your own door.', '집 앞에서 시작하는 긴 산책이요.')
        ),
        row(
          b('Try a workshop near home on {d}.', '{d}, 집 근처 하루 수업에 가 보세요.'),
          b('A one-day workshop down the road.', '가까운 곳에서 하는 하루 수업이요.')
        ),
      ],
      holiday: [
        row(
          b('Bring a neighbor something sweet on {d}.', '{d}, 이웃에게 간식을 갖다 주세요.'),
          b('Something sweet for a neighbor.', '이웃에게 간식 갖다주기요.')
        ),
      ],
    },
  },
  h4: {
    at: b('at a family table or a housewarming', '가족 식사나 집들이에서'),
    means: b('home and family', '집과 가족'),
    scene: {
      weekday: scene(
        b('A cousin brings a friend.', '사촌이 친구를 데려와요.'),
        b(
          'Dinner with family, on a weeknight. The friend your cousin brought is {who}. You both end up in the kitchen with the dishes.',
          '평일 저녁, 가족 식사예요. 사촌이 데려온 친구는 {who:이에요}. 어쩌다 둘이 부엌에서 설거지를 하게 돼요.'
        )
      ),
      weekend: scene(
        b('The last two in the kitchen.', '부엌에 마지막까지 남은 둘이에요.'),
        b(
          'A housewarming. The cake is gone, and two people are left at the sink: you and {who}.',
          '집들이예요. 케이크는 다 먹었고, 싱크대 앞에 두 사람이 남았어요. 나와 {who:이에요}.'
        )
      ),
      holiday: scene(
        b('One extra chair at the table.', '식탁에 의자가 하나 더 있어요.'),
        b(
          'The family is together, and one chair is new. It is for {who}, a friend who could not fly home.',
          '가족이 다 모였는데 의자가 하나 더 있어요. 고향에 못 간 친구 자리예요. {who:이에요}.'
        )
      ),
    },
    rows: {
      weekday: [
        row(
          b('Go to a family dinner on {d}.', '{d}, 가족 저녁 자리에 가세요.'),
          b('A family dinner on a weeknight.', '평일에 하는 가족 저녁이요.')
        ),
        row(
          b('Have people over for dinner on {d}.', '{d}, 집에 사람들을 불러 저녁을 드세요.'),
          b('A small dinner at your place.', '우리 집에서 하는 작은 저녁이요.')
        ),
        row(
          b('Help a relative at home on {d}.', '{d}, 친척 집 일을 도우러 가세요.'),
          b("A hand with something at a relative's house.", '친척 집에서 일손 돕기요.')
        ),
      ],
      weekend: [
        row(
          b('Say yes to the housewarming on {d}.', '{d}, 집들이에 간다고 하세요.'),
          b('A housewarming or a long family lunch.', '집들이나 길게 먹는 가족 점심이요.')
        ),
        row(
          b('Visit your hometown on {d}.', '{d}, 고향에 다녀오세요.'),
          b('A day back in your hometown.', '고향에서 보내는 하루요.')
        ),
        row(
          b('Cook lunch for the family on {d}.', '{d}, 가족 점심을 직접 차리세요.'),
          b('Lunch with the family. You cook.', '가족 점심이요. 요리는 내가 해요.')
        ),
      ],
      holiday: [
        row(
          b('Stay for the long family dinner on {d}.', '{d}, 가족 저녁에 끝까지 있으세요.'),
          b(
            'The long family dinner. Stay for dessert.',
            '길어지는 가족 저녁이요. 디저트까지 있으세요.'
          )
        ),
      ],
    },
  },
  h5: {
    at: b('somewhere you went just for fun', '그냥 놀러 간 자리에서'),
    means: b('fun, dating and things you do for joy', '노는 일과 데이트'),
    scene: {
      weekday: scene(
        b('Same table, by chance.', '어쩌다 같은 테이블이에요.'),
        b(
          'A cooking class on a weeknight. The last free place is next to {who}. Nobody planned it.',
          '평일 저녁 요리 수업이에요. 하나 남은 자리가 {who} 옆이에요. 아무도 계획한 게 아니에요.'
        )
      ),
      weekend: scene(
        b('You both get the words wrong.', '둘 다 가사를 틀려요.'),
        b(
          'A live show, and a chorus everybody sings. The one next to you, {who}, gets the same line wrong.',
          '다 같이 따라 부르는 공연이에요. 옆자리의 {who:도} 같은 부분에서 가사를 틀려요.'
        )
      ),
      holiday: scene(
        b('You took the wrong coat.', '외투가 바뀌었어요.'),
        b(
          'A party between the holidays. You leave in the wrong coat and have to come back. It belongs to {who}.',
          '연말 파티예요. 남의 외투를 입고 나왔다가 다시 돌아가요. 외투 주인은 {who:이에요}.'
        )
      ),
    },
    rows: {
      weekday: [
        row(
          b('Book a cooking class for {d}.', '{d}, 요리 수업을 예약하세요.'),
          b('A cooking class or a trivia night.', '요리 수업이나 퀴즈 모임이요.')
        ),
        row(
          b('Go to a small concert on {d}.', '{d}, 작은 공연에 가세요.'),
          b('A small concert. Stand near the side.', '작은 공연이요. 옆쪽에 서 보세요.')
        ),
        row(
          b('Go to a game night on {d}.', '{d}, 게임 모임에 가세요.'),
          b(
            'A game night. Join the table that is one short.',
            '게임 모임이요. 한 명 모자란 테이블에 앉으세요.'
          )
        ),
      ],
      weekend: [
        row(
          b('Go to a live show on {d}.', '{d}, 공연을 보러 가세요.'),
          b('A live show, up front.', '공연이요. 앞쪽으로 가세요.')
        ),
        row(
          b('Say yes to the party on {d}.', '{d}, 파티에 간다고 하세요.'),
          b("A friend's party. Give it one hour.", '친구 파티요. 한 시간만 있어 보세요.')
        ),
        row(
          b('Try a dance class on {d}.', '{d}, 댄스 수업에 가 보세요.'),
          b('A dance class. Come alone.', '댄스 수업이요. 혼자 가세요.')
        ),
      ],
      holiday: [
        row(
          b('Go to the party on {d}.', '{d}, 연말 파티에 가세요.'),
          b('The party between the holidays.', '연말 파티요.')
        ),
      ],
    },
  },
  h6: {
    at: b(
      'in your daily routine, at the gym or the coffee counter',
      '매일 가는 곳, 헬스장이나 커피 가게에서'
    ),
    means: b('daily work and routine', '매일 하는 일과 습관'),
    scene: {
      weekday: scene(
        b('The third time you see them.', '세 번째 보는 얼굴이에요.'),
        b(
          'The same face at your coffee counter, three weeks in a row. Today one of you says hi. It is {who}.',
          '3주째 커피 가게에서 보는 얼굴이에요. 오늘은 누군가 먼저 인사해요. {who:이에요}.'
        )
      ),
      weekend: scene(
        b('Same place, same hour, same person.', '같은 곳, 같은 시간, 같은 사람이에요.'),
        b(
          'Your usual workout. The spot next to yours is taken again, by {who}.',
          '늘 하는 운동 시간이에요. 옆자리에 또 같은 사람이 있어요. {who:이에요}.'
        )
      ),
      holiday: scene(
        b('The gym is nearly empty.', '헬스장이 거의 비었어요.'),
        b(
          'Everyone else is away. Two people are left at the gym: you and {who}.',
          '다들 어디론가 떠났어요. 헬스장에 남은 두 사람은 나와 {who:이에요}.'
        )
      ),
    },
    rows: {
      weekday: [
        row(
          b('Get your coffee in person on {d}.', '{d}엔 커피를 직접 사러 가세요.'),
          b(
            'Your usual coffee counter, at your usual time.',
            '늘 가는 커피 가게, 늘 가는 시간이요.'
          )
        ),
        row(
          b('Go to the gym on {d}, at your usual hour.', '{d}, 늘 가던 시간에 헬스장에 가세요.'),
          b('The gym. Stay ten minutes longer.', '헬스장이요. 10분만 더 있다 오세요.')
        ),
        row(
          b('Have lunch at your usual place on {d}.', '{d} 점심은 늘 가는 집에서 드세요.'),
          b(
            'Lunch at the usual place. Sit somewhere else.',
            '늘 가는 집에서 점심이요. 자리만 바꿔 앉으세요.'
          )
        ),
      ],
      weekend: [
        row(
          b('Keep your usual workout on {d}.', '{d}, 늘 하던 운동을 하러 가세요.'),
          b(
            "The same class as every week. Don't rush off.",
            '늘 하던 운동이요. 바로 나오지 마세요.'
          )
        ),
        row(
          b('Buy your own groceries on {d}.', '{d}, 장을 직접 보러 가세요.'),
          b('Your usual store, with a real list.', '늘 가는 마트요. 목록을 적어 가세요.')
        ),
        row(
          b('Have breakfast at your café on {d}.', '{d}, 단골 카페에서 아침을 드세요.'),
          b('Breakfast at the café you know.', '단골 카페에서 먹는 아침이요.')
        ),
      ],
      holiday: [
        row(
          b('Keep your routine on {d}, even that week.', '{d}에도 하던 대로 하세요.'),
          b('Your normal routine, while everyone is away.', '다들 떠난 사이에, 하던 대로요.')
        ),
      ],
    },
  },
  h7: {
    at: b('one to one, on a set-up date or a project for two', '둘이 마주 앉는 자리에서'),
    means: b('one-to-one ties', '일대일 관계'),
    scene: {
      weekday: scene(
        b('Two chairs, on purpose.', '일부러 마주 놓은 의자 두 개예요.'),
        b(
          'A friend set this up: one evening, one table, two chairs. The other chair is for {who}.',
          '친구가 잡아 준 자리예요. 저녁에 테이블 하나, 의자 두 개. 맞은편은 {who:이에요}.'
        )
      ),
      weekend: scene(
        b('Coffee for two, set up by a friend.', '친구가 잡아 준 커피 약속이에요.'),
        b(
          'Your friend gave out your number, and you said fine. Now you sit across from {who}, and the coffee is still too hot.',
          '친구가 번호를 줘도 되냐고 해서 그러라고 했어요. 지금 {who:과} 마주 앉아 있고, 커피는 아직 뜨거워요.'
        )
      ),
      holiday: scene(
        b('Your friend gets a call and leaves.', '친구가 전화를 받고 나가 버려요.'),
        b(
          'An old friend is in town and brings one person along: {who}. Ten minutes later it is just the two of you.',
          '오랜만에 온 친구가 한 사람을 데려왔어요. {who:이에요}. 10분 뒤엔 둘만 남아요.'
        )
      ),
    },
    rows: {
      weekday: [
        row(
          b('Let a friend set you up for {d}.', '{d}, 친구가 해 주는 소개를 받으세요.'),
          b(
            'One hour in the evening, set up by a friend.',
            '친구가 잡아 준 자리요. 저녁에 한 시간이면 돼요.'
          )
        ),
        row(
          b('Take the one-to-one meeting on {d}.', '{d}, 둘이 하는 미팅에 나가세요.'),
          b('A meeting for two, in person.', '직접 만나서 둘이 하는 미팅이요.')
        ),
        row(
          b('Ask one person to lunch on {d}.', '{d}, 한 사람에게 점심을 먹자고 하세요.'),
          b('Lunch with somebody you know a little.', '조금 아는 사람과 먹는 점심이요.')
        ),
      ],
      weekend: [
        row(
          b('Say yes to a set-up coffee on {d}.', '{d}, 소개로 만나는 커피에 나가세요.'),
          b('A set-up coffee. One hour is enough.', '소개로 만나는 커피요. 한 시간이면 돼요.')
        ),
        row(
          b('Do something for two on {d}.', '{d}, 둘이서 할 수 있는 걸 하세요.'),
          b('Tennis, a museum, anything for two.', '테니스든 전시든, 둘이 하는 거요.')
        ),
        row(
          b('Go for a walk with one person on {d}.', '{d}, 한 사람과 걸으러 가세요.'),
          b('A walk with one person, not a group.', '여럿 말고 한 사람과 걷기요.')
        ),
      ],
      holiday: [
        row(
          b("Meet your friend's friend on {d}.", '{d}, 친구가 데려오는 사람을 만나세요.'),
          b(
            'An old friend in town, and the person they bring.',
            '오랜만에 온 친구와, 같이 온 사람이요.'
          )
        ),
      ],
    },
  },
  h9: {
    at: b('away from home, on a trip or a course', '집에서 먼 곳, 여행이나 강의에서'),
    means: b('travel and study', '여행과 공부'),
    scene: {
      weekday: scene(
        b('"Is this your first time here too?"', '"여기 처음이세요?"'),
        b(
          'A day course, and a room where you know nobody. The seat next to yours goes to {who}.',
          '하루짜리 강의예요. 아는 사람이 하나도 없어요. 옆자리에 앉은 사람은 {who:이에요}.'
        )
      ),
      weekend: scene(
        b('"Is this seat free?" It is.', '"여기 자리 있어요?" 비어 있어요.'),
        b(
          'A day trip with a group, two rows from the front. The person asking for the seat is {who}.',
          '여럿이 가는 당일 여행, 앞에서 두 번째 줄이에요. 옆에 앉아도 되냐고 묻는 사람은 {who:이에요}.'
        )
      ),
      holiday: scene(
        b('Your flight is late. So is theirs.', '내 비행기도, 그 사람 비행기도 늦어요.'),
        b(
          'A full airport and one free outlet. The other person who needs it is {who}.',
          '사람이 가득한 공항에 콘센트가 하나 비었어요. 같이 쓰게 된 사람은 {who:이에요}.'
        )
      ),
    },
    rows: {
      weekday: [
        row(
          b('Take a day course on {d}.', '{d}, 하루짜리 강의를 들으러 가세요.'),
          b('A day course, all in one room.', '하루짜리 강의요. 종일 한 교실에서요.')
        ),
        row(
          b('Go to a talk on {d}.', '{d}, 강연을 들으러 가세요.'),
          b('An evening talk. Sit near the front.', '저녁 강연이요. 앞쪽에 앉으세요.')
        ),
        row(
          b('Try a language class on {d}.', '{d}, 외국어 수업에 가 보세요.'),
          b('A language class. Go to the first one.', '외국어 수업이요. 첫 시간만 들어 보세요.')
        ),
      ],
      weekend: [
        row(
          b('Take a day trip on {d}.', '{d}, 당일 여행을 가세요.'),
          b('A day trip with a group.', '여럿이 가는 당일 여행이요.')
        ),
        row(
          b('See a museum in another city on {d}.', '{d}, 다른 도시의 박물관에 가세요.'),
          b("A museum in a city you don't know.", '잘 모르는 도시의 박물관이요.')
        ),
        row(
          b(
            'Take a guided walk in another town on {d}.',
            '{d}, 다른 동네의 안내 산책에 가 보세요.'
          ),
          b(
            'A guided walk. Ask the guide one question.',
            '안내하는 사람이 있는 산책이요. 하나는 꼭 물어보세요.'
          )
        ),
      ],
      holiday: [
        row(
          b('If you travel, travel on {d}.', '여행할 거면 {d}에 떠나세요.'),
          b('A travel day. Keep your charger handy.', '이동하는 날이요. 충전기를 꺼내 두세요.')
        ),
      ],
    },
  },
  h10: {
    at: b('at a work event', '일로 간 행사에서'),
    means: b('career', '직업'),
    scene: {
      weekday: scene(
        b('One person stays to fold the chairs.', '끝까지 남아 의자를 접는 사람이 있어요.'),
        b(
          'Your team is running an event, and now it is over. The one who stays to help you is {who}.',
          '우리 팀 행사가 막 끝났어요. 남아서 같이 치워 주는 사람은 {who:이에요}.'
        )
      ),
      weekend: scene(
        b('Two name tags, one coffee machine.', '이름표 두 개, 커피 기계 하나예요.'),
        b(
          'A trade fair, the last hour. The person waiting for the same machine is {who}.',
          '박람회가 끝나 가요. 같은 커피 기계 앞에 서 있는 사람은 {who:이에요}.'
        )
      ),
      holiday: scene(
        b('Most people have gone home.', '다들 집에 가고 없어요.'),
        b(
          'A friend has people over between the holidays. One of them, from the same office, is {who}, and the two of you are still there.',
          '연말에 친구 집에 모였어요. 친구와 같은 회사 사람 하나가 {who:인데}, 끝까지 남은 건 둘뿐이에요.'
        )
      ),
    },
    rows: {
      weekday: [
        row(
          b('Go to the work event on {d}.', '{d}, 일로 가는 행사에 가세요.'),
          b('The event your team is running.', '우리 팀이 여는 행사요.')
        ),
        row(
          b('Say yes to the meeting on {d}.', '{d} 회의에 들어가세요.'),
          b('A meeting your manager adds you to.', '상사가 불러서 들어간 회의요.')
        ),
        row(
          b('Go along to the client on {d}.', '{d}, 고객을 만나러 같이 가세요.'),
          b('A visit to a client. Go along.', '고객 방문이요. 따라가세요.')
        ),
      ],
      weekend: [
        row(
          b('Go to the trade fair on {d}.', '{d}, 박람회에 가세요.'),
          b('A trade fair or a work trip.', '박람회나 출장이요.')
        ),
        row(
          b('Help out at a work event on {d}.', '{d}, 일로 하는 행사를 도우러 가세요.'),
          b('A work event that needs one more hand.', '손이 하나 모자란 업무 행사요.')
        ),
        row(
          b('Go to an industry meetup on {d}.', '{d}, 업계 모임에 가세요.'),
          b('A meetup for people in your line of work.', '같은 일을 하는 사람들 모임이요.')
        ),
      ],
      holiday: [
        row(
          b("Go to a friend's evening on {d}.", '{d}, 친구 집 연말 모임에 가세요.'),
          b(
            "An evening at a friend's, with people from the same office.",
            '친구네 회사 사람들도 오는 저녁이요.'
          )
        ),
      ],
    },
  },
  h11: {
    at: b(
      'through friends, at a dinner or on a group hike',
      '친구들 사이에서, 저녁 자리나 단체 등산에서'
    ),
    means: b('friends and groups', '친구와 모임'),
    scene: {
      weekday: scene(
        b('"You two should talk."', '"둘이 얘기 잘 통하겠다."'),
        b(
          "Dinner at a friend's place. Your friend says that and walks off. You are left with {who}.",
          '친구 집 저녁이에요. 친구가 그 말만 하고 가 버려요. 옆에 남은 사람은 {who:이에요}.'
        )
      ),
      weekend: scene(
        b('Last in line on the trail.', '산길에서 맨 뒤로 처졌어요.'),
        b(
          'A group hike. You fall behind, and so does {who}.',
          '단체 등산이에요. 나도 뒤로 처지고, {who:도} 뒤로 처져요.'
        )
      ),
      holiday: scene(
        b('You know four people. This is the fifth.', '아는 사람은 넷, 다섯 번째 사람이에요.'),
        b(
          "Open house at a friend's. Somebody hands you a plate and leaves you next to {who}.",
          '친구가 집에 사람들을 불렀어요. 누가 접시를 쥐여 주고는 {who} 옆에 앉혀요.'
        )
      ),
    },
    rows: {
      weekday: [
        row(
          b("Go to your friend's dinner on {d}.", '{d}, 친구가 부르는 저녁에 가세요.'),
          b(
            "A table at a friend's, with people you half know.",
            '친구 집이요. 반쯤 아는 사람들과 먹어요.'
          )
        ),
        row(
          b('Go to the club meeting on {d}.', '{d}, 동호회 모임에 가세요.'),
          b(
            'A club you half know. Stay for the second half.',
            '반쯤 아는 모임이요. 뒤풀이까지 가세요.'
          )
        ),
        row(
          b('Volunteer for an evening on {d}.', '{d} 저녁, 봉사 활동에 가세요.'),
          b('A volunteer shift with a friend.', '친구와 같이 하는 봉사 활동이요.')
        ),
      ],
      weekend: [
        row(
          b('Go on the group hike on {d}.', '{d}, 단체 등산에 가세요.'),
          b(
            'Hills, sandwiches and a slow group. Walk at the back.',
            '산길을 여럿이 천천히 걸어요. 뒤쪽에서 걸으세요.'
          )
        ),
        row(
          b('Volunteer for a morning on {d}.', '{d} 아침, 봉사 활동에 가세요.'),
          b(
            'A volunteer morning. Bring one friend.',
            '아침 봉사 활동이요. 친구 하나와 같이 가세요.'
          )
        ),
        row(
          b('Let your friends bring friends on {d}.', '{d}, 친구의 친구까지 부르세요.'),
          b('Lunch where everybody brings one more person.', '한 사람씩 더 데려오는 점심이요.')
        ),
      ],
      holiday: [
        row(
          b("Drop by your friend's open house on {d}.", '{d}, 친구 집에 잠깐 들르세요.'),
          b("An open house at a friend's.", '친구가 여는 집 모임이요.')
        ),
      ],
    },
  },
  h12: {
    at: b('somewhere quiet, away from the crowd', '사람들과 떨어진 조용한 곳에서'),
    means: b('quiet, private places', '조용하고 사적인 곳'),
    scene: {
      weekday: scene(
        b('The only other lamp that is on.', '불 켜진 자리가 딱 둘이에요.'),
        b(
          'A library, an hour before closing. One other person is still there: {who}.',
          '문 닫기 한 시간 전 도서관이에요. 아직 남아 있는 또 한 사람은 {who:이에요}.'
        )
      ),
      weekend: scene(
        b('You both stepped out for quiet.', '둘 다 조용한 데로 나왔어요.'),
        b(
          'A big party, too loud. On the back steps sits {who}, for the same reason as you.',
          '큰 모임인데 너무 시끄러워요. 뒤쪽 계단에 나와 같은 이유로 앉아 있는 사람은 {who:이에요}.'
        )
      ),
      holiday: scene(
        b('Almost alone in a museum.', '박물관에 거의 혼자예요.'),
        b(
          'It is a loud week, and you picked the quietest room in town. So did {who}.',
          '다들 시끄러운 곳에 간 주예요. 제일 조용한 전시실에 {who:도} 와 있어요.'
        )
      ),
    },
    rows: {
      weekday: [
        row(
          b('Stay late at the library on {d}.', '{d}, 도서관에 늦게까지 있어 보세요.'),
          b('A library, one hour before it closes.', '문 닫기 한 시간 전의 도서관이요.')
        ),
        row(
          b('Spend an hour in a bookstore on {d}.', '{d}, 서점에서 한 시간 있어 보세요.'),
          b('A bookstore. Take the chair in the back.', '서점이요. 안쪽 의자에 앉으세요.')
        ),
        row(
          b('Go to a small reading on {d}.', '{d}, 작은 낭독 모임에 가세요.'),
          b('A reading with ten chairs.', '의자가 열 개뿐인 낭독 모임이요.')
        ),
      ],
      weekend: [
        row(
          b('Go out on {d}, then find the quiet corner.', '{d}, 나가서 조용한 구석을 찾으세요.'),
          b(
            'A big party, and the quiet steps behind it.',
            '큰 모임, 그리고 그 뒤의 조용한 계단이요.'
          )
        ),
        row(
          b('Visit a garden on {d}.', '{d}, 정원이나 수목원에 가세요.'),
          b('A garden, early, before it fills up.', '정원이요. 사람 많아지기 전에 일찍 가세요.')
        ),
        row(
          b('Book a quiet morning class on {d}.', '{d}, 조용한 아침 수업을 예약하세요.'),
          b('A drawing or stretching class, early.', '이른 아침 그림 수업이나 스트레칭이요.')
        ),
      ],
      holiday: [
        row(
          b('Spend an hour somewhere quiet on {d}.', '{d}, 조용한 곳에서 한 시간 보내세요.'),
          b('A small museum, almost empty.', '사람이 거의 없는 작은 박물관이요.')
        ),
      ],
    },
  },
  older: {
    at: b('through someone older than you', '손위 사람이 이어 줘서'),
    means: b('someone older than you', '손위 사람'),
    top: b('Say yes to one coffee {on}.', '{on}, 커피 한 번은 받아 보세요.'),
    scene: {
      weekday: scene(
        b('"I know someone."', '"내가 아는 사람이 있는데."'),
        b(
          'An old boss said that, and you almost said no. Now you are having coffee with {who}.',
          '예전 상사가 그렇게 말했고, 하마터면 거절할 뻔했어요. 지금 {who:과} 커피를 마시고 있어요.'
        )
      ),
      weekend: scene(
        b('Your aunt gave out your number.', '이모가 내 번호를 줬어요.'),
        b(
          'To somebody "very nice." You agreed to one coffee. This is the coffee, with {who}.',
          '"아주 괜찮은 사람"이라면서요. 커피 한 번만 마시기로 했고, 지금 {who:과} 마주 앉아 있어요.'
        )
      ),
      holiday: scene(
        b('Invited "by chance."', '"어쩌다 보니" 같이 초대됐어요.'),
        b(
          'You visit older relatives between the holidays. By pure chance, they say, they also invited {who}.',
          '연말에 어른들 댁에 들렀어요. 어쩌다 보니 {who:도} 불렀대요.'
        )
      ),
    },
    rows: {
      weekday: [
        row(
          b('Say yes to the introduction on {d}.', '{d}, 소개 자리에 나가세요.'),
          b('Coffee with someone an old boss knows.', '예전 상사가 아는 사람과 마시는 커피요.')
        ),
        row(
          b('Have lunch with a mentor on {d}.', '{d}, 이끌어 준 분과 점심을 드세요.'),
          b(
            'Lunch with a mentor. Ask who they know.',
            '이끌어 준 분과 점심이요. 아는 사람이 있는지 물어보세요.'
          )
        ),
        row(
          b("Join an older friend's dinner on {d}.", '{d}, 나이 많은 친구의 저녁 자리에 가세요.'),
          b("Dinner with an older friend's circle.", '나이 많은 친구가 부른 저녁이요.')
        ),
      ],
      weekend: [
        row(
          b('Say yes to the set-up coffee on {d}.', '{d}, 소개로 만나는 커피에 나가세요.'),
          b('One coffee, arranged by a relative.', '친척이 잡아 준 커피 한 잔이요.')
        ),
        row(
          b('Visit an older relative on {d}.', '{d}, 집안 어른을 뵈러 가세요.'),
          b(
            'A visit to an older relative. Stay for tea.',
            '집안 어른 댁이요. 차까지 마시고 오세요.'
          )
        ),
        row(
          b('Go where an older friend takes you on {d}.', '{d}, 나이 많은 친구를 따라가 보세요.'),
          b('An outing an older friend picked.', '나이 많은 친구가 고른 나들이요.')
        ),
      ],
      holiday: [
        row(
          b('Go to the family visit on {d}.', '{d}, 어른들 댁에 인사하러 가세요.'),
          b('A visit to older relatives.', '어른들 댁에 들르는 날이요.')
        ),
      ],
    },
  },
  friend: {
    at: b('through a close friend, a brother or a sister', '친한 친구나 형제자매가 이어 줘서'),
    means: b('a brother, a sister or a close friend', '형제자매나 친한 친구'),
    top: b('Let a friend set you up {on}.', '{on}, 친구가 해 주는 소개를 받으세요.'),
    scene: {
      weekday: scene(
        b('"You two would get along."', '"둘이 잘 맞을 것 같은데."'),
        b(
          'Your best friend said it for weeks. Tonight there is a dinner, and you sit next to {who}.',
          '친한 친구가 몇 주째 하던 말이에요. 오늘 저녁 자리에서 {who} 옆에 앉게 돼요.'
        )
      ),
      weekend: scene(
        b('Your friend is late, on purpose.', '친구가 일부러 늦어요.'),
        b(
          'Three of you were going to meet. "So sorry, running late," your friend writes. That leaves you with {who}.',
          '셋이 보기로 했는데 친구가 "미안, 좀 늦어" 해요. 그래서 {who:과} 둘이 남아요.'
        )
      ),
      holiday: scene(
        b('Your friend brings a plus-one.', '친구가 한 사람을 더 데려와요.'),
        b(
          'It is not for your friend. The seat next to you is kept free for {who}.',
          '친구 짝이 아니에요. 내 옆자리를 {who} 몫으로 비워 놨어요.'
        )
      ),
    },
    rows: {
      weekday: [
        row(
          b('Go to dinner with your friend on {d}.', '{d}, 친구가 부르는 저녁에 가세요.'),
          b("Dinner with your friend's other friends.", '친구의 다른 친구들과 먹는 저녁이요.')
        ),
        row(
          b('Ask a friend to bring someone on {d}.', '{d}, 친구에게 한 사람 데려오라고 하세요.'),
          b('A table for four. You know two of them.', '넷이 만나는 자리요. 아는 사람은 둘이에요.')
        ),
        row(
          b('Meet your friend in the evening on {d}.', '{d} 저녁에 친구를 만나세요.'),
          b('A friend, and whoever comes along.', '친구와, 같이 온 사람이요.')
        ),
      ],
      weekend: [
        row(
          b('Let a friend set you up on {d}.', '{d}, 친구가 해 주는 소개를 받으세요.'),
          b('A plan for three that ends up as two.', '셋이 보기로 했다가 둘이 되는 약속이요.')
        ),
        row(
          b('Go to lunch with friends on {d}.', '{d}, 친구들 점심 모임에 가세요.'),
          b("A long lunch at a friend's.", '친구 집에서 길게 먹는 점심이요.')
        ),
        row(
          b("Say yes to your friend's idea for {d}.", '{d}엔 친구가 하자는 대로 하세요.'),
          b('Whatever your friend has planned. Just go.', '친구가 짜 놓은 계획이요. 그냥 가세요.')
        ),
      ],
      holiday: [
        row(
          b("Go to your friend's dinner on {d}.", '{d}, 친구가 여는 저녁에 가세요.'),
          b("Dinner at a friend's, with one new face.", '새 얼굴이 하나 있는 친구 집 저녁이요.')
        ),
      ],
    },
  },
  self: {
    at: b('because you say the first word', '내가 먼저 말을 걸어서'),
    means: b('you yourself', '나 자신'),
    top: b('Say hello first {on}.', '{on}엔 먼저 인사해 보세요.'),
    scene: {
      weekday: scene(
        b('You say the first word.', '내가 먼저 말을 걸어요.'),
        b(
          'A line that is not moving. You say so out loud, and {who} turns around and laughs.',
          '줄이 안 줄어요. 소리 내어 한마디 했더니 {who:이} 돌아보고 웃어요.'
        )
      ),
      weekend: scene(
        b('The dog said hello first.', '강아지가 먼저 인사했어요.'),
        b(
          'A park, and a dog that is not yours. You ask its name. At the other end of the leash is {who}.',
          '공원에서 남의 강아지가 다가와요. 이름을 물어봐요. 목줄을 잡은 사람은 {who:이에요}.'
        )
      ),
      holiday: scene(
        b('You raise your cup first.', '내가 먼저 잔을 들어요.'),
        b(
          'The one café that is open this week. There is one other guest, {who}, and you say cheers across the room.',
          '이번 주에 문을 연 카페가 여기뿐이에요. 손님은 나 말고 {who} 하나. 내가 먼저 잔을 들어 인사해요.'
        )
      ),
    },
    rows: {
      weekday: [
        row(
          b('Talk to the person next to you on {d}.', '{d}, 옆 사람에게 말을 걸어 보세요.'),
          b(
            'Any line that is too slow. Say so out loud.',
            '너무 느린 줄이요. 소리 내어 한마디 하세요.'
          )
        ),
        row(
          b('Sit at the counter on {d}, not at a table.', '{d}엔 테이블 말고 바 자리에 앉으세요.'),
          b("A seat at the counter. Ask what's good.", '바 자리요. 뭐가 맛있는지 물어보세요.')
        ),
        row(
          b('Ask a stranger for a tip on {d}.', '{d}, 모르는 사람에게 추천을 부탁하세요.'),
          b('Ask someone what they are reading.', '뭘 읽고 있는지 물어보세요.')
        ),
      ],
      weekend: [
        row(
          b('Go to the park on {d}, and say hello first.', '{d}, 공원에 가서 먼저 인사하세요.'),
          b('A park with many dogs.', '강아지가 많은 공원이요.')
        ),
        row(
          b('Go somewhere alone on {d}.', '{d}, 혼자 어디든 가 보세요.'),
          b('Go alone. It makes you easier to talk to.', '혼자 가세요. 말 걸기 쉬워져요.')
        ),
        row(
          b('Give a stranger a compliment on {d}.', '{d}, 모르는 사람을 한 번 칭찬하세요.'),
          b('One honest compliment about a hat or a bag.', '모자든 가방이든, 솔직한 칭찬 하나요.')
        ),
      ],
      holiday: [
        row(
          b('Say hello first on {d}.', '{d}엔 먼저 인사하세요.'),
          b('The one café that is open.', '유일하게 문 연 카페요.')
        ),
      ],
    },
  },
  newer: {
    at: b(
      'through a newer co-worker or a grown-up cousin',
      '새로 온 동료나 다 큰 사촌이 이어 줘서'
    ),
    means: b('someone younger than you', '나보다 어린 어른'),
    top: b('Have lunch with the new co-worker {on}.', '{on}, 새로 온 동료와 점심을 드세요.'),
    scene: {
      weekday: scene(
        b('"My friend is just like you."', '"제 친구가 딱 그래요."'),
        b(
          'The newest person on your team said it last week. At lunch today you meet {who}.',
          '팀에 새로 온 동료가 지난주에 한 말이에요. 오늘 점심에 {who:을} 만나요.'
        )
      ),
      weekend: scene(
        b('Your cousin picked the seats.', '자리는 사촌이 골랐어요.'),
        b(
          'Your younger cousin, all grown up, takes you to a game. In the seat next to yours is {who}.',
          '다 큰 사촌 동생이 경기를 보러 가자고 해요. 옆자리에 앉은 사람은 {who:이에요}.'
        )
      ),
      holiday: scene(
        b("The kids' table grew up.", '어린이 식탁이 다 컸어요.'),
        b(
          'Everyone who used to sit there is an adult now. One of them brought {who}.',
          '거기 앉던 아이들이 이제 다 어른이에요. 그중 하나가 {who:을} 데려왔어요.'
        )
      ),
    },
    rows: {
      weekday: [
        row(
          b('Have lunch with the new co-worker on {d}.', '{d}, 새로 온 동료와 점심을 드세요.'),
          b('Lunch with the newest person on the team.', '제일 늦게 들어온 동료와 먹는 점심이요.')
        ),
        row(
          b('Join the after-work plan on {d}.', '{d}, 퇴근 후 모임에 끼세요.'),
          b(
            'After work, with the younger half of the team.',
            '팀의 젊은 쪽과 퇴근하고 만나는 자리요.'
          )
        ),
        row(
          b('Help a newer co-worker in person on {d}.', '{d}, 새 동료를 직접 도와주세요.'),
          b('An hour of help for somebody new.', '새로 온 사람을 한 시간 도와주기요.')
        ),
      ],
      weekend: [
        row(
          b('Let a younger cousin pick the plan on {d}.', '{d}엔 사촌 동생이 정한 대로 하세요.'),
          b('A game or a show that somebody younger picked.', '어린 쪽이 고른 경기나 공연이요.')
        ),
        row(
          b('Say yes to the younger crowd on {d}.', '{d}, 젊은 친구들 모임에 가세요.'),
          b('A picnic with people newer than you.', '나보다 늦게 온 사람들과 하는 소풍이요.')
        ),
        row(
          b('Teach somebody something on {d}.', '{d}, 누군가에게 하나 가르쳐 주세요.'),
          b('Show someone younger how you do it.', '어린 쪽에게 내 방법을 보여 주기요.')
        ),
      ],
      holiday: [
        row(
          b('Sit with the younger crowd on {d}.', '{d}, 젊은 쪽 자리에 앉으세요.'),
          b("The old kids' table, all grown up.", '이제 다 큰 어린이 식탁이요.')
        ),
      ],
    },
  },
  nobody: {
    at: b('after you tell two friends you are looking', '친구 둘에게 말해 둔 다음에'),
    means: b('no one in particular', '정해진 사람 없음'),
    top: b('Tell two friends. Meet someone {on}.', '친구 둘에게 말해 두고, {on}에 만나세요.'),
    scene: {
      weekday: scene(
        b('You told two people. One of them acted.', '둘에게 말했더니 하나가 움직였어요.'),
        b(
          'You said it out loud: "I\'d like to meet someone." Two weeks later you are at dinner with {who}.',
          '"나 누구 좀 만나고 싶어." 소리 내어 말했더니, 2주 뒤에 {who:과} 저녁을 먹고 있어요.'
        )
      ),
      weekend: scene(
        b('It got around.', '소문이 났어요.'),
        b(
          'You told two friends you would like to meet someone. One of them made a call, and now you are having lunch with {who}.',
          '친구 둘에게 누구 좀 만나고 싶다고 했어요. 그중 하나가 전화를 걸었고, 지금 {who:과} 점심을 먹고 있어요.'
        )
      ),
      holiday: scene(
        b('Your friends compared notes.', '친구들끼리 얘기를 맞췄어요.'),
        b(
          'Two friends, one plan. They sit you down next to {who} and suddenly have to leave.',
          '친구 둘이 짰어요. {who} 옆에 앉혀 놓고 갑자기 일이 생겼대요.'
        )
      ),
    },
    rows: {
      weekday: [
        row(
          b('Tell two friends, and keep {d} free.', '친구 둘에게 말하고, {d}은 비워 두세요.'),
          b('Dinner with someone your friend suggests.', '친구가 말해 준 사람과 먹는 저녁이요.')
        ),
        row(
          b('Say yes to the next introduction, on {d}.', '{d}, 다음 소개는 받아 보세요.'),
          b('The next introduction. Say yes this time.', '다음에 들어오는 소개요. 이번엔 받으세요.')
        ),
        row(
          b('Ask a friend who they know, for {d}.', '{d}에 볼 사람이 있는지 친구에게 물으세요.'),
          b('Coffee with a friend and one new person.', '친구와, 처음 보는 한 사람이요.')
        ),
      ],
      weekend: [
        row(
          b('Tell two friends, then meet on {d}.', '친구 둘에게 말해 두고, {d}에 만나세요.'),
          b('Coffee with the person your friend told.', '친구가 말해 둔 사람과 마시는 커피요.')
        ),
        row(
          b('Keep {d} free for an introduction.', '{d}은 소개받을 날로 비워 두세요.'),
          b('An afternoon kept free for an introduction.', '소개받으려고 비워 둔 오후요.')
        ),
        row(
          b(
            'Host four people on {d}, one of them new.',
            '{d}, 넷을 부르세요. 한 명은 새 사람으로요.'
          ),
          b(
            'Four people at your place, one of them new.',
            '우리 집에 넷이요. 그중 한 명은 처음 보는 사람이에요.'
          )
        ),
      ],
      holiday: [
        row(
          b('Let your friends plan {d}.', '{d}은 친구들에게 맡기세요.'),
          b('A plan your friends made for you.', '친구들이 짜 놓은 약속이요.')
        ),
      ],
    },
  },
}
