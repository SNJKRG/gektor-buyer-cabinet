import { sumKopecks, type OrderLine } from './order'

const SHIPPING_CONDITION = /\s*после оплаты\s*$/u
const DASHES = /\s*[-‐‑‒–—−]\s*/gu
const SPACES = /\s+/gu

/** Группа позиций с одним указанным сроком отгрузки. term === null — срок пока неизвестен. */
export interface ShippingGroup {
  readonly term: string | null
  readonly lines: readonly OrderLine[]
  readonly pricedKopecks: number
}

/**
 * Приводит срок к ключу группы: «2-3 рабочих дня после оплаты», «2 – 3  рабочих дня» → «2–3 рабочих дня».
 * Результат — текст, а не дата: таблицы не превратят его в число.
 */
export function normalizeShippingTerm(eta: string | null): string | null {
  if (eta === null) return null
  const term = eta.replace(SPACES, ' ').trim().replace(SHIPPING_CONDITION, '').replace(DASHES, '–')
  return term === '' ? null : term
}

/** Группирует строки по сроку в порядке первого появления; неизвестный срок всегда последний. */
export function groupByShippingTerm(lines: readonly OrderLine[]): ShippingGroup[] {
  const byTerm = new Map<string | null, OrderLine[]>()
  for (const line of lines) {
    const term = normalizeShippingTerm(line.shippingEta)
    byTerm.set(term, [...(byTerm.get(term) ?? []), line])
  }
  const unknown = byTerm.get(null)
  byTerm.delete(null)
  if (unknown) byTerm.set(null, unknown)
  return [...byTerm].map(([term, group]) => ({ term, lines: group, pricedKopecks: sumKopecks(group) }))
}

/**
 * Верхняя граница срока: «2-3 рабочих дня после оплаты» → 3; null, если срок неизвестен или без числа.
 * Рассчитано на сроки в одних единицах: недели с днями не сравнивает.
 */
export function shippingTermLimit(eta: string | null): number | null {
  const numbers = eta?.match(/\d+/g)
  return numbers ? Math.max(...numbers.map(Number)) : null
}

/** Самый долгий известный срок («5–7 рабочих дней» дольше «2–3»); null, если сроков нет. */
export function longestShippingTerm(lines: readonly OrderLine[]): string | null {
  return groupByShippingTerm(lines).reduce<string | null>(
    (longest, { term }) =>
      term !== null && (longest === null || (shippingTermLimit(term) ?? 0) > (shippingTermLimit(longest) ?? 0)) ? term : longest,
    null,
  )
}

/** Строки с указанным сроком в исходном порядке. */
export function linesWithShippingTerm(lines: readonly OrderLine[], term: string | null): OrderLine[] {
  return lines.filter((line) => normalizeShippingTerm(line.shippingEta) === term)
}

/** «№1–7», «№8 и №9», «№1–3, №5 и №8»: подряд идущие номера от трёх сворачиваются в диапазон. */
export function formatLineNumbers(ids: readonly number[]): string {
  const runs: number[][] = []
  for (const id of ids) {
    const run = runs.at(-1)
    if (run && run.at(-1) === id - 1) run.push(id)
    else runs.push([id])
  }
  const parts = runs.flatMap((run) =>
    run.length >= 3 ? [`№${run[0]}–${run.at(-1)}`] : run.map((id) => `№${id}`),
  )
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} и ${parts.at(-1)}` : (parts[0] ?? '')
}
