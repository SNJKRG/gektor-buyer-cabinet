import type { OrderLine } from './order'
import { shippingTermLimit } from './shipping'

export type SortKey = 'quantity' | 'unitPrice' | 'lineTotal' | 'shipping'
export type SortDirection = 'desc' | 'asc'

export interface LineSort {
  readonly key: SortKey
  readonly direction: SortDirection
}

const SORT_VALUES: Record<SortKey, (line: OrderLine) => number | null> = {
  quantity: (line) => line.quantity,
  unitPrice: (line) => line.unitPriceKopecks,
  lineTotal: (line) => line.lineTotalKopecks,
  shipping: (line) => shippingTermLimit(line.shippingEta),
}

/** Копия строк в порядке столбца; строки без значения всегда в конце, при равенстве остаётся порядок заявки. */
export function sortLines(lines: readonly OrderLine[], sort: LineSort | null): readonly OrderLine[] {
  if (sort === null) return lines
  const valueOf = SORT_VALUES[sort.key]
  const sign = sort.direction === 'asc' ? 1 : -1
  return [...lines].sort((a, b) => {
    const left = valueOf(a)
    const right = valueOf(b)
    if (left === null || right === null) return Number(left === null) - Number(right === null)
    return sign * (left - right)
  })
}

/** Следующая сортировка по нажатию на заголовок: по убыванию, по возрастанию, порядок заявки. */
export function nextSort(current: LineSort | null, key: SortKey): LineSort | null {
  if (current?.key !== key) return { key, direction: 'desc' }
  return current.direction === 'desc' ? { key, direction: 'asc' } : null
}
