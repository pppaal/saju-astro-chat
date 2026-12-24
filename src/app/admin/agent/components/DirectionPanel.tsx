'use client'

// 이번 주 방향 — 초안 생성 프롬프트에 붙는 짧은 영어 메모 + 집중 카테고리(최대 3개, 스케줄러가
// 남는 슬롯에서 우선). /api/admin/social/direction 만 부른다(LLM 없음). 공개 글에 들어가는
// 데이터라 영어로만 받는다 — 한국어로 말하고 싶으면 에이전트에게 말하면 번역해서 설정한다.

import { useState } from 'react'
import type { DirectionView } from '@/lib/social/agent/contract'
import { CATEGORY_META, SOCIAL_CATEGORIES, type SocialCategory } from '@/lib/social/types'
import { NO_ANSWER } from '../../adminErrorMessages'
import {
  addDaysToKey,
  directionProblemKo,
  etDateKey,
  etEndOfDay,
  formatEt,
  parseApiError,
  readJson,
  unwrapData,
} from '../labels'

const DIRECTION_URL = '/api/admin/social/direction'
const MAX_TEXT = 300
const MAX_FOCUS = 3

// 서버 검사(§12.1)와 같은 기준의 빠른 사전 검사 — 최종 판정은 서버.
const NON_ENGLISH_RE = /[ᄀ-ᇿ㄰-㆏가-힯぀-ヿ一-鿿]/
const URL_RE = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|ai|app|co|me|ly|kr)\b)/i

function isDirectionView(v: unknown): v is DirectionView {
  if (!v || typeof v !== 'object') return false
  const o = v as Record<string, unknown>
  return typeof o.text === 'string' && Array.isArray(o.focusCategories)
}

/** 응답 data 가 DirectionView | null 이거나 { direction } 인 경우 모두 받는다. */
function pickDirection(json: unknown): DirectionView | null | undefined {
  const data = unwrapData(json)
  if (data === null) return null
  if (isDirectionView(data)) return data
  if (data && typeof data === 'object' && 'direction' in data) {
    const d = (data as { direction: unknown }).direction
    return isDirectionView(d) ? d : null
  }
  return undefined
}

function categoryLabel(c: string): string {
  const meta = CATEGORY_META[c as SocialCategory]
  return meta ? `${meta.emoji} ${meta.labelKo}` : c
}

export interface DirectionPanelProps {
  direction: DirectionView | null
  onChange: (direction: DirectionView | null) => void
  onAction?: () => void
}

export default function DirectionPanel({ direction, onChange, onAction }: DirectionPanelProps) {
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState('')
  const [focus, setFocus] = useState<SocialCategory[]>([])
  const [untilDate, setUntilDate] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const today = etDateKey()
  const minDate = addDaysToKey(today, 1)
  const maxDate = addDaysToKey(today, 13)

  const startEdit = () => {
    setText(direction?.text ?? '')
    setFocus(
      (direction?.focusCategories ?? []).filter((c): c is SocialCategory =>
        (SOCIAL_CATEGORIES as readonly string[]).includes(c)
      )
    )
    setUntilDate('')
    setError(null)
    setEditing(true)
  }

  const toggleFocus = (c: SocialCategory) =>
    setFocus((prev) =>
      prev.includes(c)
        ? prev.filter((x) => x !== c)
        : prev.length >= MAX_FOCUS
          ? prev
          : [...prev, c]
    )

  const localProblems: string[] = []
  const trimmed = text.trim()
  if (NON_ENGLISH_RE.test(trimmed)) localProblems.push('not_english')
  if (URL_RE.test(trimmed)) localProblems.push('url')
  if (/[<>]/.test(trimmed)) localProblems.push('markup')
  if (trimmed.length > MAX_TEXT) localProblems.push('too_long')

  const refresh = async () => {
    try {
      const res = await fetch(DIRECTION_URL, { cache: 'no-store' })
      const picked = res.ok ? pickDirection(await readJson(res)) : undefined
      if (picked !== undefined) onChange(picked)
    } catch {
      /* 다음 부트스트랩 새로고침 때 맞춰진다 */
    }
  }

  const save = async () => {
    if (!trimmed || localProblems.length > 0) return
    setSaving(true)
    setError(null)
    try {
      const until = untilDate ? (etEndOfDay(untilDate)?.toISOString() ?? null) : null
      const res = await fetch(DIRECTION_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: trimmed, focusCategories: focus, until }),
      })
      const json = await readJson(res)
      if (!res.ok) {
        const parsed = parseApiError(json, res.status)
        setError(
          parsed.problems.length > 0
            ? parsed.problems.map(directionProblemKo).join(' ')
            : parsed.messageKo
        )
        return
      }
      const picked = pickDirection(json)
      if (picked !== undefined) onChange(picked)
      else await refresh()
      setEditing(false)
      onAction?.()
    } catch {
      setError(`저장됐는지 알 수 없어요. ${NO_ANSWER}`)
    } finally {
      setSaving(false)
    }
  }

  const clear = async () => {
    setSaving(true)
    setError(null)
    try {
      const res = await fetch(DIRECTION_URL, { method: 'DELETE' })
      const json = await readJson(res)
      if (!res.ok) {
        setError(parseApiError(json, res.status).messageKo)
        return
      }
      onChange(null)
      onAction?.()
    } catch {
      setError(`해제됐는지 알 수 없어요. ${NO_ANSWER}`)
    } finally {
      setSaving(false)
    }
  }

  return (
    <section
      aria-label="이번 주 방향"
      className="rounded-xl border border-stone-200 bg-white px-4 py-3 shadow-sm"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-base font-semibold text-stone-600">🧭 이번 주 방향</p>
        {!editing ? (
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={startEdit}
              className="rounded-full border border-stone-300 px-4 py-0.5 text-base font-medium text-stone-700 hover:bg-stone-50"
            >
              {direction ? '수정' : '설정'}
            </button>
            {direction ? (
              <button
                type="button"
                onClick={() => void clear()}
                disabled={saving}
                className="rounded-full border border-stone-300 px-4 py-0.5 text-base font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
              >
                해제
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {!editing ? (
        direction ? (
          <div className="mt-1.5">
            <p className="whitespace-pre-wrap break-words text-base text-stone-800">
              {direction.text}
            </p>
            {direction.focusCategories.length > 0 ? (
              <div className="mt-1.5 flex flex-wrap gap-1">
                {direction.focusCategories.map((c) => (
                  <span
                    key={c}
                    className="rounded bg-indigo-100 px-1.5 py-0.5 text-base font-medium text-indigo-800"
                  >
                    {categoryLabel(c)}
                  </span>
                ))}
              </div>
            ) : null}
            <p className="mt-1.5 text-base text-stone-500">
              {formatEt(direction.until)}까지 · {direction.via === 'agent' ? 'AI 비서' : '버튼'} ·{' '}
              {direction.setBy}
            </p>
          </div>
        ) : (
          <p className="mt-1 text-base text-stone-500">설정 없음 — 초안은 평소 규칙대로 써요.</p>
        )
      ) : (
        <div className="mt-2 space-y-2">
          <label className="block text-base font-medium text-stone-500">
            방향 메모 (영어)
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={3}
              maxLength={MAX_TEXT + 50}
              placeholder="Lean into love and relationships this week."
              className="mt-1 w-full resize-y rounded-lg border border-stone-300 bg-white px-3 py-2 text-base text-stone-800"
            />
          </label>
          <p className="text-base text-stone-500">
            영어로 적어 주세요 ({trimmed.length}/{MAX_TEXT}자). AI 비서에게 한국어로 말하면 영어로
            바꿔서 정해 줘요.
          </p>
          {localProblems.length > 0 ? (
            <p className="text-base text-rose-600">
              {localProblems.map(directionProblemKo).join(' ')}
            </p>
          ) : null}
          <fieldset>
            <legend className="text-base font-medium text-stone-500">
              집중 카테고리 (최대 {MAX_FOCUS}개)
            </legend>
            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
              {SOCIAL_CATEGORIES.map((c) => (
                <label
                  key={c}
                  className="flex min-h-[44px] items-center gap-2 text-base text-stone-700"
                >
                  <input
                    type="checkbox"
                    checked={focus.includes(c)}
                    disabled={!focus.includes(c) && focus.length >= MAX_FOCUS}
                    onChange={() => toggleFocus(c)}
                    className="h-5 w-5 accent-stone-900"
                  />
                  {categoryLabel(c)}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="block text-base font-medium text-stone-600">
            언제까지 (미국 동부 날짜, 비우면 7일)
            <input
              type="date"
              value={untilDate}
              min={minDate}
              max={maxDate}
              onChange={(e) => setUntilDate(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-lg border border-stone-300 bg-white px-3 text-base text-stone-800 [color-scheme:light]"
            />
          </label>
          {error ? <p className="text-base text-rose-600">{error}</p> : null}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void save()}
              disabled={saving || !trimmed || localProblems.length > 0}
              className="rounded-full bg-stone-900 px-4 py-1.5 text-base font-medium text-white hover:bg-stone-700 disabled:opacity-50"
            >
              {saving ? '저장 중…' : '저장'}
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              disabled={saving}
              className="rounded-full bg-stone-100 px-4 py-1.5 text-base font-medium text-stone-600 hover:bg-stone-200"
            >
              닫기
            </button>
          </div>
        </div>
      )}
      {!editing && error ? <p className="mt-1.5 text-base text-rose-600">{error}</p> : null}
    </section>
  )
}
