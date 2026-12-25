import type { Message, Question } from '@/components/site/useDialog'
import type { SiteLocale } from '@/components/site/links'
import { BONUS_CREDIT_EXPIRATION_MONTHS } from '@/lib/config/pricing'
import { AI_PROVIDER_COPY } from '@/lib/legal/aiProviderCopy'

const credits = (n: number) => (n === 1 ? 'credit' : 'credits')

interface ProfileWords {
  /** While the name is on its way. */
  title: string
  noName: string
  signedInAs: (email: string) => string
  save: string
  saving: string
  saved: string
  cancel: string
  again: string
  notSaved: string
  top: {
    photo: string
    photoBusy: string
    photoFailed: string
    signInFirst: string
    name: string
    nameLabel: string
    nameEmpty: string
    signOut: string
  }
  birth: {
    title: string
    lead: string
    date: string
    time: string
    city: string
    gender: string
    male: string
    female: string
    notSet: string
    notKnown: string
    add: string
    change: string
    window: string
    failed: string
  }
  credits: {
    title: string
    left: (n: number) => string
    rule: string
    next: (n: number, date: string) => string
    get: string
    failed: string
  }
  purchases: {
    title: string
    failed: string
    empty: string
    emptyNote: string
    amount: (n: number) => string
    left: (n: number) => string
    expired: string
    until: (date: string) => string
    sources: Record<string, string>
    more: (n: number) => string
    refund: string
    refunding: string
  }
  people: {
    title: string
    lead: string
    failed: string
    empty: string
    noBirthday: string
    add: string
    window: string
    name: string
    relation: string
    relations: Record<string, string>
    remove: string
    removeName: (name: string) => string
    removeAsk: (name: string) => Question
    removeFailed: (name: string) => Message
  }
  readings: { title: string; items: { href: string; label: string; note: string }[] }
  invite: {
    title: string
    lead: string
    code: string
    copy: string
    copied: string
    copyYourself: string
    share: string
    joined: string
    earned: string
    failed: string
  }
  account: {
    title: string
    lead: string
    delete: string
  }
}

export const PROFILE_WORDS: Record<SiteLocale, ProfileWords> = {
  en: {
    title: 'Your profile',
    noName: 'Set your name',
    signedInAs: (email) => `Signed in as ${email}`,
    save: 'Save',
    saving: 'Saving',
    saved: 'Saved',
    cancel: 'Cancel',
    again: 'Try again',
    notSaved: 'That didn’t save. Please try again in a moment.',
    top: {
      photo: 'Change photo',
      photoBusy: 'Uploading',
      photoFailed: 'We couldn’t upload that photo. Please try again.',
      signInFirst: 'Please sign in first.',
      name: 'Edit name',
      nameLabel: 'Your name',
      nameEmpty: 'Please enter a name.',
      signOut: 'Sign out',
    },
    birth: {
      title: 'Birth details',
      lead: 'Your calendar, your reports, and the counselor work from these.',
      date: 'Birth date',
      time: 'Birth time',
      city: 'Birth city',
      gender: 'Gender',
      male: 'Male',
      female: 'Female',
      notSet: 'Not added yet',
      notKnown: 'Not known',
      add: 'Add birth details',
      change: 'Change birth details',
      window: 'Your birth details',
      failed: 'We couldn’t load your birth details. Please try again in a moment.',
    },
    credits: {
      title: 'Credits',
      left: (n) => `${n} ${credits(n)} left`,
      rule: `Credits are good for ${BONUS_CREDIT_EXPIRATION_MONTHS} months after you buy them.`,
      next: (n, date) => `${n} of yours ${n === 1 ? 'expires' : 'expire'} on ${date}.`,
      get: 'Get credits',
      failed: 'We couldn’t load your credits. Please try again in a moment.',
    },
    purchases: {
      title: 'Purchase history',
      failed: 'We couldn’t load your purchases. Please try again in a moment.',
      empty: 'No purchases yet.',
      emptyNote: 'Credits from an invite or a promotion show up here too.',
      amount: (n) => `+${n} ${credits(n)}`,
      left: (n) => `${n} left`,
      expired: 'Expired',
      until: (date) => `Use by ${date}`,
      sources: {
        purchase: 'Purchased',
        referral: 'Invite reward',
        promotion: 'Promotion',
        gift: 'Gift',
        signup: 'Welcome gift',
      },
      more: (n) => `Show ${n} more`,
      refund: 'Refund',
      refunding: 'Refunding',
    },
    people: {
      title: 'People you saved',
      lead: 'Save someone’s birth details once, and you can pick them whenever you ask about the two of you.',
      failed: 'We couldn’t load the people you saved. Please try again in a moment.',
      empty: 'Nobody yet.',
      noBirthday: 'No birthday saved',
      add: 'Add someone',
      window: 'Add someone',
      name: 'Name',
      relation: 'Who they are to you',
      relations: {
        lover: 'Partner',
        spouse: 'Spouse',
        family: 'Family',
        sibling: 'Sibling',
        friend: 'Friend',
        colleague: 'Coworker',
        other: 'Someone else',
      },
      remove: 'Remove',
      removeName: (name) => `Remove ${name}`,
      removeAsk: (name) => ({
        title: `Remove ${name}?`,
        text: 'Their birth details are deleted from your account. Past readings stay where they are.',
        yes: 'Remove',
      }),
      removeFailed: (name) => ({
        title: `We couldn’t remove ${name}`,
        text: 'They’re still in your list. Please try again in a moment.',
      }),
    },
    readings: {
      title: 'Your readings',
      items: [
        { href: '/tarot/history', label: 'Tarot readings', note: 'The ones saved to your account' },
        {
          href: '/destiny-counselor',
          label: 'Chats about you',
          note: 'Open the menu there to see past chats',
        },
        {
          href: '/compatibility/counselor',
          label: 'Chats about two people',
          note: 'Open the menu there to see past chats',
        },
      ],
    },
    invite: {
      title: 'Invite a friend',
      lead: 'When a friend signs up through your link and buys credits for the first time, you get 10 credits and they get 5.',
      code: 'Your code',
      copy: 'Copy link',
      copied: 'Link copied',
      copyYourself: 'Copy this link',
      share: 'Share link',
      joined: 'Friends joined',
      earned: 'Credits earned',
      failed: 'We couldn’t load your invite link. Please try again in a moment.',
    },
    account: {
      title: 'Delete your account',
      lead: `Your profile, the people you saved, your readings, and your credits will be gone for good. We can’t bring them back. ${AI_PROVIDER_COPY.en}`,
      delete: 'Delete account',
    },
  },
  ko: {
    title: '내 프로필',
    noName: '이름을 알려 주세요',
    signedInAs: (email) => `${email}(으)로 로그인했어요`,
    save: '저장',
    saving: '저장하는 중이에요',
    saved: '저장했어요',
    cancel: '취소',
    again: '다시 시도',
    notSaved: '저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.',
    top: {
      photo: '사진 바꾸기',
      photoBusy: '올리는 중이에요',
      photoFailed: '사진을 올리지 못했어요. 다시 시도해 주세요.',
      signInFirst: '먼저 로그인해 주세요.',
      name: '이름 바꾸기',
      nameLabel: '이름',
      nameEmpty: '이름을 입력해 주세요.',
      signOut: '로그아웃',
    },
    birth: {
      title: '출생 정보',
      lead: '달력, 리포트, 상담사가 모두 이 정보로 계산해요.',
      date: '생년월일',
      time: '태어난 시간',
      city: '태어난 도시',
      gender: '성별',
      male: '남성',
      female: '여성',
      notSet: '아직 입력하지 않았어요',
      notKnown: '모름',
      add: '출생 정보 넣기',
      change: '출생 정보 고치기',
      window: '내 출생 정보',
      failed: '출생 정보를 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.',
    },
    credits: {
      title: '크레딧',
      left: (n) => `크레딧 ${n}개가 남았어요`,
      rule: `크레딧은 구매한 날부터 ${BONUS_CREDIT_EXPIRATION_MONTHS}개월 동안 쓸 수 있어요.`,
      next: (n, date) => `그중 ${n}크레딧은 ${date}까지 쓸 수 있어요.`,
      get: '크레딧 충전',
      failed: '크레딧 정보를 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.',
    },
    purchases: {
      title: '구매 내역',
      failed: '구매 내역을 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.',
      empty: '아직 구매 내역이 없어요.',
      emptyNote: '추천 보상이나 프로모션으로 받은 크레딧도 여기에 보여요.',
      amount: (n) => `+${n}크레딧`,
      left: (n) => `${n} 남음`,
      expired: '만료됨',
      until: (date) => `${date}까지`,
      sources: {
        purchase: '구매',
        referral: '추천 보상',
        promotion: '프로모션',
        gift: '선물',
        signup: '가입 선물',
      },
      more: (n) => `${n}개 더 보기`,
      refund: '환불',
      refunding: '처리하는 중이에요',
    },
    people: {
      title: '저장한 사람',
      lead: '한 번 저장해 두면, 두 사람에 대해 물어볼 때 바로 고를 수 있어요.',
      failed: '저장한 사람을 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.',
      empty: '아직 아무도 없어요.',
      noBirthday: '생년월일 없음',
      add: '사람 추가',
      window: '사람 추가',
      name: '이름',
      relation: '나와의 관계',
      relations: {
        lover: '연인',
        spouse: '배우자',
        family: '가족',
        sibling: '형제자매',
        friend: '친구',
        colleague: '동료',
        other: '기타',
      },
      remove: '삭제',
      removeName: (name) => `${name} 삭제`,
      removeAsk: (name) => ({
        title: `${name} 님을 목록에서 삭제할까요?`,
        text: '저장된 생년월일도 함께 지워져요. 지난 리딩은 그대로 남아요.',
        yes: '삭제',
      }),
      removeFailed: (name) => ({
        title: `${name} 님을 삭제하지 못했어요`,
        text: '아직 목록에 있어요. 잠시 뒤 다시 시도해 주세요.',
      }),
    },
    readings: {
      title: '내 리딩',
      items: [
        { href: '/tarot/history', label: '타로 리딩', note: '내 계정에 저장된 리딩' },
        {
          href: '/destiny-counselor',
          label: '나에 대한 상담',
          note: '지난 상담은 그 화면의 메뉴에 있어요',
        },
        {
          href: '/compatibility/counselor',
          label: '두 사람에 대한 상담',
          note: '지난 상담은 그 화면의 메뉴에 있어요',
        },
      ],
    },
    invite: {
      title: '친구 초대',
      lead: '친구가 내 링크로 가입한 뒤 처음으로 크레딧을 구매하면, 나는 10크레딧, 친구는 5크레딧을 받아요.',
      code: '내 추천 코드',
      copy: '링크 복사',
      copied: '링크를 복사했어요',
      copyYourself: '이 링크를 복사해 주세요',
      share: '링크 공유',
      joined: '가입한 친구',
      earned: '받은 크레딧',
      failed: '초대 링크를 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.',
    },
    account: {
      title: '계정 삭제',
      lead: `프로필, 저장한 사람, 리딩, 크레딧이 모두 영구히 지워지고 되돌릴 수 없어요. ${AI_PROVIDER_COPY.ko}`,
      delete: '계정 삭제',
    },
  },
}
