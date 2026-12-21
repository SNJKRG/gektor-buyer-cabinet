import type { OrderLine } from '../domain/order'
import { normalizeShippingTerm } from '../domain/shipping'
import { LINE_STATUS_LABELS } from './copy'
import { KOPECKS_IN_RUBLE } from './format'

const FORMULA_START = /^[=+\-@\t\r]/u
const CELL_BREAKS = /[\t\r\n]+/gu

export const TSV_HEADER = [
  '№',
  'Запрос покупателя',
  'Предложение поставщика',
  'Артикул',
  'Количество',
  'Ед.',
  'Цена за ед. (руб.)',
  'Сумма (руб.)',
  'Отгрузка после оплаты',
  'Статус',
] as const

/** Текстовая ячейка: без табуляций и переносов, без запуска формулы при вставке. */
function textCell(value: string | null): string {
  if (value === null) return ''
  const flat = value.replace(CELL_BREAKS, ' ').trim()
  return FORMULA_START.test(flat) ? `'${flat}` : flat
}

/** 203800 → «2038,00»: число в русской локали, без знака валюты и разделителей тысяч. */
function moneyCell(kopecks: number | null): string {
  if (kopecks === null) return ''
  const rubles = Math.trunc(kopecks / KOPECKS_IN_RUBLE)
  const rest = String(kopecks % KOPECKS_IN_RUBLE).padStart(2, '0')
  return `${rubles},${rest}`
}

/** TSV для вставки в Excel или Google Таблицы: заголовок и по строке на позицию в том же порядке. */
export function buildLinesTsv(lines: readonly OrderLine[]): string {
  const rows = lines.map((line) => [
    String(line.id),
    textCell(line.clientName),
    textCell(line.supplierName),
    textCell(line.supplierSku),
    String(line.quantity),
    textCell(line.unit),
    moneyCell(line.unitPriceKopecks),
    moneyCell(line.lineTotalKopecks),
    textCell(normalizeShippingTerm(line.shippingEta)),
    LINE_STATUS_LABELS[line.status],
  ])
  return [TSV_HEADER, ...rows].map((row) => row.join('\t')).join('\r\n')
}
