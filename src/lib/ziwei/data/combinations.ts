/**
 * Well-known combinations 格局 as data. The weakest table in the engine: `evidence` says how far
 * each condition was checked. Rules: docs/doctrine/ziwei.md §8.
 */
import { label, named } from './named'
import { JI, KE, LU, QUAN } from './transformations'
import type { StarId } from './stars'
import type { ZiweiCombination, ZiweiName } from '../types'

/** Seen from the life palace: itself, the two trines, or both plus the opposite 三方四正. */
export type Area = 'self' | 'trine' | 'sfsz'

export type Condition =
  | { readonly all: readonly StarId[]; readonly in: Area }
  | { readonly any: readonly StarId[]; readonly in: Area }
  /** One star on each side of the life palace, in either order. */
  | { readonly flank: readonly [StarId, StarId] }
  /** One star in the life palace and the other opposite, in either order. */
  | { readonly faceOff: readonly [StarId, StarId] }
  /** Branch of the life palace. */
  | { readonly lifeAt: readonly number[] }
  | { readonly noMainStar: true }
  | { readonly star: StarId; readonly at: readonly number[] }
  | { readonly star: StarId; readonly carries: number }
  /** A birth-year transformation falls in the area. */
  | { readonly transformed: number; readonly in: Area }
  /** 祿存 or 化祿 in the area. */
  | { readonly wealthIn: Area }

type KindId = ZiweiCombination['kind']['id']
type EvidenceId = ZiweiCombination['evidence']['id']

export const COMBINATION_KINDS: { readonly [K in KindId]: ZiweiCombination['kind'] } = {
  good: label('good', '吉格', '길격', 'Good'),
  hard: label('hard', '凶格', '흉격', 'Difficult'),
  mixed: label('mixed', '吉凶相半', '길흉 반반', 'Mixed'),
  structure: label('structure', '格式', '짜임', 'Structure, neither good nor bad'),
}
export const COMBINATION_STATUS = Object.freeze({
  formed: label('formed', '成格', '성격', 'Formed'),
  broken: label('broken', '破格', '파격', 'Formed but broken'),
})
export const COMBINATION_EVIDENCE: { readonly [K in EvidenceId]: ZiweiCombination['evidence'] } = {
  'condition-seen': label(
    'condition-seen',
    '條文所見',
    '조건을 자료 발췌에서 확인',
    'Condition seen in a source extract'
  ),
  'name-seen': label(
    'name-seen',
    '僅見格名',
    '이름만 확인, 조건은 통용 정의',
    'Only the name was confirmed; the condition is the common one'
  ),
  'common-definition': label(
    'common-definition',
    '通行定義',
    '통용 정의, 확인한 자료 없음',
    'Common definition; no source was read'
  ),
}

export interface CombinationRule {
  readonly name: ZiweiName
  readonly kind: KindId
  readonly evidence: EvidenceId
  readonly foundInPctOfCharts: number
  readonly when: readonly Condition[]
}

const rule = (
  id: string,
  hanja: string,
  ko: string,
  pinyin: string,
  en: string,
  kind: KindId,
  evidence: EvidenceId,
  foundInPctOfCharts: number,
  when: readonly Condition[]
): CombinationRule => ({
  name: named(id, hanja, ko, pinyin, en),
  kind,
  evidence,
  foundInPctOfCharts,
  when,
})

export const COMBINATIONS: readonly CombinationRule[] = [
  rule(
    'ziFuTongGong',
    '紫府同宮',
    '자부동궁',
    'Zi Fu Tong Gong',
    'Emperor and Treasury together',
    'good',
    'condition-seen',
    1.47,
    [{ all: ['ziwei', 'tianfu'], in: 'self' }]
  ),
  rule(
    'ziFuJiaMing',
    '紫府夾命',
    '자부협명',
    'Zi Fu Jia Ming',
    'Emperor and Treasury flank Life',
    'good',
    'condition-seen',
    2.61,
    [{ flank: ['ziwei', 'tianfu'] }]
  ),
  rule(
    'fuXiangChaoYuan',
    '府相朝垣',
    '부상조원',
    'Fu Xiang Chao Yuan',
    'Treasury and Minister face Life',
    'good',
    'condition-seen',
    7.97,
    [{ all: ['tianfu', 'tianxiang'], in: 'trine' }]
  ),
  rule(
    'riZhaoLeiMen',
    '日照雷門',
    '일조뇌문',
    'Ri Zhao Lei Men',
    'Sun over the Thunder Gate',
    'good',
    'condition-seen',
    0.68,
    [{ all: ['taiyang'], in: 'self' }, { lifeAt: [3] }]
  ),
  rule(
    'yueLangTianMen',
    '月朗天門',
    '월랑천문',
    'Yue Lang Tian Men',
    'Bright Moon at the Sky Gate',
    'good',
    'condition-seen',
    0.92,
    [{ all: ['taiyin'], in: 'self' }, { lifeAt: [11] }]
  ),
  rule(
    'jiYueTongLiang',
    '機月同梁',
    '기월동량',
    'Ji Yue Tong Liang',
    'Strategist, Moon, Harmony and Beam',
    'structure',
    'name-seen',
    12.84,
    [{ all: ['tianji', 'taiyin', 'tiantong', 'tianliang'], in: 'sfsz' }]
  ),
  rule(
    'shaPoLang',
    '殺破狼',
    '살파랑',
    'Sha Po Lang',
    'Killings, Breaker and Wolf',
    'structure',
    'common-definition',
    25.87,
    [
      { all: ['qisha', 'pojun', 'tanlang'], in: 'sfsz' },
      { any: ['qisha', 'pojun', 'tanlang'], in: 'self' },
    ]
  ),
  rule('huoTan', '火貪', '화탐', 'Huo Tan', 'Fire with the Wolf', 'good', 'name-seen', 0.6, [
    { all: ['huoxing', 'tanlang'], in: 'self' },
  ]),
  rule(
    'lingTan',
    '鈴貪',
    '영탐',
    'Ling Tan',
    'Bell with the Wolf',
    'good',
    'common-definition',
    0.77,
    [{ all: ['lingxing', 'tanlang'], in: 'self' }]
  ),
  rule(
    'maTouDaiJian',
    '馬頭帶劍',
    '마두대검',
    'Ma Tou Dai Jian',
    'Sword on the Horse',
    'mixed',
    'name-seen',
    1.63,
    [{ all: ['qingyang'], in: 'self' }, { lifeAt: [6] }]
  ),
  rule(
    'yangLiangChangLu',
    '陽梁昌祿',
    '양량창록',
    'Yang Liang Chang Lu',
    'Sun, Beam, Brilliance and Wealth',
    'good',
    'condition-seen',
    4.29,
    [{ all: ['taiyang', 'tianliang', 'wenchang'], in: 'sfsz' }, { wealthIn: 'sfsz' }]
  ),
  rule(
    'kongJieJiaMing',
    '空劫夾命',
    '공겁협명',
    'Kong Jie Jia Ming',
    'Void and Robbery flank Life',
    'hard',
    'condition-seen',
    3.04,
    [{ flank: ['dikong', 'dijie'] }]
  ),
  rule(
    'mingZhuChuHai',
    '明珠出海',
    '명주출해',
    'Ming Zhu Chu Hai',
    'Pearl rising from the Sea',
    'good',
    'name-seen',
    0.94,
    [
      { lifeAt: [7] },
      { noMainStar: true },
      { star: 'taiyang', at: [3] },
      { star: 'taiyin', at: [11] },
    ]
  ),
  rule(
    'riYueBingMing',
    '日月並明',
    '일월병명',
    'Ri Yue Bing Ming',
    'Sun and Moon both bright',
    'good',
    'common-definition',
    0.63,
    [{ lifeAt: [1] }, { star: 'taiyang', at: [5] }, { star: 'taiyin', at: [9] }]
  ),
  rule(
    'riYueFanBei',
    '日月反背',
    '일월반배',
    'Ri Yue Fan Bei',
    'Sun and Moon turned away',
    'hard',
    'common-definition',
    4.74,
    [
      { any: ['taiyang', 'taiyin'], in: 'self' },
      { star: 'taiyang', at: [10, 11, 0] },
    ]
  ),
  rule(
    'shiZhongYinYu',
    '石中隱玉',
    '석중은옥',
    'Shi Zhong Yin Yu',
    'Jade hidden in Stone',
    'good',
    'name-seen',
    1.4,
    [{ all: ['jumen'], in: 'self' }, { lifeAt: [0, 6] }]
  ),
  rule(
    'qiShaChaoDou',
    '七殺朝斗',
    '칠살조두',
    'Qi Sha Chao Dou',
    'Killings faces the Dipper',
    'good',
    'name-seen',
    3.14,
    [{ all: ['qisha'], in: 'self' }, { lifeAt: [2, 8, 0, 6] }]
  ),
  rule(
    'yingXingRuMiao',
    '英星入廟',
    '영성입묘',
    'Ying Xing Ru Miao',
    'Hero Star at its brightest',
    'good',
    'name-seen',
    1.71,
    [{ all: ['pojun'], in: 'self' }, { lifeAt: [0, 6] }]
  ),
  rule(
    'jiXiangLiMing',
    '極向離明',
    '극향이명',
    'Ji Xiang Li Ming',
    'Emperor facing the Light',
    'good',
    'common-definition',
    0.74,
    [{ all: ['ziwei'], in: 'self' }, { lifeAt: [6] }]
  ),
  rule(
    'xiongSuChaoYuan',
    '雄宿朝元',
    '웅수조원',
    'Xiong Su Chao Yuan',
    'Bold Star at Court',
    'good',
    'common-definition',
    1.21,
    [{ all: ['lianzhen'], in: 'self' }, { lifeAt: [2, 8] }]
  ),
  rule(
    'juRiTongGong',
    '巨日同宮',
    '거일동궁',
    'Ju Ri Tong Gong',
    'Great Gate with the Sun',
    'good',
    'common-definition',
    1.37,
    [{ all: ['jumen', 'taiyang'], in: 'self' }]
  ),
  rule(
    'juJiTongLin',
    '巨機同臨',
    '거기동림',
    'Ju Ji Tong Lin',
    'Great Gate with the Strategist',
    'good',
    'common-definition',
    1.28,
    [{ all: ['jumen', 'tianji'], in: 'self' }]
  ),
  rule(
    'luMaJiaoChi',
    '祿馬交馳',
    '녹마교치',
    'Lu Ma Jiao Chi',
    'Wealth meets the Horse',
    'good',
    'common-definition',
    17.64,
    [{ wealthIn: 'sfsz' }, { all: ['tianma'], in: 'sfsz' }]
  ),
  rule(
    'shuangLu',
    '雙祿朝垣',
    '쌍록조원',
    'Shuang Lu Chao Yuan',
    'Double Wealth',
    'good',
    'common-definition',
    10.8,
    [
      { transformed: LU, in: 'sfsz' },
      { all: ['lucun'], in: 'sfsz' },
    ]
  ),
  rule(
    'sanQi',
    '三奇加會',
    '삼기가회',
    'San Qi Jia Hui',
    'Three Wonders meet',
    'good',
    'common-definition',
    4.66,
    [
      { transformed: LU, in: 'sfsz' },
      { transformed: QUAN, in: 'sfsz' },
      { transformed: KE, in: 'sfsz' },
    ]
  ),
  rule(
    'zuoGuiXiangGui',
    '坐貴向貴',
    '좌귀향귀',
    'Zuo Gui Xiang Gui',
    'Noble at home, Noble opposite',
    'good',
    'common-definition',
    5.06,
    [{ faceOff: ['tiankui', 'tianyue_noble'] }]
  ),
  rule(
    'zuoYouJiaMing',
    '左右夾命',
    '좌우협명',
    'Zuo You Jia Ming',
    'Assistants flank Life',
    'good',
    'common-definition',
    2.71,
    [{ flank: ['zuofu', 'youbi'] }]
  ),
  rule(
    'changQuJiaMing',
    '昌曲夾命',
    '창곡협명',
    'Chang Qu Jia Ming',
    'Literary stars flank Life',
    'good',
    'common-definition',
    2.84,
    [{ flank: ['wenchang', 'wenqu'] }]
  ),
  rule(
    'riYueJiaMing',
    '日月夾命',
    '일월협명',
    'Ri Yue Jia Ming',
    'Sun and Moon flank Life',
    'good',
    'common-definition',
    2.96,
    [{ flank: ['taiyang', 'taiyin'] }]
  ),
  rule(
    'caiYinJiaYin',
    '財蔭夾印',
    '재음협인',
    'Cai Yin Jia Yin',
    'Wealth and Shelter flank the Seal',
    'good',
    'common-definition',
    1,
    [
      { all: ['tianxiang'], in: 'self' },
      { star: 'jumen', carries: LU },
    ]
  ),
  rule(
    'xingJiJiaYin',
    '刑忌夾印',
    '형기협인',
    'Xing Ji Jia Yin',
    'Punishment and Obstacle flank the Seal',
    'hard',
    'common-definition',
    1.04,
    [
      { all: ['tianxiang'], in: 'self' },
      { star: 'jumen', carries: JI },
    ]
  ),
  rule(
    'yangTuoJiaJi',
    '羊陀夾忌',
    '양타협기',
    'Yang Tuo Jia Ji',
    'Blade and Top flank an Obstacle',
    'hard',
    'common-definition',
    0.72,
    [
      { all: ['lucun'], in: 'self' },
      { transformed: JI, in: 'self' },
    ]
  ),
  rule(
    'huoLingJiaMing',
    '火鈴夾命',
    '화령협명',
    'Huo Ling Jia Ming',
    'Fire and Bell flank Life',
    'hard',
    'common-definition',
    2.23,
    [{ flank: ['huoxing', 'lingxing'] }]
  ),
  rule(
    'mingWuZhengYao',
    '命無正曜',
    '명무정요',
    'Ming Wu Zheng Yao',
    'No main star in Life',
    'structure',
    'common-definition',
    16.4,
    [{ noMainStar: true }]
  ),
]

/** Good combinations whose difficult star is the point, so difficult stars do not break them. */
export const NOT_BROKEN_BY_DIFFICULT_STARS: ReadonlySet<string> = new Set(['huoTan', 'lingTan'])
