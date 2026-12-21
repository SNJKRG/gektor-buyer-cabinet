import { normalizeShippingTerm } from '../domain/shipping'

const NBSP = '\u00A0'
const WORD_JOINER = '\u2060'
export const KOPECKS_IN_RUBLE = 100

const rubWhole = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 })
const rubWithKopecks = new Intl.NumberFormat('ru-RU', {
  style: 'currency',
  currency: 'RUB',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})
const pluralRules = new Intl.PluralRules('ru-RU')

/** Форматирует копейки в рубли ru-RU; копейки показываются, только если они есть. */
export function formatRub(kopecks: number): string {
  const formatter = kopecks % KOPECKS_IN_RUBLE === 0 ? rubWhole : rubWithKopecks
  return formatter.format(kopecks / KOPECKS_IN_RUBLE)
}

/** «8 шт.» с неразрывным пробелом. */
export function formatQuantity(quantity: number, unit: string): string {
  return `${quantity}${NBSP}${unit}`
}

/**
 * Выбирает форму слова по числу.
 *
 * @param forms формы для 1, 2–4 и 5+ (например «позицию», «позиции», «позиций»)
 */
export function plural(count: number, forms: readonly [one: string, few: string, many: string]): string {
  const rule = pluralRules.select(count)
  if (rule === 'one') return forms[0]
  if (rule === 'few') return forms[1]
  return forms[2]
}

/** «2-3 рабочих дня после оплаты» → «2–3 рабочих дня» без точек переноса; условие «после оплаты» пишется рядом. */
export function formatShippingTerm(eta: string): string {
  const term = normalizeShippingTerm(eta) ?? ''
  return term.replace(/(\d)–(\d)/g, `$1–${WORD_JOINER}$2`).replaceAll(' ', NBSP)
}

/** Угол не отрывается от размера при переносе: «DN110, 45°» остаётся на одной строке. */
export function keepAngle(name: string): string {
  return name.replace(/ (?=\d+°)/g, NBSP)
}

/** Фрагмент названия; isParam — размер, угол, длина или класс жёсткости. */
export interface NamePart {
  readonly text: string
  readonly isParam: boolean
}

const PARAM_PATTERN = /(?:DN|Ду)\s?\d+(?:\/\d+)?(?:×\d+(?:,\d+)?)?|\d+°|\d+(?:,\d+)?\s?(?:мм|м)(?![а-яё])|SN\d+/giu

/** Делит название на текст и технические параметры, чтобы их можно было выделить набором. */
export function splitNameParams(source: string): NamePart[] {
  const name = keepAngle(source)
  const parts: NamePart[] = []
  let cursor = 0
  for (const match of name.matchAll(PARAM_PATTERN)) {
    const start = match.index
    if (start > cursor) parts.push({ text: name.slice(cursor, start), isParam: false })
    parts.push({ text: match[0].replace(' ', NBSP), isParam: true })
    cursor = start + match[0].length
  }
  if (cursor < name.length) parts.push({ text: name.slice(cursor), isParam: false })
  return parts
}
