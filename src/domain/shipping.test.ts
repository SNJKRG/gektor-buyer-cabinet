import { describe, expect, it } from 'vitest'
import rawOrder from '../data/order.json'
import { buildLinesTsv, TSV_HEADER } from '../ui/tsv'
import { parseOrder, quantityByUnit, sumKopecks, type OrderLine } from './order'
import { buildSnapshot } from './scenarios'
import { formatLineNumbers, groupByShippingTerm, linesWithShippingTerm, longestShippingTerm, normalizeShippingTerm } from './shipping'

const order = parseOrder(rawOrder)

describe('сроки отгрузки', () => {
  it('сводит разные дефисы и пробелы к одному ключу и не делает из срока дату', () => {
    expect(normalizeShippingTerm('2-3 рабочих дня после оплаты')).toBe('2–3 рабочих дня')
    expect(normalizeShippingTerm(' 2 – 3  рабочих дня ')).toBe('2–3 рабочих дня')
    expect(normalizeShippingTerm('2—3\u00A0рабочих дня после оплаты')).toBe('2–3 рабочих дня')
    expect(normalizeShippingTerm(null)).toBeNull()
    expect(normalizeShippingTerm('   ')).toBeNull()
  })

  it('исходная заявка: 7 / 2 / 1 позиция, суммы в копейках, неизвестный срок последним', () => {
    const groups = groupByShippingTerm(order.items)
    expect(groups.map((g) => [g.term, g.lines.map((l) => l.id), g.pricedKopecks])).toEqual([
      ['2–3 рабочих дня', [1, 2, 3, 4, 5, 6, 7], 6_584_400],
      ['5–7 рабочих дней', [8, 9], 6_594_200],
      [null, [10], 0],
    ])
    expect(groups.reduce((t, g) => t + g.pricedKopecks, 0)).toBe(order.totalKopecks)
  })

  it('оценённая строка без срока сохраняет стоимость в группе «срок уточняется»', () => {
    const [first] = order.items
    const lines: OrderLine[] = [{ ...first!, shippingEta: null }]
    expect(groupByShippingTerm(lines)).toEqual([{ term: null, lines, pricedKopecks: first!.lineTotalKopecks }])
  })

  it('фильтр по сроку сохраняет исходный порядок', () => {
    expect(linesWithShippingTerm(order.items, '5–7 рабочих дней').map((l) => l.id)).toEqual([8, 9])
  })

  it('номера строк сворачиваются в диапазоны', () => {
    expect(formatLineNumbers([1, 2, 3, 4, 5, 6, 7])).toBe('№1–7')
    expect(formatLineNumbers([8, 9])).toBe('№8 и №9')
    expect(formatLineNumbers([10])).toBe('№10')
    expect(formatLineNumbers([1, 2, 3, 5, 8])).toBe('№1–3, №5 и №8')
  })
})

describe('итог по всем позициям', () => {
  it('review: 106 шт., сумма с №10 и самый долгий срок', () => {
    const { lines } = buildSnapshot(order, 'review')
    expect([...quantityByUnit(lines)]).toEqual([['шт.', 106]])
    expect(sumKopecks(lines)).toBe(order.totalKopecks + 656_000)
    expect(longestShippingTerm(lines)).toBe('5–7 рабочих дней')
  })

  it('не складывает разные единицы и сравнивает сроки как числа', () => {
    const [first, second] = order.items
    const lines: OrderLine[] = [
      { ...first!, quantity: 8, shippingEta: '10-12 рабочих дней после оплаты' },
      { ...second!, quantity: 30, unit: 'м', shippingEta: '5-7 рабочих дней после оплаты' },
    ]
    expect([...quantityByUnit(lines)]).toEqual([['шт.', 8], ['м', 30]])
    expect(longestShippingTerm(lines)).toBe('10–12 рабочих дней')
  })

  it('без сроков возвращает null', () => {
    expect(longestShippingTerm(buildSnapshot(order, 'received').lines)).toBeNull()
  })
})

describe('копирование для Excel', () => {
  const parse = (tsv: string) => tsv.split('\r\n').map((row) => row.split('\t'))

  it('все строки: заголовок + 10, сумма столбца сходится, №10 без предложения и цены', () => {
    const rows = parse(buildLinesTsv(order.items))
    expect(rows).toHaveLength(11)
    expect(rows[0]).toEqual([...TSV_HEADER])
    expect(rows.every((row) => row.length === TSV_HEADER.length)).toBe(true)
    expect(rows[1]).toEqual(['1', 'Труба НПВХ для наружной канализации SN4 Ду110, 3 м', 'Труба ПВХ Sinikon DN110×3,2 SN4, 3000 мм', 'DEMO-001', '8', 'шт.', '2038,00', '16304,00', '2–3 рабочих дня', 'Подобрано'])
    expect(rows[10]).toEqual(['10', 'Тройник DN160/110 45°', '', '', '4', 'шт.', '', '', '', 'В подборе'])
    const kopecks = rows.slice(1).reduce((t, row) => t + (row[7] ? Number(row[7].replace(',', '')) : 0), 0)
    expect(kopecks).toBe(order.totalKopecks)
  })

  it('группа 5–7 дней: заголовок + 2 строки', () => {
    const rows = parse(buildLinesTsv(linesWithShippingTerm(order.items, '5–7 рабочих дней')))
    expect(rows.map((row) => row[0])).toEqual(['№', '8', '9'])
    expect(rows.map((row) => row[7])).toEqual(['Сумма (руб.)', '48700,00', '17242,00'])
  })

  it('убирает переносы и табуляцию, защищает от формул, сохраняет копейки', () => {
    const [first] = order.items
    const line: OrderLine = { ...first!, clientName: '=SUM(A1)\tи\nещё', supplierName: '-тест', unitPriceKopecks: 10_005, lineTotalKopecks: 80_040 }
    const [, row] = parse(buildLinesTsv([line]))
    expect(row?.[1]).toBe("'=SUM(A1) и ещё")
    expect(row?.[2]).toBe("'-тест")
    expect(row?.[6]).toBe('100,05')
    expect(row?.[7]).toBe('800,40')
  })

  it('вымышленное предложение по №10 в review попадает в выгрузку со статусом «На проверке»', () => {
    const rows = parse(buildLinesTsv(buildSnapshot(order, 'review').lines))
    expect(rows[10]?.slice(3)).toEqual(['DEMO-010', '4', 'шт.', '1640,00', '6560,00', '5–7 рабочих дней', 'На проверке'])
  })
})
