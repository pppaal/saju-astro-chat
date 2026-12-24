/**
 * Pillar Lookup Tests
 *
 * Tests for 60 Jiazi (60갑자) lookup module
 */

import { SIXTY_PILLARS } from '@/lib/saju/pillarLookup'

describe('SIXTY_PILLARS constant', () => {
  it('has exactly 60 pillars', () => {
    expect(SIXTY_PILLARS).toHaveLength(60)
  })

  it('starts with 甲子 (Jiazi)', () => {
    expect(SIXTY_PILLARS[0]).toBe('甲子')
  })

  it('ends with 癸亥 (Guihai)', () => {
    expect(SIXTY_PILLARS[59]).toBe('癸亥')
  })

  it('has no duplicates', () => {
    const uniquePillars = new Set(SIXTY_PILLARS)
    expect(uniquePillars.size).toBe(60)
  })

  describe('first decade (1-10)', () => {
    it('contains 甲子 through 癸酉', () => {
      const firstDecade = SIXTY_PILLARS.slice(0, 10)
      expect(firstDecade[0]).toBe('甲子')
      expect(firstDecade[1]).toBe('乙丑')
      expect(firstDecade[2]).toBe('丙寅')
      expect(firstDecade[3]).toBe('丁卯')
      expect(firstDecade[4]).toBe('戊辰')
      expect(firstDecade[5]).toBe('己巳')
      expect(firstDecade[6]).toBe('庚午')
      expect(firstDecade[7]).toBe('辛未')
      expect(firstDecade[8]).toBe('壬申')
      expect(firstDecade[9]).toBe('癸酉')
    })
  })

  describe('last decade (51-60)', () => {
    it('contains 甲寅 through 癸亥', () => {
      const lastDecade = SIXTY_PILLARS.slice(50, 60)
      expect(lastDecade[0]).toBe('甲寅')
      expect(lastDecade[9]).toBe('癸亥')
    })
  })

  it('all pillars have 2 characters (stem + branch)', () => {
    for (const pillar of SIXTY_PILLARS) {
      expect(pillar).toHaveLength(2)
    }
  })
})

describe('Pillar structure', () => {
  const stems = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸']
  const branches = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥']

  it('all pillars start with valid stem', () => {
    for (const pillar of SIXTY_PILLARS) {
      const stem = pillar[0]
      expect(stems).toContain(stem)
    }
  })

  it('all pillars end with valid branch', () => {
    for (const pillar of SIXTY_PILLARS) {
      const branch = pillar[1]
      expect(branches).toContain(branch)
    }
  })

  it('stems cycle every 10 pillars', () => {
    for (let i = 0; i < 60; i++) {
      const stem = SIXTY_PILLARS[i][0]
      expect(stem).toBe(stems[i % 10])
    }
  })

  it('branches cycle every 12 pillars', () => {
    for (let i = 0; i < 60; i++) {
      const branch = SIXTY_PILLARS[i][1]
      expect(branch).toBe(branches[i % 12])
    }
  })
})

describe('Stem Korean mapping', () => {
  const stemKorean: Record<string, string> = {
    甲: '갑',
    乙: '을',
    丙: '병',
    丁: '정',
    戊: '무',
    己: '기',
    庚: '경',
    辛: '신',
    壬: '임',
    癸: '계',
  }

  it('has 10 stem mappings', () => {
    expect(Object.keys(stemKorean)).toHaveLength(10)
  })

  it('甲 is 갑', () => {
    expect(stemKorean['甲']).toBe('갑')
  })

  it('乙 is 을', () => {
    expect(stemKorean['乙']).toBe('을')
  })

  it('丙 is 병', () => {
    expect(stemKorean['丙']).toBe('병')
  })

  it('癸 is 계', () => {
    expect(stemKorean['癸']).toBe('계')
  })
})

describe('Branch Korean mapping', () => {
  const branchKorean: Record<string, string> = {
    子: '자',
    丑: '축',
    寅: '인',
    卯: '묘',
    辰: '진',
    巳: '사',
    午: '오',
    未: '미',
    申: '신',
    酉: '유',
    戌: '술',
    亥: '해',
  }

  it('has 12 branch mappings', () => {
    expect(Object.keys(branchKorean)).toHaveLength(12)
  })

  it('子 is 자 (rat)', () => {
    expect(branchKorean['子']).toBe('자')
  })

  it('丑 is 축 (ox)', () => {
    expect(branchKorean['丑']).toBe('축')
  })

  it('寅 is 인 (tiger)', () => {
    expect(branchKorean['寅']).toBe('인')
  })

  it('亥 is 해 (pig)', () => {
    expect(branchKorean['亥']).toBe('해')
  })
})

describe('Naeum (납음오행) patterns', () => {
  // 납음오행 - pairs of pillars share the same naeum
  const naeumPairs: Record<string, [string, string]> = {
    '해중금(海中金)': ['甲子', '乙丑'],
    '노중화(爐中火)': ['丙寅', '丁卯'],
    '대림목(大林木)': ['戊辰', '己巳'],
    '노방토(路傍土)': ['庚午', '辛未'],
    '검봉금(劍鋒金)': ['壬申', '癸酉'],
  }

  it('甲子 and 乙丑 share 해중금 naeum', () => {
    expect(naeumPairs['해중금(海中金)']).toContain('甲子')
    expect(naeumPairs['해중금(海中金)']).toContain('乙丑')
  })

  it('丙寅 and 丁卯 share 노중화 naeum', () => {
    expect(naeumPairs['노중화(爐中火)']).toContain('丙寅')
    expect(naeumPairs['노중화(爐中火)']).toContain('丁卯')
  })

  it('naeum pairs are consecutive pillars', () => {
    for (const [pillar1, pillar2] of Object.values(naeumPairs)) {
      const idx1 = SIXTY_PILLARS.indexOf(pillar1)
      const idx2 = SIXTY_PILLARS.indexOf(pillar2)
      expect(idx2 - idx1).toBe(1)
    }
  })
})

describe('60 Jiazi cycle mathematics', () => {
  it('60 is LCM of 10 (stems) and 12 (branches)', () => {
    // LCM(10, 12) = 60
    const lcm = (10 * 12) / gcd(10, 12)
    expect(lcm).toBe(60)
  })

  it('each stem appears 6 times in 60 pillars', () => {
    const stems = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸']
    for (const stem of stems) {
      const count = SIXTY_PILLARS.filter((p) => p[0] === stem).length
      expect(count).toBe(6)
    }
  })

  it('each branch appears 5 times in 60 pillars', () => {
    const branches = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥']
    for (const branch of branches) {
      const count = SIXTY_PILLARS.filter((p) => p[1] === branch).length
      expect(count).toBe(5)
    }
  })
})

// Helper function for GCD
function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b)
}
