import type { LinkListItem } from '@/components/site/LinkList'
import type { SiteLocale } from '@/components/site/links'

interface ContactWords {
  title: string
  lead: string
  write: string
  topicsTitle: string
  topicsLead: string
  topics: { label: string; note: string }[]
  noMailApp: string
  replyTitle: string
  replies: { title: string; text: string }[]
  readTitle: string
  read: LinkListItem[]
}

export const CONTACT_WORDS: Record<SiteLocale, ContactWords> = {
  en: {
    title: 'Get in touch',
    lead: 'Send us your question or idea by email. We reply within two business days.',
    write: 'Write us an email',
    topicsTitle: 'What is it about?',
    topicsLead: 'Pick one, and your email opens with the subject already filled in.',
    topics: [
      { label: 'General question', note: 'Anything about using DestinyPal' },
      { label: 'Something doesn’t work', note: 'Tell us what you tapped and what you saw' },
      { label: 'Payment or refund', note: 'Please read our refund policy first' },
      {
        label: 'Your personal data',
        note: 'Answered by the privacy officer named in section 12 of our privacy policy',
      },
      { label: 'Feedback', note: 'What we could do better' },
      { label: 'Working together', note: 'Business and partnership ideas' },
    ],
    noMailApp: 'No mail app on this device? Our address is',
    replyTitle: 'When you’ll hear back',
    replies: [
      {
        title: 'Within 2 business days',
        text: 'If you write on a weekend or a holiday, the two days start with the next business day.',
      },
      {
        title: 'Privacy requests: within 10 days',
        text: 'That is the time the Korean Personal Information Protection Act sets.',
      },
    ],
    readTitle: 'Maybe it’s already answered',
    read: [
      { href: '/faq', label: 'Frequently asked questions' },
      { href: '/policy/refund', label: 'Refund policy' },
      { href: '/policy/privacy', label: 'Privacy policy' },
      { href: '/policy/terms', label: 'Terms and business information' },
    ],
  },
  ko: {
    title: '말을 건네 주세요',
    lead: '궁금한 점이나 의견을 이메일로 보내 주세요. 영업일 기준 2일 안에 답해 드려요.',
    write: '이메일 쓰기',
    topicsTitle: '어떤 이야기인가요?',
    topicsLead: '하나를 고르면 제목이 채워진 이메일이 열려요.',
    topics: [
      { label: '일반 문의', note: '서비스 이용에 관한 질문' },
      { label: '오류 신고', note: '무엇을 눌렀고 무엇이 보였는지 알려 주세요' },
      { label: '결제·환불', note: '환불 정책을 먼저 확인해 주세요' },
      { label: '개인정보', note: '개인정보처리방침 12조의 보호책임자가 답해 드려요' },
      { label: '의견', note: '더 나아졌으면 하는 점' },
      { label: '제휴 문의', note: '비즈니스 협력 제안' },
    ],
    noMailApp: '이 기기에 메일 앱이 없다면 이 주소로 보내 주세요:',
    replyTitle: '답장은 언제 오나요?',
    replies: [
      {
        title: '영업일 2일 안에',
        text: '주말이나 공휴일에 보내신 문의는 다음 영업일부터 2일을 세요.',
      },
      {
        title: '개인정보 요청은 10일 안에',
        text: '「개인정보 보호법」이 정한 기한이에요.',
      },
    ],
    readTitle: '이미 답이 있을지도 몰라요',
    read: [
      { href: '/faq', label: '자주 묻는 질문' },
      { href: '/policy/refund', label: '환불 정책' },
      { href: '/policy/privacy', label: '개인정보처리방침' },
      { href: '/policy/terms', label: '이용약관과 사업자 정보' },
    ],
  },
}
