import { describe, expect, it } from 'vitest'
import {
  formatDuration,
  formatPrice,
  formatQuality,
  formatReferenceRange,
  formatSnapshotAge,
  formatStat,
  formatTimeLeft,
  formatTimeOfDay,
  formatValuationWarning,
  profileUrl,
  rarityLabel,
} from './format'

describe('price 展示', () => {
  it('带千位分隔符，不缩写', () => {
    expect(formatPrice(27_000_001)).toBe('27,000,001')
    expect(formatPrice(1_000)).toBe('1,000')
    expect(formatPrice(999)).toBe('999')
  })

  it('无出价显示 0', () => {
    expect(formatPrice(0)).toBe('0')
  })

  it('超过 int32 不截断、不用科学计数法', () => {
    expect(formatPrice(5_450_000_001)).toBe('5,450,000,001')
  })
})

describe('参考价区间展示', () => {
  it('用 en-dash 连接两个完整千位分隔数字，不做缩写', () => {
    expect(formatReferenceRange(120_000_000, 180_000_000)).toBe('120,000,000–180,000,000')
    expect(formatReferenceRange(950_000, 1_450_000)).toBe('950,000–1,450,000')
  })

  it('浮点分位四舍五入为整数后再格式化', () => {
    expect(formatReferenceRange(120_000_000.4, 180_000_000.6)).toBe('120,000,000–180,000,001')
  })

  it('超过 int32 不截断、不用科学计数法', () => {
    expect(formatReferenceRange(3_200_000_000, 6_500_000_001)).toBe('3,200,000,000–6,500,000,001')
  })
})

describe('参考价告警提示', () => {
  it('普通档位且无模型告警时返回 null', () => {
    expect(formatValuationWarning({ primaryTier: 'Yellow', warnings: [] }, 1)).toBeNull()
    expect(formatValuationWarning({ primaryTier: 'Orange', warnings: [] }, 2)).toBeNull()
    expect(formatValuationWarning({ primaryTier: 'Red', warnings: [] }, 1)).toBeNull()
    expect(formatValuationWarning({ primaryTier: null, warnings: [] }, 0)).toBeNull()
  })

  it('有模型 warnings 时透出告警文案', () => {
    const msg = 'M-15A4 极深水区(u<-0.40)存在市场天花板，模型中位价可能偏高约 1.5~2 倍'
    expect(formatValuationWarning({ primaryTier: 'Red', warnings: [msg] }, 1)).toBe(msg)
  })

  it('Red 双 bonus 分档返回高不确定性提示', () => {
    const warning = formatValuationWarning({ primaryTier: 'Red', warnings: [] }, 2)
    expect(warning).not.toBeNull()
    expect(warning).toContain('Red')
    expect(warning).toContain('bonus')
  })

  it('同时命中模型 warnings 与 Red 双 bonus 时合并展示', () => {
    const msg = 'M-15A4 极深水区(u<-0.40)存在市场天花板，模型中位价可能偏高约 1.5~2 倍'
    const warning = formatValuationWarning({ primaryTier: 'Red', warnings: [msg] }, 2)
    expect(warning).toContain(msg)
    expect(warning).toContain('Red')
    expect(warning).toContain('；')
  })
})

describe('quality 展示', () => {
  it('最多两位小数，去掉无意义的尾零', () => {
    expect(formatQuality(95.52)).toBe('95.52%')
    expect(formatQuality(88.4)).toBe('88.4%')
    expect(formatQuality(100)).toBe('100%')
  })

  it('超过 100% 正常显示', () => {
    expect(formatQuality(299.57)).toBe('299.57%')
  })

  it('缺失显示占位符', () => {
    expect(formatQuality(null)).toBe('—')
  })
})

describe('剩余时间展示', () => {
  it('按量级选择单位', () => {
    expect(formatDuration(45)).toBe('45秒')
    expect(formatDuration(90)).toBe('1分 30秒')
    expect(formatDuration(60)).toBe('1分')
    expect(formatDuration(3600)).toBe('1小时')
    expect(formatDuration(3660)).toBe('1小时 01分')
    expect(formatDuration(9209)).toBe('2小时 33分')
  })

  it('超过一天用天数 + 时分', () => {
    expect(formatDuration(90_000)).toBe('1天 01:00')
  })

  it('到点或过点即已结束', () => {
    expect(formatTimeLeft(1000, 1000)).toBe('已结束')
    expect(formatTimeLeft(1000, 1001)).toBe('已结束')
    expect(formatTimeLeft(1045, 1000)).toBe('45秒')
  })
})

describe('数据年龄展示', () => {
  it('一分钟内为「刚刚」，之后按时/分递进', () => {
    expect(formatSnapshotAge(1000, 1000)).toBe('刚刚')
    expect(formatSnapshotAge(1000 + 59, 1000)).toBe('刚刚')
    expect(formatSnapshotAge(1000 + 60, 1000)).toBe('1 分钟前')
    expect(formatSnapshotAge(1000 + 3600 + 120, 1000)).toBe('1 小时 2 分前')
    expect(formatSnapshotAge(1000 + 86400 * 2, 1000)).toBe('2 天前')
  })
})

describe('damage / accuracy / armor 展示', () => {
  it('最多两位小数，去掉无意义的尾零', () => {
    expect(formatStat(40.81)).toBe('40.81')
    expect(formatStat(44.8)).toBe('44.8')
    expect(formatStat(100)).toBe('100')
  })

  it('该装备没有这项数值时显示占位符', () => {
    expect(formatStat(null)).toBe('—')
  })
})

describe('玩家主页链接', () => {
  it('按 XID 构造 Torn 个人主页', () => {
    expect(profileUrl(2776069)).toBe('https://www.torn.com/profiles.php?XID=2776069')
  })
})

describe('rarity 展示', () => {
  it('null 显示为「无」，其余保留英文', () => {
    expect(rarityLabel(null)).toBe('无')
    expect(rarityLabel('yellow')).toBe('yellow')
    expect(rarityLabel('red')).toBe('red')
  })
})

describe('页头短时刻展示', () => {
  it('只显示 时:分', () => {
    const ts = Math.floor(new Date(2026, 10, 30, 4, 12).getTime() / 1000)
    expect(formatTimeOfDay(ts)).toBe('04:12')
  })
})
