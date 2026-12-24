/**
 * What we tell a member about deleting the account — the only source for the profile page and the FAQ.
 * It describes lib/user/deleteAccount and lib/auth/clearClientCache (forgetMemberOnDevice): change the
 * words together with them. The deletion line of the privacy page says the same in its own words.
 */
export const ACCOUNT_DELETION_TEXT = {
  en: {
    gone: 'Your profile and photo, the people you saved, your chats, readings, reports and unused credits are deleted for good.',
    kept: 'We keep your purchase records (date, credits and payment number, without your name or email) for our bookkeeping, and Stripe keeps its own payment records.',
    links: 'Links you shared stop working, at the latest 90 days after you made them.',
    /** The longest time in lib/db/dataRetention and CACHE_TTL. */
    copies:
      'Stored calculations for a birthday, with no name, email or account number on them, run out by themselves within about 180 days.',
    device: 'This browser forgets you too. On your other devices, please sign out yourself.',
    noUndo: 'This cannot be undone.',
    /** The server says so: the account is still there; earlier steps may be done already. */
    stillThere:
      'We could not finish, so your account is still here, but some of your things may already be gone. Please try again in a few minutes.',
    failed: 'We could not finish deleting your account. Please try again in a few minutes.',
  },
  ko: {
    gone: '프로필과 사진, 저장한 사람, 채팅, 리딩, 리포트, 남은 크레딧이 모두 영구히 지워져요.',
    kept: '구매 기록(날짜, 크레딧 수, 결제 번호. 이름과 이메일은 없음)은 회계를 위해 남기고, 결제 회사 Stripe도 자체 결제 기록을 보관해요.',
    links: '공유한 링크는 늦어도 만든 날부터 90일이 지나면 열리지 않아요.',
    copies:
      '생일로 미리 계산해 둔 값은 이름, 이메일, 회원 번호 없이 남아 있다가 약 180일 안에 저절로 지워져요.',
    device: '이 브라우저에 남은 정보도 지워요. 다른 기기에서는 직접 로그아웃해 주세요.',
    noUndo: '이 작업은 되돌릴 수 없어요.',
    stillThere:
      '끝까지 지우지 못해서 계정이 아직 남아 있어요. 일부는 이미 지워졌을 수 있어요. 몇 분 뒤에 다시 시도해 주세요.',
    failed: '계정 삭제를 끝내지 못했어요. 몇 분 뒤에 다시 시도해 주세요.',
  },
} as const
