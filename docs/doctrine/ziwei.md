---
title: Zi Wei Dou Shu Doctrine (자미두수, 紫微斗數)
tags: [doctrine, ziwei]
status: living
aliases: [자미두수, 紫微斗數, Zi Wei Dou Shu]
---

# Zi Wei Dou Shu Doctrine (자미두수, 紫微斗數)

> The rules behind the calculation engine in [`src/lib/ziwei`](../../src/lib/ziwei/index.ts). The two
> counselors read it as tables ([`rawTables/ziwei.ts`](../../src/lib/destiny/rawTables/ziwei.ts)) when saju and
> astrology are both on; no screen shows a chart. Settled 2026-12-23. Change a rule here first, then in code, and
> raise `ZIWEI_ENGINE_VERSION` when a result changes.

Branches are counted 子=0 … 亥=11 and stems 甲=0 … 癸=9. All sums are mod 12 (mod 10 for stems).
"Hour" is the 時辰 number, 子=0 … 亥=11. "Month" is the effective lunar month after the leap rule in §1.

## 0. How far the evidence goes

| Code       | Source                                                                                                                             | How it was read                                                                  |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| QS         | [紫微斗數全書 卷二](https://zh.wikisource.org/w/index.php?oldid=1963110), an unproofed e-text                                      | text copy of 卷二 read directly                                                  |
| NY         | The Ming 南陽堂 print of the same book: rules in 卷三, 114 printed charts in 卷六                                                  | notes and table of a [public transcription](https://github.com/lhttjdr/calendar) |
| KM         | 紫微斗數方書, a manuscript in the National Library of Korea                                                                        | notes of the same transcription                                                  |
| JL         | [紫微斗數捷覽](https://tianjihq.com/zh-CN/learn/books/ziwei-jielan/52), an unproofed e-text                                        | only as short quotations inside the `ziwei` package                              |
| ZZ         | [王亭之, 中州派 beginners' lectures](https://www.5shubook.com/p-70106.html), transcript                                            | same                                                                             |
| JC, PM     | [紫微斗數精成](https://www.golla.tw/sm/ziweidoushu/88109.html), [排命盤口訣](http://www.zhongyi999.com.cn/thread-1744-1-1.html)    | same                                                                             |
| KR         | [One Korean cafe lecture note](https://m.cafe.daum.net/sajuhost/CH0/18)                                                            | web-search extract only                                                          |
| iztro      | [iztro 2.7.1](https://github.com/SylarLong/iztro), common practice, with a 中州 mode                                               | source read and run                                                              |
| fortel     | [fortel-ziweidoushu 1.3.4](https://www.npmjs.com/package/fortel-ziweidoushu), 中州派                                               | source read and run                                                              |
| ziwei-lite | [ziwei-lite 1.3.1](https://github.com/RedSC1/js-ephemeris-lite), own tables and own astronomical calendar                          | source read and run                                                              |
| orrery     | [@orrery/core 0.6.0](https://github.com/rath/orrery), Korean author; checked by its author against iztro, so not independent of it | source read and run                                                              |
| `ziwei`    | [ziwei 0.5.0](https://github.com/0xf3cd/ziwei), a rule catalogue with citations                                                    | source read and run                                                              |

**Not seen in the original:** the printed 全書 and 全集, the Korean manuscript and the Korean cafe note. They were read
through the copies named above, because those sites could not be opened from the sessions that wrote this.

The references were run on synthetic births. Counts are in §11.

## 1. Birth moment to lunar date

| Step       | Default                                                                                                           | Where schools differ, and why this default                                                                                                                                                                                                                                |
| ---------- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Clock      | Mean solar time from `resolveBirthInstant()` and `meanSolarWallMs()`: UT + longitude × 4 min, no equation of time | iztro and fortel take the hour as typed; `ziwei` offers true solar time; KR uses 23:30–00:30 KST for 子, a fixed half-hour version of the same correction. One birth must not have two hours in one app. True solar time would change the 時辰 for 6.0% of birth minutes. |
| Day change | 23:00 mean solar time. The late 子 hour takes the **next** lunar day (`sajuDayOfInstant()`)                       | Some split early and late 子 and keep the old day (LifeDNA, orrery, fortel). iztro, ziwei-lite and the 三合 convention change the day at 23:00, and so does saju here. Seoul: 23:31 KST is the old day, 23:32 the next. Option `midnight`                                 |
| Calendar   | Korean (KASI) table, `korean-lunar-calendar`, for every birthplace                                                | Korean and Chinese dates differ on 1,978 of 55,152 days (3.6%, 1900–2050). The app reads lunar birthdays with the Korean table, so any other table would not return the birthday the user typed.                                                                          |
| Leap month | Days 1–15 count as that month, days 16+ as the next month                                                         | QS and NY count the whole leap month as the next month, though one NY chart keeps it whole. The split is the main method in KR and the rule in iztro, fortel and ZZ. It touches births in 3.0% of days.                                                                   |
| Year       | Lunar new year                                                                                                    | iztro offers Ipchun as an option. Every star table here is built on lunar months, and KR says so directly: not solar terms, the year changes on lunar 1/1.                                                                                                                |

Notes for the engine:

- When the two calendars disagree on the birth date, say so and offer the Chinese-calendar chart as an option. The
  紫微 star moves in 86% of those cases, the life palace in 6%. The 63 affected runs can be stored as data; no new
  dependency is needed. The large ones are 2012 (Korea leap 3rd, China leap 4th) and 2017 (leap 5th, leap 6th).
- A typed lunar birthday goes lunar → solar → instant → saju day → lunar, so a birth after 23:00 moves on one day.
- Flag a birth when true solar time would move its 時辰 or day. Do not change the chart.
- The longitude correction is rounded to a whole minute, the same house rule as saju. ziwei-lite keeps the seconds, so
  the 時辰 differs for births less than 30 seconds from an hour edge: 0.3% of random births.
- Old zone offsets with a seconds part (Seoul before 1908, Buenos Aires before 1920) lose the seconds in
  `src/lib/saju/timezone.ts`, so the solar time there can read one minute early. Saju has the same reading. A fix belongs
  in that file and changes both systems.
- An unusable time zone becomes the Seoul zone, and a longitude more than 60° from the zone's meridian is dropped, as in
  saju. The result then carries the notice `time-zone-replaced` or `longitude-replaced`.
- No leap 12th month exists in 1900–2050 and the only leap 11th month is 2033, so the split never crosses a year.
- The lunar table ends at 2050-12-31. A birth after 23:00 on that date, or a target date after it, must be
  refused, not guessed.

### Same birth, two systems

| Item               | Saju                           | Zi Wei                                | Can they match?                                                             |
| ------------------ | ------------------------------ | ------------------------------------- | --------------------------------------------------------------------------- |
| Instant, hour, day | mean solar, day turns at 23:00 | the same                              | Yes. Use the same functions                                                 |
| Year               | Ipchun                         | lunar new year                        | No. The birth year differs on 2.0% of days, all in late January to February |
| Month              | solar terms                    | lunar month                           | No. Monthly luck starts on different dates                                  |
| Ten-year start     | days to a solar term ÷ 3       | the bureau number, 2 to 6             | No. Different methods                                                       |
| Age                | international age (만 나이)    | count age (세는나이) by lunar year    | No. Always label which age is shown                                         |
| 長生 cycle         | day stem, 火土同宮             | five-element bureau, 土 with 水 at 申 | No. Same twelve names, different thing                                      |

## 2. Palaces and bureau

| Step                | Rule                                                                                                         | Source            | Dispute and default                                                                                                                                                                |
| ------------------- | ------------------------------------------------------------------------------------------------------------ | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Life palace 命宮    | 寅 + (month − 1) − hour                                                                                      | QS, ZZ, KR        | none                                                                                                                                                                               |
| Body palace 身宮    | 寅 + (month − 1) + hour                                                                                      | QS, ZZ, KR        | none. It is always one of 命 夫妻 財帛 遷移 官祿 福德                                                                                                                              |
| Twelve palaces      | From life, backward: 命 兄弟 夫妻 子女 財帛 疾厄 遷移 奴僕 官祿 田宅 福德 父母                               | QS                | 奴僕 is 交友 in modern usage. The label is shown as 노복궁 / Friends                                                                                                               |
| Palace stems        | 五虎遁: 寅 has 丙 in 甲己 years, 戊 in 乙庚, 庚 in 丙辛, 壬 in 丁壬, 甲 in 戊癸. 子 and 丑 continue after 亥 | QS, KR            | none                                                                                                                                                                               |
| Five-element bureau | 納音 of the life palace's stem and branch: 水 2, 木 3, 金 4, 土 5, 火 6                                      | QS, KR            | none                                                                                                                                                                               |
| Life master 命主    | By the life-palace branch, 子..亥: 貪狼 巨門 祿存 文曲 廉貞 武曲 破軍 武曲 廉貞 文曲 祿存 巨門               | QS, iztro         | 中州派 reads the same list by birth-year branch. Default is the common reading                                                                                                     |
| Body master 身主    | By the birth-year branch, 子..巳 and again 午..亥: 火星 天相 天梁 天同 文昌 天機                             | QS, iztro, fortel | 子 years: 鈴星 in ziwei-lite and KM, for 子 and 午 alike in KM. QS prints 火玲星, which can be read either way. Default is 火星, as in iztro and fortel. KM also has 文曲 for 辰戌 |

## 3. Stars

**Fourteen main stars.** 紫微 comes from the bureau and the lunar day: take the smallest x ≥ 0 that makes day + x a
multiple of the bureau, start at 寅 and go quotient − 1 forward; then go x back if x is odd, x forward if even.
天府 = 4 − 紫微. From 紫微 go backward: 天機 1, 太陽 3, 武曲 4, 天同 5, 廉貞 8. From 天府 go forward: 太陰 1, 貪狼 2,
巨門 3, 天相 4, 天梁 5, 七殺 6, 破軍 10. Source QS; the e-text grid is readable in 147 of 150 cells and all 147 match. The
96 NY charts that the transcription marks as free of misprints agree too.

| Group                                  | Rule                                                                                                                                                                                           | Dispute and default                                                                                                                                                                                                                                                                                                                           |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 左輔 右弼 / 文昌 文曲                  | 辰 + (month − 1), 戌 − (month − 1) / 戌 − hour, 辰 + hour                                                                                                                                      | none                                                                                                                                                                                                                                                                                                                                          |
| 天魁 天鉞                              | By year stem. 魁: 丑 子 亥 亥 丑 子 丑 午 卯 卯. 鉞: 未 申 酉 酉 未 申 未 寅 巳 巳                                                                                                             | The QS e-text has 亥 戌 for 丙 and 丁 and swaps the two stars for 辛. Both are misprints: the NY charts have 鉞 in 酉 and 魁 午 鉞 寅 without exception, and KM reads 亥 酉. ziwei-lite still has 魁 寅 鉞 午 for 辛, and some modern books use 寅 and 午 for 庚 as well. Neither is offered                                                  |
| 祿存 擎羊 陀羅                         | 祿存 by year stem: 寅 卯 巳 午 巳 午 申 酉 亥 子. 擎羊 = next palace, 陀羅 = previous                                                                                                          | none                                                                                                                                                                                                                                                                                                                                          |
| 天馬                                   | By year branch: 申子辰 寅, 寅午戌 申, 巳酉丑 亥, 亥卯未 巳                                                                                                                                     | JC and PM place it by birth month. Default is QS, ZZ and all programs                                                                                                                                                                                                                                                                         |
| 火星 鈴星                              | Start by year branch, then forward by hour. 火: 寅午戌 丑, 申子辰 寅, 巳酉丑 卯, 亥卯未 酉. 鈴: 寅午戌 卯, others 戌                                                                           | **The old print does not count the hour.** The QS verse names only the start palace, and all 107 and 108 NY charts that show 火 and 鈴 leave them there. Every program, and both modern published charts that could be checked, count forward by hour, so that is the default. The old way is not offered. KM swaps the two starts for 巳酉丑 |
| 地空 地劫                              | 亥 − hour, 亥 + hour                                                                                                                                                                           | QS calls 地空 by the name 天空. Here 天空 is only the separate star at year branch + 1 (JL, ZZ)                                                                                                                                                                                                                                               |
| Smaller stars (month, hour, day, year) | 天刑 天姚 解神 天巫 天月 陰煞; 台輔 封誥; 三台 八座 恩光 天貴; 天官 天福 天廚; 截空 旬空; 紅鸞 天喜 天哭 天虛 龍池 鳳閣 孤辰 寡宿 華蓋 咸池 破碎 蜚廉 天德 月德 天空 年解 劫煞 大耗; 天才 天壽 | 截空 and 旬空 each cover two cells; the engine keeps both and marks the one that shares the year's yin or yang as main. iztro names the 截空 pair in the other order. 月德: QS and NY count from 子, the engine and every program from 巳                                                                                                     |
| 天傷 天使                              | 天傷 in 奴僕, 天使 in 疾厄                                                                                                                                                                     | 中州派 swaps them for yang-year women and yin-year men. Default is QS and iztro, fixed                                                                                                                                                                                                                                                        |

**Rings of twelve.** 長生 starts by bureau (水 and 土 申, 木 亥, 金 巳, 火 寅). 博士 starts at 祿存. Both run forward for
yang-year men and yin-year women, backward otherwise. For 長生 that is the rule of KM and every program; QS says forward
for men and backward for women. 歲前 starts at the year branch and 將前 at the 三合 peak (子 for
申子辰, and so on); both run forward for everyone. 將前 is the saju twelve-神煞 cycle with a few different names.

**Same Korean reading, different thing:** 天鉞 and 天月 (천월), 天相 and 天傷 (천상), 飛廉 and 蜚廉 (비렴), 官符 and 官府
(관부), the star 咸池 and the level 陷 (함지), 廟 卯 墓 (묘), 辛 申 (신), 巳 死 (사), 丙 病 (병). Use ids in code and always show
the hanja. 解神 by month (해신) and 年解 by year (연해) are different stars; old texts call both 解神.

## 4. Brightness 廟旺

Default: the seven levels of QS 卷二 (廟 旺 得 利 平 不 陷) for the fourteen main stars and 昌 曲 火 鈴 羊 陀. The engine
equals the e-text in all 232 cells these stars can reach, and so do iztro and, for the main stars, `ziwei`. The e-text
also gives 祿存, always 廟; the engine leaves it out because it never changes.

This is still **the least settled table**. The NY print has a second table that differs from its own text, orrery differs
in 100 of 168 cells, 中州派 uses its own scale, and ziwei-lite differs for 紫微 in 寅, 天梁 in 巳 and 24 of the 48 cells of
昌 曲 火 鈴. Use brightness as a display value, never as the only ground for a judgment.

## 5. Four transformations 四化

| Stem | 祿   | 權   | 科     | 忌   | Stem | 祿   | 權   | 科     | 忌     |
| ---- | ---- | ---- | ------ | ---- | ---- | ---- | ---- | ------ | ------ |
| 甲   | 廉貞 | 破軍 | 武曲   | 太陽 | 己   | 武曲 | 貪狼 | 天梁   | 文曲   |
| 乙   | 天機 | 天梁 | 紫微   | 太陰 | 庚\* | 太陽 | 武曲 | 太陰\* | 天同\* |
| 丙   | 天同 | 天機 | 文昌   | 廉貞 | 辛   | 巨門 | 太陽 | 文曲   | 文昌   |
| 丁   | 太陰 | 天同 | 天機   | 巨門 | 壬\* | 天梁 | 紫微 | 左輔\* | 武曲   |
| 戊\* | 貪狼 | 太陰 | 右弼\* | 天機 | 癸   | 破軍 | 巨門 | 太陰   | 貪狼   |

- **Disputed stems:** 戊, 庚, 壬. The four versions found:

  | Version               | 戊 科 | 庚 科, 忌  | 壬 科 | Option        |
  | --------------------- | ----- | ---------- | ----- | ------------- |
  | iztro, orrery, JC, KM | 右弼  | 太陰, 天同 | 左輔  | `common`      |
  | 中州派, fortel        | 太陽  | 天府, 天同 | 天府  | `zhongzhou`   |
  | PM and some teachers  | 右弼  | 天同, 太陰 | 左輔  | `gengTongYin` |
  | The old book, NY      | 右弼  | 天同, 天相 | 天府  | not offered   |

- **Default:** `common`. It is current common practice, and the one Korean source found (KM) has the same 庚 and 壬. The
  engine reports which table it used. QS agrees with it for 庚 but has 天府 for the 壬 科, as NY does. One edition of
  王亭之 (全集一) has 天府 for 庚 with 右弼 for 戊 and 左輔 for 壬. That mix is not offered either.
- **Flying 飛化:** each palace's own stem sends its four transformations to the palaces that hold those stars.
  Return `from`, `to` and the star.
- **Self 自化:** the star is in the sending palace (離心). If it was sent by the opposite palace, some teachers call it
  向心. Names vary between teachers, so the engine returns the kind next to `from` and `to`, not a label alone.

## 6. Periods of life

| Step                         | Rule                                                                                                                                                   | Source           | Dispute and default                                                                                                                     |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Age                          | Count age: target lunar year − birth lunar year + 1. It rises at lunar new year, not on the birthday                                                   | all              | none                                                                                                                                    |
| Ten-year periods 大限        | First period = life palace, from the bureau number for ten years. Forward for yang-year men and yin-year women, backward otherwise. Stem = palace stem | PM, ZZ, programs | The QS e-text starts one palace away (父母 forward, 兄弟 backward), option `next-palace`. Default is what every modern source does      |
| Before the first period 童限 | Ages 1–6: 命 財帛 疾厄 夫妻 福德 官祿, only for ages below the bureau number                                                                           | QS, JL, iztro    | none in the sources read. Mark it as a childhood palace, not as a ten-year period                                                       |
| Minor yearly palace 小限     | Age 1 at 辰 for 寅午戌 years, 戌 for 申子辰, 未 for 巳酉丑, 丑 for 亥卯未. Men forward, women backward, whatever the year stem                         | QS, JL, JC       | none on the rule. ziwei-lite starts it from the Ipchun birth year, the engine from the lunar one. Return it next to 流年, clearly named |

## 7. Year, month, day and hour charts

| Chart      | Life palace of the chart                                                      | Stem                                    | Source       |
| ---------- | ----------------------------------------------------------------------------- | --------------------------------------- | ------------ |
| Year 流年  | The palace on the year's branch                                               | the year's                              | ZZ, programs |
| Month 流月 | 斗君: month 1 = year branch − (birth month − 1) + birth hour, then +1 a month | 五虎遁 from the year stem, month 1 = 寅 | JC, programs |
| Day 流日   | month palace + day − 1                                                        | the day's                               | JC, iztro    |
| Hour 流時  | day palace + hour                                                             | 五鼠遁 from the day stem                | JC, iztro    |

- Each chart takes its four transformations from its own stem, by the same table as §5, and re-counts the twelve
  palaces backward from its own life palace.
- Moving stars 祿 羊 陀 魁 鉞 馬 鸞 喜 follow the period's stem or branch by the natal rules. Moving 昌 by stem: 巳 午 申 酉
  申 酉 亥 子 寅 卯. Moving 曲: 酉 申 午 巳 午 巳 卯 寅 子 亥.
- The year starts at lunar new year. **In late January and February this year chart and the saju 세운 can be in
  different years**, and the month chart never lines up with the saju 월운. Show the dates of both.
- The palace of a month and the month's own branch are different things. Do not print one as the other.
- **Leap month target:** the §1 split chooses the month palace and day counting restarts at day 1 (iztro). fortel keeps
  the regular month's palace to the end, moves only the month stem after day 15, and counts the days on from the regular
  month. ziwei-lite can give the leap month a palace of its own, which moves every later month of that year by one. No
  written source was found, so mark leap-month days as low confidence.
- **Moving 馬** of a month, day or hour comes from the period's own branch (iztro). ziwei-lite takes it from the branch of
  the chart's life palace.
- The target day is the calendar date in the reader's zone, as for the calendar's 일진. An hour target from 23:00 mean
  solar time belongs to the next day. **Between 23:00 by the sun and midnight on the clock the day chart and the hour
  chart are therefore one day apart.** iztro and ziwei-lite move both. A screen that shows the two together must show the
  date of each. "Today" always arrives as an injected `now`.

## 8. Relations and combinations

- **三方四正:** a palace, the two at +4 and +8, and the opposite at +6. The two neighbours (±1) flank it (夾).
- **Empty life palace 命無正曜** (16% of random charts): read the opposite palace's main stars, and say that they are
  borrowed. They keep the brightness of the palace where they really sit.
- **Combinations 格局:** 34 are defined. This is the **weakest table**: 7 conditions were seen in a web extract, 7 more
  had only the name confirmed, and 20 are common modern definitions with no source read. Each row says which it is.
  A good combination that meets 羊 陀 火 鈴, 空 劫 or 化忌 is reported as broken. 火貪 is the
  exception in the one list read; 鈴貪 is treated the same way by analogy.
- **"Meets", as the engine counts it:** the star sits in the life palace or in a palace that holds one of the stars that
  form the combination. The combination's own stars do not count against it, but 化忌 on one of them does. This is the
  engine's own definition, because no source read gives one. By it most good combinations are broken more often than not
  (府相朝垣 85%, 祿馬交馳 72%, 七殺朝斗 45% of the charts that have them), so read `hitBy`, not the word alone.
- Some are too common to be news. 殺破狼 is in 26% of random charts, 祿馬交馳 in 18%, 機月同梁 in 13%. Return the facts
  that formed a combination, so a later reader can weigh it.

## 9. What we cannot know

**No birth time.** The hour sets the life palace, so without it there is no chart. All twelve life palaces stay
possible, with about five bureaus and five places for 紫微.

- Never cast a chart from the noon anchor in `birthTimeAnchor.ts`. That anchor only fixes the date.
- Return `chart: null` with the reason `birth-time-unknown`, and on request the full list of candidates. The candidates are
  every (lunar day, 時辰) pair the birth date touches: 13 for Seoul, because the last half hour is already the next day.
- Year-stem, year-branch and month stars are on the same **branch** in every candidate for 97–99.9% of dates, but the
  **palace** they fall in is still unknown. They may be listed as such and must not be read as a chart.
- A partly known time (morning, "around 5") narrows the list. It does not choose one.

**No gender given** (`other`, `prefer_not`, missing). The natal palaces, the stars and the 四化 do not depend on it.
These do: the direction of the ten-year periods, 小限, and the 長生 and 博士 rings.

- Return those parts as `null` with the reason `gender-unspecified`, or both directions labelled `forward` and `backward`
  when the caller asks, as the 2027 year report does for 대운. Never pick one silently.
- `male` and `female` are read as the rest of the app reads them (`normalizeGender`), so the `M` and `F` of a stored
  profile work. `U` and unreadable text count as not given.
- Year, month, day and hour charts do not need gender.
- The first ten-year period has the same ages in both directions, and by default the same palace. With
  `decadeStart: 'next-palace'` the palaces differ from the start.

## 10. The engine

`calculateZiweiChart(birth, options?)` takes the fields of `calculateSajuData` and returns `status: 'ok'` with a chart,
or `status: 'needs-birth-hour'` with `chart: null`. The period functions read only the chart, so a stored one works.

| Need                                   | Function                                                     |
| -------------------------------------- | ------------------------------------------------------------ |
| Natal chart                            | `calculateZiweiChart`                                        |
| Possible hours of an unknown time      | `listZiweiCandidates`, with an optional time window          |
| Ten-year period                        | `ziweiDecadeAt(chart, date)`, `ziweiDecade(chart, decade)`   |
| Year with 小限                         | `ziweiYearAt(chart, date)`, `ziweiYear(chart, lunarYear)`    |
| Month                                  | `ziweiMonthAt(chart, date)`, `ziweiMonths(chart, lunarYear)` |
| Day, hour                              | `ziweiDayAt(chart, date)`, `ziweiHourAt(chart, date, hour)`  |
| All layers for a date, or for a moment | `ziweiLayersAt(chart, date)`, `ziweiLayersNow(chart, …)`     |

Every school choice is one key of `ZiweiOptions`. The first value is the default:

| Option              | Values                               | Section |
| ------------------- | ------------------------------------ | ------- |
| `lunarCalendar`     | `korean`, `chinese`                  | §1      |
| `timeBasis`         | `mean-solar`, `true-solar`, `clock`  | §1      |
| `dayBoundary`       | `rat-hour`, `midnight`               | §1      |
| `yearBoundary`      | `lunar-new-year`, `ipchun`           | §1      |
| `leapMonth`         | `split`, `next`, `same`              | §1      |
| `transformations`   | `common`, `zhongzhou`, `gengTongYin` | §5      |
| `tianmaBy`          | `birth-year`, `birth-month`          | §3      |
| `tianshangTianshi`  | `fixed`, `zhongzhou`                 | §3      |
| `lifeMasterBy`      | `life-palace`, `birth-year`          | §2      |
| `decadeStart`       | `life-palace`, `next-palace`         | §6      |
| `unspecifiedGender` | `withhold`, `both`                   | §9      |

- `lunarCalendar: 'chinese'` changes which lunar date a solar birthday gets. A lunar birthday that the user typed is
  always read with the Korean table, so a birthday in the Chinese leap 4th month of 2012 or leap 6th of 2017 has to be
  given as its solar date.
- `yearBoundary: 'ipchun'` changes the birth year's stem and branch only. Ages and year charts keep the lunar year.
- Not offered as options: other brightness tables, the old 四化 set (§5), 火星 and 鈴星 without the hour count (§3), other
  天魁 天鉞 rows (§3), and the way fortel counts days inside a leap month (§7).
- `notices` lists what a reader should know: a moved date, a replaced zone or longitude, a clock change, a lunar year
  that is not the saju year. Each text is true for the options that were used.
- Input that cannot be read (no such date or time, an unknown option, a target before birth or past the lunar table)
  raises `ZiweiInputError` with a `reason`. 2050-12-31 without a birth time is refused too, because its last possible
  hour already belongs to a day past the table.

## 11. Checks

Synthetic births, run on 2026-12-23 through the public functions of the finished engine. "No difference" means none that
is not listed here or in the sections above.

| Reference                                              | Compared                                                                                                                  | Result                                                                                             |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| iztro 2.7.1                                            | 51,087 charts from the same lunar date and hour: palaces, stems, every star it has, levels, 四化, rings, ten-year periods | no difference                                                                                      |
| iztro 2.7.1                                            | 6,150 pairs of birth and target: all five period charts with moving stars, 小限, 童限                                     | no difference                                                                                      |
| fortel 1.3.4                                           | the same 51,087 charts with our 中州 options                                                                              | no difference                                                                                      |
| ziwei-lite 1.3.1                                       | 33,807 of the same charts                                                                                                 | the rows of §3 and §4 that name it                                                                 |
| ziwei-lite 1.3.1                                       | 10,500 real births in 22 places, clock time to chart, default options                                                     | 150 differ, all from minute rounding (§1); 124 of them were placed near an hour edge on purpose    |
| `ziwei` 0.5.0                                          | 2,971 lunar births under six sets of options                                                                              | no difference                                                                                      |
| own month tables from new moons and solar terms        | first day of every lunar month 1930–2050, both calendars                                                                  | no difference                                                                                      |
| a second calculator, written from the rule texts alone | 14,402 births                                                                                                             | 1 differs, from the seconds of an old zone offset (§1)                                             |
| NY                                                     | 113 printed charts: 命, 身, bureau, 紫微, 四化                                                                            | differences only on charts with a misprint, and in the 四化 of §5. 火星 and 鈴星 differ as §3 says |
| `calculateSajuData`                                    | 240 births in five zones                                                                                                  | same hour and same day                                                                             |

**Errors in the references, not schools:**

- iztro turns an Ipchun year at the start of that day, the engine at the moment itself. The Sun's position agrees with the
  engine. ziwei-lite also turns by whole day before 1960; from 1960 to 2049 its moment and the engine's are at most 35
  seconds apart, the engine working in whole minutes.
- iztro's 中州 mode keeps its common 四化 table.
- ziwei-lite puts 蜚廉 on the cell of 白虎, and 華蓋 in 寅 for 戌 years.

`tests/lib/ziwei` keeps a small set as fixtures, so the comparison runs without the libraries: 36 charts of iztro, 26
default charts of ziwei-lite and 30 printed charts of NY.

Agreement shows that the tables are typed correctly and match current practice. It does not prove a rule, because these
programs may share their own sources. **Not checked against anything else:** the combinations of §8, the option
`next-palace`, and births before 1900.

**Worked example.** 1990-06-15 (lunar 1990-05-23), 巳 hour, male: life palace 己丑, body palace 亥, 火六局, 紫微 in 辰, 天府 in
子; 太陽 不 and 太陰 廟 with 天魁 in the life palace; first period ages 6–15 in 丑, then 寅; 命主 巨門, 身主 火星.

## Related

- [Solar time convention](../SOLAR_TIME_CONVENTION.md) · [Saju doctrine](./saju.md) · [Calculation standards](./calculation-standards.md)
- [`src/lib/ziwei/index.ts`](../../src/lib/ziwei/index.ts) · [`src/lib/saju/lunarDate.ts`](../../src/lib/saju/lunarDate.ts) · [`src/lib/saju/timezone.ts`](../../src/lib/saju/timezone.ts) · [`src/lib/datetime/resolveBirthInstant.ts`](../../src/lib/datetime/resolveBirthInstant.ts)
