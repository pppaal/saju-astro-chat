/** Names of the four rings of twelve. Rules: docs/doctrine/ziwei.md §3. */
import { named } from './named'

export const RINGS = {
  changsheng: {
    name: named('changsheng', '長生十二神', '장생 십이신', 'Chang Sheng', 'Twelve life stages'),
    items: [
      named('changsheng_changsheng', '長生', '장생', 'Chang Sheng', 'Birth'),
      named('changsheng_muyu', '沐浴', '목욕', 'Mu Yu', 'Bathing'),
      named('changsheng_guandai', '冠帶', '관대', 'Guan Dai', 'Coming of Age'),
      named('changsheng_linguan', '臨官', '임관', 'Lin Guan', 'Taking Office'),
      named('changsheng_diwang', '帝旺', '제왕', 'Di Wang', 'Peak'),
      named('changsheng_shuai', '衰', '쇠', 'Shuai', 'Decline'),
      named('changsheng_bing', '病', '병', 'Bing', 'Illness'),
      named('changsheng_si', '死', '사', 'Si', 'Death'),
      named('changsheng_mu', '墓', '묘', 'Mu', 'Tomb'),
      named('changsheng_jue', '絕', '절', 'Jue', 'Severance'),
      named('changsheng_tai', '胎', '태', 'Tai', 'Conception'),
      named('changsheng_yang', '養', '양', 'Yang', 'Nurture'),
    ],
  },
  boshi: {
    name: named('boshi', '博士十二神', '박사 십이신', 'Bo Shi', 'Twelve Scholar stars'),
    items: [
      named('boshi_boshi', '博士', '박사', 'Bo Shi', 'Scholar'),
      named('boshi_lishi', '力士', '역사', 'Li Shi', 'Strongman'),
      named('boshi_qinglong', '青龍', '청룡', 'Qing Long', 'Green Dragon'),
      named('boshi_xiaohao', '小耗', '소모', 'Xiao Hao', 'Small Loss'),
      named('boshi_jiangjun', '將軍', '장군', 'Jiang Jun', 'General'),
      named('boshi_zoushu', '奏書', '주서', 'Zou Shu', 'Petition'),
      named('boshi_feilian', '飛廉', '비렴', 'Fei Lian', 'Flying Scandal'),
      named('boshi_xishen', '喜神', '희신', 'Xi Shen', 'Joy'),
      named('boshi_bingfu', '病符', '병부', 'Bing Fu', 'Illness Tally'),
      named('boshi_dahao', '大耗', '대모', 'Da Hao', 'Great Loss'),
      named('boshi_fubing', '伏兵', '복병', 'Fu Bing', 'Ambush'),
      named('boshi_guanfu', '官府', '관부', 'Guan Fu', 'Magistrate'),
    ],
  },
  suiqian: {
    name: named('suiqian', '歲前十二神', '세전 십이신', 'Sui Qian', 'Twelve stars before the year'),
    items: [
      named('suiqian_suijian', '歲建', '세건', 'Sui Jian', 'Year Ruler'),
      named('suiqian_huiqi', '晦氣', '회기', 'Hui Qi', 'Gloom'),
      named('suiqian_sangmen', '喪門', '상문', 'Sang Men', 'Mourning Gate'),
      named('suiqian_guansuo', '貫索', '관삭', 'Guan Suo', 'Fetters'),
      named('suiqian_guanfu', '官符', '관부', 'Guan Fu', 'Lawsuit Tally'),
      named('suiqian_xiaohao', '小耗', '소모', 'Xiao Hao', 'Small Loss'),
      named('suiqian_dahao', '大耗', '대모', 'Da Hao', 'Great Loss (Year Breaker 歲破)'),
      named('suiqian_longde', '龍德', '용덕', 'Long De', 'Dragon Virtue'),
      named('suiqian_baihu', '白虎', '백호', 'Bai Hu', 'White Tiger'),
      named('suiqian_tiande', '天德', '천덕', 'Tian De', 'Heavenly Virtue'),
      named('suiqian_diaoke', '弔客', '조객', 'Diao Ke', 'Mourner'),
      named('suiqian_bingfu', '病符', '병부', 'Bing Fu', 'Illness Tally'),
    ],
  },
  jiangqian: {
    name: named(
      'jiangqian',
      '將前十二神',
      '장전 십이신',
      'Jiang Qian',
      'Twelve stars before the general'
    ),
    items: [
      named('jiangqian_jiangxing', '將星', '장성', 'Jiang Xing', 'General Star'),
      named('jiangqian_panan', '攀鞍', '반안', 'Pan An', 'Saddle'),
      named('jiangqian_suiyi', '歲驛', '세역', 'Sui Yi', 'Post Horse'),
      named('jiangqian_xishen', '息神', '식신', 'Xi Shen', 'Rest'),
      named('jiangqian_huagai', '華蓋', '화개', 'Hua Gai', 'Canopy'),
      named('jiangqian_jiesha', '劫煞', '겁살', 'Jie Sha', 'Robbery Harm'),
      named('jiangqian_zaisha', '災煞', '재살', 'Zai Sha', 'Disaster Harm'),
      named('jiangqian_tiansha', '天煞', '천살', 'Tian Sha', 'Sky Harm'),
      named('jiangqian_zhibei', '指背', '지배', 'Zhi Bei', 'Backbiting'),
      named('jiangqian_xianchi', '咸池', '함지', 'Xian Chi', 'Peach Blossom Pool'),
      named('jiangqian_yuesha', '月煞', '월살', 'Yue Sha', 'Moon Harm'),
      named('jiangqian_wangshen', '亡神', '망신', 'Wang Shen', 'Lost Spirit'),
    ],
  },
} as const

export type RingId = keyof typeof RINGS
