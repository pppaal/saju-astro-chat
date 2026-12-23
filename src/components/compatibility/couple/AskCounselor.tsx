'use client'

import { useState } from 'react'
import { getStoredBirthInfo } from '@/app/(main)/birthInfoStorage'
import type { PersonData } from '@/app/compatibility/counselor/types'
import { counselorHref, handOverPair } from '@/app/compatibility/lib/counselorHandoff'
import { Button, ButtonLink } from '@/components/site/Button'
import { Dialog } from '@/components/site/Dialog'
import type { SiteLocale } from '@/components/site/links'
import { Section } from '@/components/site/Section'
import type {
  CoupleKind,
  CouplePersonInput,
  CouplePersonView,
  CoupleReport,
} from '@/lib/compatibility/coupleReport/types'
import type { Relation } from '@/lib/compatibility/relationTypes'
import { trackFunnel } from '@/lib/metrics/trackFunnel'
import { Choices } from './Choices'
import form from './form.module.css'
import css from './report.module.css'
import { atStart, quoted } from './ReportTop'
import { COUPLE_WORDS } from './words'

type Sex = 'F' | 'M'

/**
 * Who the second person is to the first, in the counselor's words. "Friends or family" is one answer
 * in our form. Read as a friend, nobody's mother is taken for a partner.
 */
const RELATION: Partial<Record<CoupleKind, Relation>> = {
  dating: 'lover',
  married: 'spouse',
  friends: 'friend',
}

export interface AskCounselorProps {
  locale: SiteLocale
  report: CoupleReport
  /** [the visitor, the other one] */
  births: readonly [CouplePersonInput, CouplePersonInput]
}

/**
 * The way to the counselor, with one question ready and both people already there. The counselor also
 * reads the ten-year periods, and for those it has to know who is a man and who is a woman. Without an
 * answer it counts everybody as a man. So this is the one place that asks.
 */
export function AskCounselor({ locale, report, births }: AskCounselorProps) {
  const w = COUPLE_WORDS[locale]
  const [open, setOpen] = useState(false)
  const [mine, setMine] = useState<Sex | null>(null)
  const [theirs, setTheirs] = useState<Sex | null>(null)
  const [missing, setMissing] = useState(false)
  if (!report.ask) return null

  const question = report.ask[locale]
  const visitor = report.you ?? 0
  const me = report.people[visitor]
  const them = report.people[visitor === 0 ? 1 : 0]
  const rows = [
    { who: me.name ?? w.yours, sex: mine, pick: setMine },
    { who: them.name ?? w.theirs, sex: theirs, pick: setTheirs },
  ]
  const birthOf = ({ name, label }: CouplePersonView, at: 0 | 1, gender: Sex): PersonData => {
    const { birthDate, birthTime, place } = births[at]
    return {
      name: name ?? atStart(label[locale]),
      date: birthDate,
      time: birthTime ?? '',
      timeUnknown: !birthTime,
      city: place?.label ?? '',
      latitude: place?.latitude,
      longitude: place?.longitude,
      timeZone: place?.timeZone,
      gender,
    }
  }

  return (
    <Section title={w.counselor}>
      <div className={css.asking}>
        <p className={css.sentence}>{quoted(question)}</p>
        <Button
          kind="second"
          onClick={() => {
            trackFunnel('compat_free.counselor_cta')
            setMine((before) => before ?? knownSex(births[0].birthDate))
            setMissing(false)
            setOpen(true)
          }}
        >
          {w.counselorButton}
        </Button>
        <p>{w.counselorPrice}</p>
      </div>
      {open && (
        <Dialog
          title={w.forCounselor.title}
          onClose={() => setOpen(false)}
          actions={
            <>
              {mine && theirs ? (
                <ButtonLink
                  href={counselorHref(question)}
                  onClick={() =>
                    handOverPair([
                      birthOf(me, 0, mine),
                      { ...birthOf(them, 1, theirs), relation: RELATION[report.kind] },
                    ])
                  }
                >
                  {w.forCounselor.go}
                </ButtonLink>
              ) : (
                <Button onClick={() => setMissing(true)}>{w.forCounselor.go}</Button>
              )}
              <Button kind="second" onClick={() => setOpen(false)}>
                {w.send.cancel}
              </Button>
            </>
          }
        >
          <div className={form.form}>
            <p>{w.forCounselor.text}</p>
            {rows.map(({ who, sex, pick }, at) => (
              <Choices
                key={at}
                label={who}
                options={[
                  { value: 'F', label: w.forCounselor.woman },
                  { value: 'M', label: w.forCounselor.man },
                ]}
                value={sex}
                onChange={pick}
                error={missing && !sex ? w.forCounselor.missing : undefined}
              />
            ))}
          </div>
        </Dialog>
      )}
    </Section>
  )
}

/** The visitor's own answer, when this browser has it with the same birthday. */
function knownSex(birthDate: string): Sex | null {
  const mine = getStoredBirthInfo()
  if (mine?.birthDate !== birthDate) return null
  return mine.gender === 'female' ? 'F' : mine.gender === 'male' ? 'M' : null
}
