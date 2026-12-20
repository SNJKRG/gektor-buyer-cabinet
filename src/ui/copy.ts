import type { LineStatus, OrderLine } from '../domain/order'
import { snapshotTotals, type ReviewAnswer, type Snapshot } from '../domain/scenarios'
import { linesWithShippingTerm } from '../domain/shipping'
import { plural } from './format'

/** Одно состояние списка: все строки, строки одного статуса или одного срока отгрузки. */
export type LineFilter = 'all' | LineStatus | { readonly term: string | null }

export const LINE_STATUS_LABELS: Record<LineStatus, string> = {
  matched: 'Подобрано',
  pending: 'В подборе',
  proposed: 'На проверке',
}

/** Строки, видимые при фильтре, в исходном порядке. Итог и счёт от фильтра не зависят. */
export function visibleLines(lines: readonly OrderLine[], filter: LineFilter): readonly OrderLine[] {
  if (filter === 'all') return lines
  if (typeof filter === 'object') return linesWithShippingTerm(lines, filter.term)
  return lines.filter((line) => line.status === filter)
}

export const POSITION_FORMS_ACC = ['позицию', 'позиции', 'позиций'] as const
export const POSITION_FORMS = ['позиция', 'позиции', 'позиций'] as const

export interface StatusCopy {
  readonly title: string
  readonly text: string
  readonly link: { readonly label: string; readonly filter: LineFilter } | null
}

/** Подпись и сумма, которые видит покупатель. Одинаковы в блоке счёта и в итоге таблицы. */
export interface AmountCopy {
  readonly kopecks: number
  readonly caption: string
  readonly isPreliminary: boolean
}

function describeLine(line: OrderLine): string {
  return `${line.clientName.charAt(0).toLowerCase()}${line.clientName.slice(1)}, ${line.quantity}\u00A0${line.unit}`
}

/** Заголовок и пояснение главного статуса для текущего снимка; answer — ответ покупателя на шаге проверки. */
export function statusCopy(snapshot: Snapshot, answer: ReviewAnswer | null = null): StatusCopy {
  const { pricedCount, totalCount } = snapshotTotals(snapshot)
  const pending = snapshot.lines.filter((line) => line.status === 'pending')
  const proposed = snapshot.lines.filter((line) => line.status === 'proposed')
  const nothingRequired = 'Пока от вас ничего не требуется.'

  switch (snapshot.id) {
    case 'received':
      return {
        title: `Заявка получена: ${totalCount} ${plural(totalCount, POSITION_FORMS)}`,
        text: `Подбор ещё не начинали. Подберём товар поставщика и цену к каждой строке. ${nothingRequired}`,
        link: null,
      }
    case 'matching':
      return {
        title: `Подобрали ${pricedCount} из ${totalCount} позиций`,
        text: `Продолжаем подбор остальных ${pending.length}. ${nothingRequired}`,
        link: { label: `Показать ${pending.length} в подборе`, filter: 'pending' },
      }
    case 'partial':
    case 'paid': {
      const [single] = pending
      const subject =
        pending.length === 1 && single
          ? describeLine(single)
          : `${pending.length} ${plural(pending.length, POSITION_FORMS_ACC)}`
      return {
        title: `Подобрали ${pricedCount} из ${totalCount} позиций`,
        text: `Ещё подбираем ${subject.replace(/\.$/, '')}. Когда уточним цену, обновим предложение. ${nothingRequired}`,
        link: {
          label: pending.length === 1 && single ? `Показать позицию №${single.id}` : `Показать ${pending.length} в подборе`,
          filter: 'pending',
        },
      }
    }
    case 'review': {
      const [first] = proposed
      const subject = first ? `позиции №${first.id}` : 'оставшимся позициям'
      return {
        title: `Предложение готово по всем ${totalCount} позициям`,
        text: answer
          ? `${REVIEW_ANSWER_TEXT[answer](subject)} ${nothingRequired}`
          : `Добавили вариант по ${subject}. Проверьте его и ответьте, подходит ли он.`,
        link: first ? { label: `Проверить позицию №${first.id}`, filter: 'proposed' } : null,
      }
    }
  }
}

const REVIEW_ANSWER_TEXT: Record<ReviewAnswer, (subject: string) => string> = {
  fits: (subject) => `Вы ответили, что вариант по ${subject} подходит.`,
  replace: (subject) => `Вы попросили подобрать замену по ${subject}.`,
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
