import { describe, expect, it } from 'vitest'
import {
  formatDuration,
  formatModelBaseline,
  formatPanelPercentile,
  formatPrice,
  formatQuality,
  formatReferencePrice,
  formatReferenceRange,
  formatSnapshotAge,
  formatStat,
  formatTimeLeft,
  formatTimeOfDay,
  formatTtk,
  formatTtkDelta,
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

describe('参考价展示', () => {
  it('中位值四舍五入到整数，带千位分隔符，不缩写', () => {
    expect(formatReferencePrice(151_367_581.4)).toBe('151,367,581')
    expect(formatReferencePrice(151_367_581.6)).toBe('151,367,582')
    expect(formatReferencePrice(999)).toBe('999')
  })

  it('区间两端都是完整数字，用 en dash 连接', () => {
    expect(formatReferenceRange(137_207_919, 165_017_803)).toBe('137,207,919 – 165,017,803')
  })
})

describe('强度展示', () => {
  it('面板分位保留一位小数，去掉尾零', () => {
    expect(formatPanelPercentile(0.973)).toBe('P97.3')
    expect(formatPanelPercentile(0.29)).toBe('P29')
    expect(formatPanelPercentile(0.294)).toBe('P29.4')
    expect(formatPanelPercentile(0)).toBe('P0')
    expect(formatPanelPercentile(1)).toBe('P100')
  })

  it('标准口径 TTK 保留两位小数', () => {
    expect(formatTtk(38.126)).toBe('38.13')
    expect(formatTtk(38)).toBe('38.00')
  })

  it('TTK 降幅：负值用 U+2212，一位小数去尾零', () => {
    expect(formatTtkDelta(-0.32)).toBe('−32%')
    expect(formatTtkDelta(-0.325)).toBe('−32.5%')
    expect(formatTtkDelta(0.05)).toBe('+5%')
    expect(formatTtkDelta(0)).toBe('0%')
    expect(formatTtkDelta(-0.0004)).toBe('0%')
  })

  it('TTK 降幅：极小值四舍五入到 0，不再带符号', () => {
    expect(formatTtkDelta(0.0004)).toBe('0%')
    expect(formatTtkDelta(-1e-9)).toBe('0%')
    expect(formatTtkDelta(1e-9)).toBe('0%')
    expect(formatTtkDelta(-0.0051)).toBe('−0.5%')
    expect(formatTtkDelta(0.0051)).toBe('+0.5%')
  })

  it('TTK 降幅：极端量级不截断，符号与量级都存在', () => {
    expect(formatTtkDelta(-1)).toBe('−100%')
    expect(formatTtkDelta(2)).toBe('+200%')
  })

  it('面板分位：极小值显示为 P0，不出现 P0.0', () => {
    expect(formatPanelPercentile(0.0001)).toBe('P0')
    expect(formatPanelPercentile(0.9999)).toBe('P100')
  })

  it('标准口径 TTK：小数位不足时补零，不四舍五入成整数', () => {
    expect(formatTtk(9.5)).toBe('9.50')
    expect(formatTtk(0)).toBe('0.00')
  })
})

describe('模型基线', () => {
  it('原样返回基线日期', () => {
    expect(formatModelBaseline('2026-11-18')).toBe('2026-11-18')
  })
})
