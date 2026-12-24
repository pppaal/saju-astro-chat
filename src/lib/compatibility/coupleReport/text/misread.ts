/**
 * For a crush: one sentence to leave for later, by the visitor's Mars, and what the other one reads
 * in it, by a quick sign of Mars (fire or air) or a slow one (earth or water).
 */
import type { Sign } from '../facts/sky'
import type { Row } from './fill'

export interface Misread {
  says: Row
  quick: Row
  slow: Row
}

export const MISREAD: Readonly<Record<Sign, readonly Misread[]>> = {
  Aries: [
    {
      says: ['What now?', '또 뭔데?'],
      quick: ['You’re always complaining.', '넌 맨날 불평이야.'],
      slow: ['You’re annoying me.', '너 귀찮아.'],
    },
    {
      says: ['Okay, just tell me what to do.', '그래서 내가 뭘 하면 되는데?'],
      quick: ['Skip to the end.', '결론만 말해.'],
      slow: ['I don’t have time for you.', '너한테 쓸 시간 없어.'],
    },
  ],
  Taurus: [
    {
      says: ['I’m not doing this now.', '지금은 이 얘기 안 할래.'],
      quick: ['You can wait.', '넌 기다려.'],
      slow: ['You’re not important.', '넌 안 중요해.'],
    },
    {
      says: ['What’s the big deal?', '그게 그렇게 큰일이야?'],
      quick: ['You’re overreacting.', '네가 유난이야.'],
      slow: ['Your feelings don’t count.', '네 기분은 상관없어.'],
    },
  ],
  Gemini: [
    {
      says: ['Wait, what is this about?', '잠깐, 지금 무슨 얘기야?'],
      quick: ['I wasn’t listening.', '안 듣고 있었어.'],
      slow: ['I didn’t even notice.', '난 알아채지도 못했어.'],
    },
    {
      says: ['Why are you saying it like that?', '말을 왜 그렇게 해?'],
      quick: ['You said it wrong.', '네가 말을 잘못했어.'],
      slow: ['You’re the problem.', '문제는 너야.'],
    },
  ],
  Cancer: [
    {
      says: ['Why are you mad at me?', '왜 나한테 화를 내?'],
      quick: ['You’re being mean.', '너 못됐다.'],
      slow: ['Now you have to say sorry.', '이제 네가 사과해.'],
    },
    {
      says: ['Okay. I won’t say anything.', '알았어. 나 아무 말도 안 할게.'],
      quick: ['I’m mad at you.', '나 너한테 화났어.'],
      slow: ['You hurt me.', '너 때문에 속상해.'],
    },
  ],
  Leo: [
    {
      says: ['After everything I did today?', '오늘 내가 얼마나 애썼는데?'],
      quick: ['You should be clapping.', '일단 박수부터 쳐.'],
      slow: ['You owe me.', '넌 나한테 빚졌어.'],
    },
    {
      says: ['Why am I the bad guy now?', '왜 갑자기 내가 나쁜 사람이야?'],
      quick: ['Let’s talk about me.', '이제부터 내 얘기를 하자.'],
      slow: ['This is all your fault.', '이건 다 네 탓이야.'],
    },
  ],
  Virgo: [
    {
      says: ['What exactly did I do wrong?', '내가 정확히 뭘 잘못했는데?'],
      quick: ['Prove it.', '증거를 대.'],
      slow: ['I did nothing wrong.', '난 잘못한 거 없어.'],
    },
    {
      says: ['Let’s go through this step by step.', '하나씩 따져 보자.'],
      quick: ['This will take all night.', '이거 밤새 걸리겠네.'],
      slow: ['I kept a list of your mistakes.', '네 잘못을 다 적어 놨어.'],
    },
  ],
  Libra: [
    {
      says: ['Let’s not fight about this.', '이런 걸로 싸우지 말자.'],
      quick: ['I don’t want to hear it.', '듣고 싶지 않아.'],
      slow: ['It’s not worth my time.', '얘기할 가치도 없어.'],
    },
    {
      says: ['Let’s hear both sides.', '양쪽 얘기를 다 들어 보자.'],
      quick: ['You’re wrong, and I’m being polite.', '네가 틀렸는데 예의상 듣는 거야.'],
      slow: ['I’m not on your side.', '난 네 편이 아니야.'],
    },
  ],
  Scorpio: [
    {
      says: ['What do you really want to say?', '진짜 하고 싶은 말이 뭐야?'],
      quick: ['I don’t believe you.', '난 네 말 안 믿어.'],
      slow: ['You’re not telling me everything.', '너 다 말 안 했지.'],
    },
    {
      says: ['Is that what this is about?', '지금 그것 때문에 그래?'],
      quick: ['That’s silly.', '유치하다.'],
      slow: ['You made that up.', '네가 지어낸 거지.'],
    },
  ],
  Sagittarius: [
    {
      says: ['Relax, it’s not a big deal.', '왜 그래, 별일 아니잖아.'],
      quick: ['Calm down.', '진정해.'],
      slow: ['It doesn’t matter to me.', '난 아무 상관 없어.'],
    },
    {
      says: ['Come on, that’s a little funny.', '에이, 그래도 좀 웃기잖아.'],
      quick: ['You can’t take a joke.', '넌 농담도 못 받아.'],
      slow: ['I’m laughing at you.', '널 보고 웃는 거야.'],
    },
  ],
  Capricorn: [
    {
      says: ['Can we do this later? I’m busy.', '나중에 하면 안 돼? 나 바빠.'],
      quick: ['Get in line.', '줄 서.'],
      slow: ['Work comes first.', '일이 너보다 먼저야.'],
    },
    {
      says: ['I’ve had a long day.', '나 오늘 힘들었어.'],
      quick: ['Not my problem.', '내 알 바 아니야.'],
      slow: ['My day was worse than yours.', '네 하루보다 내 하루가 더 힘들었어.'],
    },
  ],
  Aquarius: [
    {
      says: ['Let’s be logical about this.', '우리 논리적으로 얘기하자.'],
      quick: ['I’ve already won.', '이미 내가 이겼어.'],
      slow: ['You’re too emotional.', '넌 너무 감정적이야.'],
    },
    {
      says: ['I don’t see the problem.', '뭐가 문제인지 모르겠는데.'],
      quick: ['There is no problem. Next topic.', '문제없어. 다음 얘기.'],
      slow: ['You’re too sensitive.', '네가 예민한 거야.'],
    },
  ],
  Pisces: [
    {
      says: ['Okay.', '응.'],
      quick: ['I stopped listening.', '이제 안 들을래.'],
      slow: ['I’m hurt, and you didn’t notice.', '나 서운한데 넌 몰랐지.'],
    },
    {
      says: ['I didn’t say anything.', '나 아무 말도 안 했는데.'],
      quick: ['Leave me out of this.', '난 빼 줘.'],
      slow: ['You didn’t even ask.', '넌 물어보지도 않았어.'],
    },
  ],
}
