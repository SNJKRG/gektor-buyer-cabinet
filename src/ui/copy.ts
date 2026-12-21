import type { LineStatus, OrderLine } from '../domain/order'
import { linesOutsideInvoice, snapshotTotals, type Snapshot } from '../domain/scenarios'
import { formatLineNumbers, linesWithShippingTerm } from '../domain/shipping'
import { formatQuantity, formatRub, formatShippingTerm, keepAngle, plural } from './format'

/** Одно состояние списка: все строки, строки одного статуса или одного срока отгрузки. */
export type LineFilter = 'all' | LineStatus | { readonly term: string | null }

export const LINE_STATUS_LABELS: Record<LineStatus, string> = {
  matched: 'Подобрано',
  pending: 'В подборе',
  proposed: 'Ждёт ответа',
  agreed: 'Согласовано',
}

/** Порядок статусов в фильтре и в итоге по заявке. */
export const LINE_STATUS_ORDER: readonly LineStatus[] = ['matched', 'agreed', 'proposed', 'pending']

/** Строки, видимые при фильтре, в исходном порядке. Итог и счёт от фильтра не зависят. */
export function visibleLines(lines: readonly OrderLine[], filter: LineFilter): readonly OrderLine[] {
  if (filter === 'all') return lines
  if (typeof filter === 'object') return linesWithShippingTerm(lines, filter.term)
  return lines.filter((line) => line.status === filter)
}

/** Тот же фильтр, если под ним ещё есть строки, иначе «все»: после смены статуса список не должен опустеть. */
export function keepVisible(lines: readonly OrderLine[], filter: LineFilter): LineFilter {
  return visibleLines(lines, filter).length > 0 ? filter : 'all'
}

export const POSITION_FORMS_ACC = ['позицию', 'позиции', 'позиций'] as const
export const POSITION_FORMS = ['позиция', 'позиции', 'позиций'] as const

const COPIED_FORMS = ['Скопирована', 'Скопированы', 'Скопировано'] as const

/** «Скопировано 10 позиций» с согласованным глаголом. */
export function copiedLabel(count: number): string {
  return `${plural(count, COPIED_FORMS)} ${count} ${plural(count, POSITION_FORMS)}`
}

export interface StatusCopy {
  readonly title: string
  readonly text: string
  /** Что требуется от покупателя словами; null, когда вместо текста показаны кнопки ответа. */
  readonly action: string | null
  readonly link: { readonly label: string; readonly filter: LineFilter } | null
}

/** Подпись и сумма, которые видит покупатель. Одинаковы в блоке счёта и в итоге таблицы. */
export interface AmountCopy {
  readonly kopecks: number
  readonly caption: string
  readonly isPreliminary: boolean
}

const NOTHING_REQUIRED = 'Сейчас от вас ничего не требуется.'

/** Название внутри фразы: со строчной буквы. */
function inlineName(name: string): string {
  return keepAngle(`${name.charAt(0).toLowerCase()}${name.slice(1)}`)
}

function describeLine(name: string, line: OrderLine): string {
  return `${inlineName(name)}, ${formatQuantity(line.quantity, line.unit)}`
}

function matchingCopy(snapshot: Snapshot): StatusCopy {
  const { pricedCount, totalCount } = snapshotTotals(snapshot)
  const { invoice } = snapshot
  const pending = snapshot.lines.filter((line) => line.status === 'pending')
  const single = pending.length === 1 ? pending[0] : undefined
  const paid =
    invoice.kind === 'issued' && invoice.paymentStatus === 'paid'
      ? `Счёт на ${invoice.lineIds.length} ${plural(invoice.lineIds.length, POSITION_FORMS_ACC)} оплачен. `
      : ''

  const lead = single?.isReplacement
    ? `Вы попросили замену по позиции №${single.id}. Ищем другой вариант: `
    : `${paid}Ещё подбираем `
  const text = single
    ? `${lead}${describeLine(single.clientName, single).replace(/\.$/, '')}. Обновим предложение, когда уточним цену.`
    : `${paid}Подбираем остальные ${pending.length}. Обновим предложение, когда уточним цены.`

  return {
    title: `Подобрали ${pricedCount} из ${totalCount} позиций`,
    text,
    action: NOTHING_REQUIRED,
    link: {
      label: single ? `Показать позицию №${single.id}` : `Показать ${pending.length} в подборе`,
      filter: 'pending',
    },
  }
}

function reviewCopy(snapshot: Snapshot): StatusCopy {
  const { pricedCount, totalKopecks } = snapshotTotals(snapshot)
  const offer = snapshot.lines.find((line) => line.status === 'proposed')

  if (!offer) {
    const agreed = snapshot.lines.filter((line) => line.status === 'agreed')
    const numbers = formatLineNumbers(agreed.map((line) => line.id))
    return {
      title: agreed.length === 1 ? `Позиция ${numbers} согласована` : `Позиции ${numbers} согласованы`,
      text:
        `Всё предложение согласовано: ${pricedCount} ${plural(pricedCount, POSITION_FORMS)} на ${formatRub(totalKopecks)}. ` +
        'Следующий шаг\u00A0— обновлённый счёт, в этом демо он не формируется.',
      action: NOTHING_REQUIRED,
      link: { label: `Показать ${agreed.length === 1 ? 'позицию' : 'позиции'} ${numbers}`, filter: 'agreed' },
    }
  }

  return {
    title: `Проверьте позицию №${offer.id}`,
    text:
      `Предлагаем ${describeLine(offer.supplierName ?? offer.clientName, offer)} за ${formatRub(offer.lineTotalKopecks ?? 0)}. ` +
      (offer.shippingEta === null ? '' : `Отгрузка через ${formatShippingTerm(offer.shippingEta)} после оплаты.`),
    action: null,
    link: { label: `Показать позицию №${offer.id}`, filter: 'proposed' },
  }
}

/** Заголовок, пояснение и действие покупателя для текущего снимка. */
export function statusCopy(snapshot: Snapshot): StatusCopy {
  switch (snapshot.step) {
    case 'received': {
      const { totalCount } = snapshotTotals(snapshot)
      return {
        title: `Получили заявку на ${totalCount} ${plural(totalCount, POSITION_FORMS_ACC)}`,
        text: 'Подбор ещё не начали. По каждой строке предложим товар поставщика и цену.',
        action: NOTHING_REQUIRED,
        link: null,
      }
    }
    case 'matching':
      return matchingCopy(snapshot)
    case 'review':
      return reviewCopy(snapshot)
  }
}

/** Что не вошло в счёт и как это влияет на сумму. Без счёта объясняет, когда он появится. */
export function invoiceNote(snapshot: Snapshot): string {
  const { invoice } = snapshot
  const { pricedCount, totalKopecks } = snapshotTotals(snapshot)
  if (invoice.kind === 'none') {
    return pricedCount === 0
      ? 'Сумма и счёт появятся после подбора товаров.'
      : 'Сумма вырастет по мере подбора. Счёт выставим, когда цены будут готовы.'
  }

  const outside = linesOutsideInvoice(snapshot)
  const notes: string[] = []
  if (outside.length > 0) {
    const numbers = formatLineNumbers(outside.map((line) => line.id))
    notes.push(outside.length === 1 ? `Позиция ${numbers} в счёт не входит.` : `Позиции ${numbers} в счёт не входят.`)
    const together = outside.length === 1 ? 'Вместе с ней' : 'Вместе с ними'
    if (outside.every((line) => line.status === 'agreed')) {
      notes.push(`${together} согласовано ${formatRub(totalKopecks)}.`)
    } else if (outside.every((line) => line.lineTotalKopecks !== null)) {
      notes.push(`${together} предварительно ${formatRub(totalKopecks)}.`)
    } else {
      notes.push('После подбора сумма заявки может измениться.')
    }
  }
  return notes.join(' ')
}

/** Расхождение между PDF и статусом на странице; null, пока они говорят одно и то же. */
export function paidDocumentNote(snapshot: Snapshot): string | null {
  const { invoice } = snapshot
  if (invoice.kind !== 'issued' || invoice.paymentStatus !== 'paid') return null
  return 'В PDF указано «не оплачено»: это счёт в том виде, в каком его выставили. Оплату он не подтверждает, актуальный статус показан здесь.'
}

/** Сумма для покупателя или null, если цен ещё нет (нулевой итог не показываем). */
export function amountCopy(snapshot: Snapshot): AmountCopy | null {
  const { pricedCount, totalCount, totalKopecks } = snapshotTotals(snapshot)
  if (snapshot.invoice.kind === 'issued') {
    return {
      kopecks: snapshot.invoice.totalKopecks,
      caption: `за ${snapshot.invoice.lineIds.length} ${plural(snapshot.invoice.lineIds.length, POSITION_FORMS_ACC)}`,
      isPreliminary: false,
    }
  }
  if (pricedCount === 0) return null
  return {
    kopecks: totalKopecks,
    caption:
      pricedCount === totalCount
        ? `за все ${totalCount} ${plural(totalCount, POSITION_FORMS_ACC)}`
        : `за ${pricedCount} ${plural(pricedCount, POSITION_FORMS_ACC)} из ${totalCount}`,
    isPreliminary: true,
  }
}

/** Имя файла при скачивании: латиница, чтобы браузеры не искажали его. */
export function invoiceDownloadName(invoiceNumber: string): string {
  return `invoice-${invoiceNumber}.pdf`
}
