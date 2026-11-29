// PROTOTYPE 变体标识与查询串同步。
export type VariantId = 'a' | 'b' | 'c'

export interface VariantMeta {
  id: VariantId
  letter: string
  name: string
  note: string
}

export const VARIANTS: VariantMeta[] = [
  { id: 'a', letter: 'A', name: '高密度表格', note: '顶部筛选条 + 全宽表格，一屏最多条目' },
  { id: 'b', letter: 'B', name: '侧栏 + 卡片', note: '常驻筛选侧栏 + 卡片网格，便于浏览' },
  { id: 'c', letter: 'C', name: '主从分栏', note: '漏斗筛选 + 紧凑列表 + 详情面板' },
]

export function parseVariant(raw: string | null): VariantId {
  const value = new URLSearchParams(raw ?? '').get('variant')?.toLowerCase()
  return value === 'b' || value === 'c' || value === 'a' ? value : 'a'
}

export function variantOf(id: VariantId): VariantMeta {
  return VARIANTS.find((v) => v.id === id) ?? VARIANTS[0]
}
