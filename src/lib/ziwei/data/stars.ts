/**
 * Star names. `id` is the stable key: several names share one Korean reading (天鉞·天月 천월,
 * 天相·天傷 천상, 飛廉·蜚廉 비렴), so code compares ids and a screen always shows the hanja.
 * Rules: docs/doctrine/ziwei.md §3.
 */
import type { ZiweiStarName, ZiweiStarGroup } from '../types'

function star<const I extends string>(
  id: I,
  hanja: string,
  ko: string,
  pinyin: string,
  en: string,
  group: ZiweiStarGroup
): ZiweiStarName<I> {
  return Object.freeze({ id, ko, en, hanja, pinyin, group })
}

export const STARS = {
  // major
  ziwei: star('ziwei', '紫微', '자미', 'Zi Wei', 'Emperor', 'major'),
  tianji: star('tianji', '天機', '천기', 'Tian Ji', 'Strategist', 'major'),
  taiyang: star('taiyang', '太陽', '태양', 'Tai Yang', 'Sun', 'major'),
  wuqu: star('wuqu', '武曲', '무곡', 'Wu Qu', 'Treasurer', 'major'),
  tiantong: star('tiantong', '天同', '천동', 'Tian Tong', 'Harmony', 'major'),
  lianzhen: star('lianzhen', '廉貞', '염정', 'Lian Zhen', 'Integrity', 'major'),
  tianfu: star('tianfu', '天府', '천부', 'Tian Fu', 'Treasury', 'major'),
  taiyin: star('taiyin', '太陰', '태음', 'Tai Yin', 'Moon', 'major'),
  tanlang: star('tanlang', '貪狼', '탐랑', 'Tan Lang', 'Greedy Wolf', 'major'),
  jumen: star('jumen', '巨門', '거문', 'Ju Men', 'Great Gate', 'major'),
  tianxiang: star('tianxiang', '天相', '천상', 'Tian Xiang', 'Minister', 'major'),
  tianliang: star('tianliang', '天梁', '천량', 'Tian Liang', 'Sheltering Beam', 'major'),
  qisha: star('qisha', '七殺', '칠살', 'Qi Sha', 'Seven Killings', 'major'),
  pojun: star('pojun', '破軍', '파군', 'Po Jun', 'Army Breaker', 'major'),
  // helper
  zuofu: star('zuofu', '左輔', '좌보', 'Zuo Fu', 'Left Assistant', 'helper'),
  youbi: star('youbi', '右弼', '우필', 'You Bi', 'Right Assistant', 'helper'),
  wenchang: star('wenchang', '文昌', '문창', 'Wen Chang', 'Literary Brilliance', 'helper'),
  wenqu: star('wenqu', '文曲', '문곡', 'Wen Qu', 'Literary Song', 'helper'),
  tiankui: star('tiankui', '天魁', '천괴', 'Tian Kui', 'Day Noble', 'helper'),
  tianyue_noble: star('tianyue_noble', '天鉞', '천월', 'Tian Yue', 'Night Noble', 'helper'),
  lucun: star('lucun', '祿存', '녹존', 'Lu Cun', 'Stored Wealth', 'helper'),
  tianma: star('tianma', '天馬', '천마', 'Tian Ma', 'Sky Horse', 'helper'),
  // difficult
  qingyang: star('qingyang', '擎羊', '경양', 'Qing Yang', 'Ram Blade', 'difficult'),
  tuoluo: star('tuoluo', '陀羅', '타라', 'Tuo Luo', 'Spinning Top', 'difficult'),
  huoxing: star('huoxing', '火星', '화성', 'Huo Xing', 'Fire Star', 'difficult'),
  lingxing: star('lingxing', '鈴星', '영성', 'Ling Xing', 'Bell Star', 'difficult'),
  dikong: star('dikong', '地空', '지공', 'Di Kong', 'Earth Void', 'difficult'),
  dijie: star('dijie', '地劫', '지겁', 'Di Jie', 'Earth Robbery', 'difficult'),
  // minor
  tianxing: star('tianxing', '天刑', '천형', 'Tian Xing', 'Sky Punishment', 'minor'),
  tianyao: star('tianyao', '天姚', '천요', 'Tian Yao', 'Sky Charm', 'minor'),
  jieshen_month: star('jieshen_month', '解神', '해신', 'Jie Shen', 'Resolver (month)', 'minor'),
  tianwu: star('tianwu', '天巫', '천무', 'Tian Wu', 'Sky Shaman', 'minor'),
  tianyue_ill: star('tianyue_ill', '天月', '천월', 'Tian Yue', 'Sky Moon (illness)', 'minor'),
  yinsha: star('yinsha', '陰煞', '음살', 'Yin Sha', 'Hidden Harm', 'minor'),
  taifu: star('taifu', '台輔', '태보', 'Tai Fu', 'Terrace Aide', 'minor'),
  fenggao: star('fenggao', '封誥', '봉고', 'Feng Gao', 'Conferred Title', 'minor'),
  santai: star('santai', '三台', '삼태', 'San Tai', 'Three Terraces', 'minor'),
  bazuo: star('bazuo', '八座', '팔좌', 'Ba Zuo', 'Eight Seats', 'minor'),
  enguang: star('enguang', '恩光', '은광', 'En Guang', 'Light of Favour', 'minor'),
  tiangui: star('tiangui', '天貴', '천귀', 'Tian Gui', 'Sky Honour', 'minor'),
  tianguan: star('tianguan', '天官', '천관', 'Tian Guan', 'Sky Office', 'minor'),
  tianfu_luck: star('tianfu_luck', '天福', '천복', 'Tian Fu', 'Sky Blessing', 'minor'),
  tianchu: star('tianchu', '天廚', '천주', 'Tian Chu', 'Sky Kitchen', 'minor'),
  jiekong: star('jiekong', '截空', '절공', 'Jie Kong', 'Cut-off Void', 'minor'),
  jiekong_aux: star(
    'jiekong_aux',
    '截空(副)',
    '절공(부)',
    'Jie Kong (paired)',
    'Cut-off Void, paired cell',
    'minor'
  ),
  xunkong: star('xunkong', '旬空', '순공', 'Xun Kong', 'Decade Void', 'minor'),
  xunkong_aux: star(
    'xunkong_aux',
    '旬空(副)',
    '순공(부)',
    'Xun Kong (paired)',
    'Decade Void, paired cell',
    'minor'
  ),
  hongluan: star('hongluan', '紅鸞', '홍란', 'Hong Luan', 'Red Phoenix', 'minor'),
  tianxi: star('tianxi', '天喜', '천희', 'Tian Xi', 'Sky Joy', 'minor'),
  tianku: star('tianku', '天哭', '천곡', 'Tian Ku', 'Sky Weeping', 'minor'),
  tianxu: star('tianxu', '天虛', '천허', 'Tian Xu', 'Sky Emptiness', 'minor'),
  longchi: star('longchi', '龍池', '용지', 'Long Chi', 'Dragon Pool', 'minor'),
  fengge: star('fengge', '鳳閣', '봉각', 'Feng Ge', 'Phoenix Pavilion', 'minor'),
  guchen: star('guchen', '孤辰', '고신', 'Gu Chen', 'Solitary Star', 'minor'),
  guasu: star('guasu', '寡宿', '과숙', 'Gua Su', 'Lonely Lodge', 'minor'),
  huagai: star('huagai', '華蓋', '화개', 'Hua Gai', 'Canopy', 'minor'),
  xianchi: star('xianchi', '咸池', '함지', 'Xian Chi', 'Peach Blossom Pool', 'minor'),
  posui: star('posui', '破碎', '파쇄', 'Po Sui', 'Shattering', 'minor'),
  feilian: star('feilian', '蜚廉', '비렴', 'Fei Lian', 'Backbiting', 'minor'),
  tiande: star('tiande', '天德', '천덕', 'Tian De', 'Heavenly Virtue', 'minor'),
  yuede: star('yuede', '月德', '월덕', 'Yue De', 'Lunar Virtue', 'minor'),
  tiankong: star('tiankong', '天空', '천공', 'Tian Kong', 'Sky Void', 'minor'),
  nianjie: star('nianjie', '年解', '연해', 'Nian Jie', 'Resolver (year)', 'minor'),
  jiesha: star('jiesha', '劫煞', '겁살', 'Jie Sha', 'Robbery Harm', 'minor'),
  dahao: star('dahao', '大耗', '대모', 'Da Hao', 'Great Loss', 'minor'),
  tiancai: star('tiancai', '天才', '천재', 'Tian Cai', 'Sky Talent', 'minor'),
  tianshou: star('tianshou', '天壽', '천수', 'Tian Shou', 'Sky Longevity', 'minor'),
  tianshang: star('tianshang', '天傷', '천상', 'Tian Shang', 'Sky Injury', 'minor'),
  tianshi: star('tianshi', '天使', '천사', 'Tian Shi', 'Sky Envoy', 'minor'),
} as const

export type StarId = keyof typeof STARS
/** Every star id, main stars first. This is the output order inside a palace. */
export const STAR_IDS = Object.freeze(Object.keys(STARS) as StarId[])
export const MAIN_STAR_IDS = Object.freeze(STAR_IDS.filter((id) => STARS[id].group === 'major'))
