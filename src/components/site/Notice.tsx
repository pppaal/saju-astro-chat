import type { ReactNode } from 'react'
import { Button, ButtonLink } from './Button'
import { InkArt, type InkArtName } from './InkArt'
import type { SiteLocale } from './links'
import styles from './site.module.css'

export type NoticeKind = 'error' | 'notFound' | 'empty' | 'offline' | 'expired' | 'noAccess'

export type NoticeAction = { label: string } & (
  | { href: string; onClick?: undefined }
  | { href?: undefined; onClick: () => void }
)

interface Words {
  title: string
  text: string
}

/** The drawing and the plain words of each kind. A page gives its own words when it knows more. */
const KINDS: Record<NoticeKind, { art: InkArtName } & Record<SiteLocale, Words>> = {
  error: {
    art: 'tower',
    en: { title: 'Something went wrong', text: 'This page didn’t load. Please try again.' },
    ko: { title: '문제가 생겼어요', text: '페이지를 불러오지 못했어요. 다시 시도해 주세요.' },
  },
  notFound: {
    art: 'lantern',
    en: {
      title: 'We can’t find that page',
      text: 'The link may be old, or the address may have a typo.',
    },
    ko: {
      title: '페이지를 찾을 수 없어요',
      text: '오래된 링크이거나 주소가 잘못 입력됐을 수 있어요.',
    },
  },
  empty: {
    art: 'book',
    en: { title: 'Nothing here yet', text: 'Your readings will show up here once you have one.' },
    ko: { title: '아직 아무것도 없어요', text: '리딩을 하면 여기에 모여요.' },
  },
  offline: {
    art: 'cliff',
    en: { title: 'You’re offline', text: 'Check your connection, then try again.' },
    ko: { title: '인터넷이 끊겼어요', text: '연결을 확인한 뒤 다시 시도해 주세요.' },
  },
  expired: {
    art: 'leaf',
    en: { title: 'This link no longer works', text: 'It was only good for a limited time.' },
    ko: { title: '더 이상 쓸 수 없는 링크예요', text: '정해진 기간에만 열리는 링크였어요.' },
  },
  noAccess: {
    art: 'lock',
    en: {
      title: 'You can’t open this page',
      text: 'It belongs to another account, or you need to sign in first.',
    },
    ko: {
      title: '이 페이지는 열 수 없어요',
      text: '다른 계정의 페이지이거나, 먼저 로그인이 필요해요.',
    },
  },
}

export interface NoticeProps {
  kind: NoticeKind
  locale: SiteLocale
  /** Default: the plain words of this kind. */
  title?: string
  /** One sentence. */
  text?: string
  art?: InkArtName
  /** At most two. The first is the main button, the second the quieter one. */
  actions?: readonly [NoticeAction] | readonly [NoticeAction, NoticeAction]
  /** A short code the visitor can send us, for example an error digest. */
  code?: string
  /** 'h1' when it is the whole page, 'h2' (default) when it stands inside one. */
  as?: 'h1' | 'h2'
  /** Anything else that belongs right under the sentence. */
  children?: ReactNode
}

/** One screen for everything that didn't go as planned: a drawing, a title, a sentence, a way on. */
export function Notice({
  kind,
  locale,
  title,
  text,
  art,
  actions,
  code,
  as: Heading = 'h2',
  children,
}: NoticeProps) {
  const words = KINDS[kind][locale]
  const wholePage = Heading === 'h1'
  return (
    <div
      className={wholePage ? styles.top : `${styles.top} ${styles.topSmall}`}
      role={kind === 'error' && !wholePage ? 'alert' : undefined}
    >
      <div>
        <Heading className={wholePage ? styles.h1 : styles.h2}>{title ?? words.title}</Heading>
        <p className={styles.lead}>{text ?? words.text}</p>
        {children}
        {actions && (
          <div className={styles.actions}>
            {actions.map(({ label, href, onClick }, i) => {
              const kindOfButton = i === 0 ? 'main' : 'second'
              return href !== undefined ? (
                <ButtonLink key={label} kind={kindOfButton} href={href}>
                  {label}
                </ButtonLink>
              ) : (
                <Button key={label} kind={kindOfButton} onClick={onClick}>
                  {label}
                </Button>
              )
            })}
          </div>
        )}
        {code && (
          <p className={styles.code}>
            {locale === 'ko' ? '오류 코드' : 'Error code'} <span translate="no">{code}</span>
          </p>
        )}
      </div>
      <InkArt name={art ?? KINDS[kind].art} height={260} first />
    </div>
  )
}
