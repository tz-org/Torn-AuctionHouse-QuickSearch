import { describe, expect, it } from 'vitest'
import {
  formatClock,
  formatDuration,
  formatPrice,
  formatQuality,
  formatSnapshotAge,
  formatStat,
  formatTimeLeft,
  pageOf,
  profileUrl,
  rarityLabel,
  startOffsetOf,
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

describe('跳转偏移', () => {
  it('每 10 条一页，返回页码', () => {
    expect(pageOf(0)).toBe(1)
    expect(pageOf(9)).toBe(1)
    expect(pageOf(10)).toBe(2)
    expect(pageOf(19)).toBe(2)
    expect(pageOf(20)).toBe(3)
  })

  it('返回游戏内 start 偏移', () => {
    expect(startOffsetOf(9)).toBe(0)
    expect(startOffsetOf(10)).toBe(10)
    expect(startOffsetOf(19)).toBe(10)
    expect(startOffsetOf(20)).toBe(20)
  })

  it('空列表按第一页处理', () => {
    expect(pageOf(-1)).toBe(1)
    expect(startOffsetOf(-1)).toBe(0)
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

describe('绝对时刻展示', () => {
  it('按本地时区显示月-日 时:分', () => {
    const ts = Math.floor(new Date(2026, 10, 30, 4, 12).getTime() / 1000)
    expect(formatClock(ts)).toBe('11-30 04:12')
  })
})
