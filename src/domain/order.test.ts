import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import rawOrder from '../data/order.json'
import { amountCopy, statusCopy, visibleLines, type LineFilter } from '../ui/copy'
import { formatQuantity, formatRub, formatShippingTerm, plural, splitNameParams } from '../ui/format'
import { OrderDataError, parseOrder, sumKopecks } from './order'
import { buildSnapshot, linesOutsideInvoice, SCENARIOS, snapshotTotals } from './scenarios'
import { nextSort, sortLines, type SortDirection, type SortKey } from './sorting'

const NBSP = '\u00A0'

function readCsvRows(): Record<string, string>[] {
  const text = readFileSync(new URL('../data/positions.csv', import.meta.url), 'utf8').replace(/^\uFEFF/, '')
  const [header = '', ...lines] = text.trim().split(/\r?\n/)
  const parseLine = (line: string): string[] =>
    [...line.matchAll(/(?:^|,)("(?:[^"]|"")*"|[^,]*)/g)].map((m) => (m[1] ?? '').replace(/^"|"$/g, '').replace(/""/g, '"'))
  const keys = parseLine(header)
  return lines.map((line) => Object.fromEntries(parseLine(line).map((value, i) => [keys[i] ?? '', value])))
}

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    Object.values(value).forEach(deepFreeze)
    Object.freeze(value)
  }
  return value
}

describe('исходная заявка', () => {
  const order = parseOrder(rawOrder)

  it('совпадает с positions.csv по каждой строке', () => {
    const csv = readCsvRows()
    expect(csv).toHaveLength(order.items.length)
    order.items.forEach((line, i) => {
      const row = csv[i]!
      const nullable = (v: string): string | null => (v === '' ? null : v)
      const nullableNumber = (v: string): number | null => (v === '' ? null : Number(v))
      expect(Number(row.id)).toBe(line.id)
      expect(row.clientName).toBe(line.clientName)
      expect(nullable(row.supplierName!)).toBe(line.supplierName)
      expect(nullable(row.supplierSku!)).toBe(line.supplierSku)
      expect(Number(row.quantity)).toBe(line.quantity)
      expect(row.unit).toBe(line.unit)
      expect(nullableNumber(row.unitPriceKopecks!)).toBe(line.unitPriceKopecks)
      expect(nullableNumber(row.lineTotalKopecks!)).toBe(line.lineTotalKopecks)
      expect(nullable(row.shippingEta!)).toBe(line.shippingEta)
      expect(row.status).toBe(line.status)
    })
  })

  it.each<[SortKey, SortDirection, number[]]>([
    ['lineTotal', 'desc', [8, 2, 9, 1, 5, 3, 4, 6, 7, 10]],
    ['lineTotal', 'asc', [7, 6, 4, 3, 5, 1, 9, 2, 8, 10]],
    ['unitPrice', 'desc', [9, 8, 1, 5, 2, 4, 3, 6, 7, 10]],
    ['quantity', 'desc', [2, 6, 3, 4, 8, 1, 7, 5, 10, 9]],
    ['shipping', 'asc', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]],
    ['shipping', 'desc', [8, 9, 1, 2, 3, 4, 5, 6, 7, 10]],
  ])('сортировка %s %s: строки без значения внизу, равные в порядке заявки', (key, direction, expected) => {
    expect(sortLines(deepFreeze([...order.items]), { key, direction }).map((line) => line.id)).toEqual(expected)
  })

  it('нажатия на заголовок: убывание, возрастание, порядок заявки; другой столбец начинает заново', () => {
    const first = nextSort(null, 'quantity')
    const second = nextSort(first, 'quantity')
    expect(first).toEqual({ key: 'quantity', direction: 'desc' })
    expect(second).toEqual({ key: 'quantity', direction: 'asc' })
    expect(nextSort(second, 'quantity')).toBeNull()
    expect(nextSort(second, 'unitPrice')).toEqual({ key: 'unitPrice', direction: 'desc' })
  })

  it('итог 9 строк равен 13 178 600 копеек', () => {
    expect(sumKopecks(order.items)).toBe(13_178_600)
    expect(order.totalKopecks).toBe(13_178_600)
    expect(formatRub(order.totalKopecks)).toBe(`131${NBSP}786${NBSP}₽`)
  })

  it('строки 1, 8 и 9 посчитаны верно', () => {
    const byId = (id: number) => order.items.find((line) => line.id === id)!
    expect(byId(1).lineTotalKopecks).toBe(8 * 203_800)
    expect(byId(8).lineTotalKopecks).toBe(10 * 487_000)
    expect(byId(9).lineTotalKopecks).toBe(2 * 862_100)
  })

  it('у позиции №10 нет цены, а не нулевая цена', () => {
    const pending = order.items.find((line) => line.id === 10)!
    expect(pending.status).toBe('pending')
    expect(pending.unitPriceKopecks).toBeNull()
    expect(pending.lineTotalKopecks).toBeNull()
    expect(pending.quantity).toBe(4)
  })

  it('ИНН и КПП остаются строками с ведущими нулями', () => {
    expect(order.payer.inn).toBe('0000000000')
    expect(order.payer.kpp).toBe('000000000')
  })

  it('отклоняет строку, где сумма не равна цене × количество', () => {
    const broken = structuredClone(rawOrder)
    broken.items[0]!.lineTotalKopecks = 1
    expect(() => parseOrder(broken)).toThrow(OrderDataError)
  })

  it('отклоняет нулевую цену вместо отсутствующей у позиции в подборе', () => {
    const broken = structuredClone(rawOrder) as { items: { unitPriceKopecks: number | null }[] }
    broken.items[9]!.unitPriceKopecks = 0
    expect(() => parseOrder(broken)).toThrow(OrderDataError)
  })
})

describe('демо-сценарии', () => {
  const order = deepFreeze(parseOrder(structuredClone(rawOrder)))
  const original = JSON.stringify(order)

  it('строятся без изменения исходной заявки в любом порядке', () => {
    const ids = SCENARIOS.map((s) => s.id)
    for (const id of [...ids, ...ids.reverse()]) buildSnapshot(order, id)
    expect(JSON.stringify(order)).toBe(original)
  })

  it('«Заявка получена»: 10 строк, цен и счёта нет', () => {
    const snapshot = buildSnapshot(order, 'received')
    expect(snapshot.lines).toHaveLength(10)
    expect(snapshotTotals(snapshot).pricedCount).toBe(0)
    expect(snapshot.invoice.kind).toBe('none')
  })

  it('«Идёт подбор»: сумма по первым четырём строкам, счёта нет', () => {
    const snapshot = buildSnapshot(order, 'matching')
    expect(snapshotTotals(snapshot)).toEqual({ pricedCount: 4, totalCount: 10, totalKopecks: 5_473_400 })
    expect(snapshot.invoice.kind).toBe('none')
  })

  it('«Часть предложения готова» — исходный JSON и счёт на 9 позиций', () => {
    const snapshot = buildSnapshot(order, 'partial')
    expect(snapshot.lines).toBe(order.items)
    expect(snapshot.invoice).toMatchObject({ kind: 'issued', totalKopecks: 13_178_600, lineIds: [1, 2, 3, 4, 5, 6, 7, 8, 9], paymentStatus: 'unpaid' })
    expect(linesOutsideInvoice(snapshot).map((line) => line.id)).toEqual([10])
  })

  it('«Готово к проверке»: вымышленная №10 помечена, итог пересчитан, счёт на 9 позиций остаётся без №10', () => {
    const snapshot = buildSnapshot(order, 'review')
    const line10 = snapshot.lines.find((line) => line.id === 10)!
    expect(line10).toMatchObject({ status: 'proposed', isFictional: true, quantity: 4, lineTotalKopecks: 4 * 164_000 })
    expect(snapshot.lines.filter((line) => line.isFictional)).toHaveLength(1)
    expect(snapshotTotals(snapshot).totalKopecks).toBe(13_178_600 + 656_000)
    expect(snapshot.invoice).toMatchObject({ kind: 'issued', totalKopecks: 13_178_600, lineIds: [1, 2, 3, 4, 5, 6, 7, 8, 9] })
    expect(linesOutsideInvoice(snapshot).map((line) => line.id)).toEqual([10])
  })
})

describe('регрессия по замечаниям проверки', () => {
  const order = deepFreeze(parseOrder(structuredClone(rawOrder)))

  it('«Счёт оплачен»: оплата не двигает этап, состав и сумма счёта те же', () => {
    const paid = buildSnapshot(order, 'paid')
    const partial = buildSnapshot(order, 'partial')
    expect(paid.step).toBe('matching')
    expect(paid.lines).toBe(order.items)
    expect(paid.invoice).toMatchObject({ kind: 'issued', paymentStatus: 'paid', totalKopecks: 13_178_600 })
    expect(partial.invoice).toMatchObject({ paymentStatus: 'unpaid' })
    expect(linesOutsideInvoice(paid).map((line) => line.id)).toEqual([10])
  })

  it('фильтр меняет только видимые строки: итог и счёт остаются по всей заявке', () => {
    const filters: LineFilter[] = ['all', 'matched', 'pending', { term: '5–7 рабочих дней' }, { term: null }]
    const expected = [[1, 2, 3, 4, 5, 6, 7, 8, 9, 10], [1, 2, 3, 4, 5, 6, 7, 8, 9], [10], [8, 9], [10]]
    for (const id of SCENARIOS.map((s) => s.id)) {
      const snapshot = buildSnapshot(order, id)
      const before = { amount: amountCopy(snapshot), totals: snapshotTotals(snapshot) }
      for (const filter of filters) visibleLines(snapshot.lines, filter)
      expect({ amount: amountCopy(snapshot), totals: snapshotTotals(snapshot) }).toEqual(before)
    }
    const partial = buildSnapshot(order, 'partial')
    expect(filters.map((filter) => visibleLines(partial.lines, filter).map((line) => line.id))).toEqual(expected)
    expect(amountCopy(partial)?.kopecks).toBe(13_178_600)
    expect(visibleLines(partial.lines, 'all')).toBe(order.items)
  })

  it('круг по сценариям вперёд и назад возвращает исходный JSON без старых сумм', () => {
    const ids = SCENARIOS.map((s) => s.id)
    let last = buildSnapshot(order, 'partial')
    for (const id of [...ids, ...[...ids].reverse(), 'partial' as const]) last = buildSnapshot(order, id)
    expect(last.lines).toEqual(parseOrder(rawOrder).items)
    expect(snapshotTotals(last).totalKopecks).toBe(13_178_600)
    expect(last.lines.some((line) => line.isFictional)).toBe(false)
  })

  it('без цен нет нулевого итога и долга', () => {
    const received = buildSnapshot(order, 'received')
    expect(amountCopy(received)).toBeNull()
    expect(received.lines.every((line) => line.unitPriceKopecks === null && line.lineTotalKopecks === null)).toBe(true)
  })

  it('на шаге проверки ответ покупателя снимает требование действия', () => {
    const review = buildSnapshot(order, 'review')
    expect(review.buyerActionRequired).toBe(true)
    expect(statusCopy(review).text).toContain('ответьте')
    expect(statusCopy(review, 'fits').text).toBe('Вы ответили, что вариант по позиции №10 подходит. Пока от вас ничего не требуется.')
    expect(statusCopy(review, 'replace').text).toContain('замену по позиции №10')
  })
})

describe('форматирование', () => {
  it('не теряет копейки', () => {
    expect(formatRub(12_345)).toBe(`123,45${NBSP}₽`)
    expect(formatRub(203_800)).toBe(`2${NBSP}038${NBSP}₽`)
  })

  it('держит количество и срок неразрывными', () => {
    expect(formatQuantity(8, 'шт.')).toBe(`8${NBSP}шт.`)
    expect(formatShippingTerm('2-3 рабочих дня после оплаты')).toBe(`2–\u20603${NBSP}рабочих${NBSP}дня`)
  })

  it('склоняет «позиция»', () => {
    const forms = ['позицию', 'позиции', 'позиций'] as const
    expect([1, 4, 9, 21].map((n) => plural(n, forms))).toEqual(['позицию', 'позиции', 'позиций', 'позицию'])
  })

  it('выделяет размеры, углы и длины в названиях', () => {
    const params = (name: string) => splitNameParams(name).filter((p) => p.isParam).map((p) => p.text)
    expect(params('Труба ПВХ Sinikon DN110×3,2 SN4, 3000 мм')).toEqual(['DN110×3,2', 'SN4', `3000${NBSP}мм`])
    expect(params('Труба НПВХ для наружной канализации SN4 Ду110, 3 м')).toEqual(['SN4', 'Ду110', `3${NBSP}м`])
    expect(params('Тройник DN160/110 45°')).toEqual(['DN160/110', '45°'])
    expect(params('Муфта ПВХ соединительная для наружной канализации DN110')).toEqual(['DN110'])
  })
})
