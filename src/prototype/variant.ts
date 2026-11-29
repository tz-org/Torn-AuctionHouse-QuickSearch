// PROTOTYPE 变体标识与查询串同步。C（主从分栏）已弃用，只留 A / B 两套结构。
export type VariantId = 'a' | 'b'

export interface VariantMeta {
  id: VariantId
  letter: string
  name: string
  note: string
}

export const VARIANTS: VariantMeta[] = [
  { id: 'a', letter: 'A', name: '高密度表格', note: '顶部筛选条 + 全宽表格，一屏最多条目' },
  { id: 'b', letter: 'B', name: '侧栏 + 卡片', note: '常驻筛选侧栏 + 卡片网格，便于浏览' },
]

export function parseVariant(raw: string | null): VariantId {
  const value = new URLSearchParams(raw ?? '').get('variant')?.toLowerCase()
  return value === 'b' ? 'b' : 'a'
}

export function variantOf(id: VariantId): VariantMeta {
  return VARIANTS.find((v) => v.id === id) ?? VARIANTS[0]
}
