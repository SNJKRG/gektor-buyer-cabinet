import { pricedLines, sumKopecks, type InvoiceDocument, type Order, type OrderLine, type PaymentStatus } from './order'

/** Демо-снимки одной заявки. partial — реальный учебный кейс из order.json. */
export type ScenarioId = 'received' | 'matching' | 'partial' | 'paid' | 'review'

/** Этап обработки заявки глазами покупателя. Не зависит от факта оплаты. */
export type StepId = 'received' | 'matching' | 'review' | 'shipping'

/** Ответ покупателя на предложение в сценарии review. В прототипе никуда не отправляется. */
export type ReviewAnswer = 'fits' | 'replace'

export type InvoiceState =
  | { readonly kind: 'none' }
  | {
      readonly kind: 'issued'
      readonly document: InvoiceDocument
      readonly paymentStatus: PaymentStatus
      readonly totalKopecks: number
      /** Номера позиций, вошедших в документ. Состав счёта не выводится из наличия цены у строки. */
      readonly lineIds: readonly number[]
    }

export interface Snapshot {
  readonly id: ScenarioId
  /** Последний этап в демо только впереди: снимка заявки на подготовке к отгрузке нет. */
  readonly step: Exclude<StepId, 'shipping'>
  readonly lines: readonly OrderLine[]
  readonly invoice: InvoiceState
  readonly buyerActionRequired: boolean
}

export const DEFAULT_SCENARIO: ScenarioId = 'partial'

export const SCENARIOS: readonly { readonly id: ScenarioId; readonly title: string }[] = [
  { id: 'received', title: 'Заявка получена' },
  { id: 'matching', title: 'Идёт подбор' },
  { id: 'partial', title: 'Часть предложения готова' },
  { id: 'paid', title: 'Счёт оплачен, подбор продолжается' },
  { id: 'review', title: 'Предложение на согласовании' },
]

/** Этапы по порядку; shortTitle — подпись для узкого экрана, где четыре полных названия в ряд не помещаются. */
export const STEPS: readonly { readonly id: StepId; readonly title: string; readonly shortTitle: string }[] = [
  { id: 'received', title: 'Заявка получена', shortTitle: 'Получена' },
  { id: 'matching', title: 'Подбор товаров', shortTitle: 'Подбор' },
  { id: 'review', title: 'Согласование предложения', shortTitle: 'Согласование' },
  { id: 'shipping', title: 'Подготовка к отгрузке', shortTitle: 'Отгрузка' },
]

/** Сколько первых строк уже подобрано в сценарии «Идёт подбор». */
const LINES_MATCHED_WHILE_MATCHING = 4

/** Вымышленное предложение по позиции в подборе. Есть только в сценарии review. */
const FICTIONAL_OFFER = {
  supplierName: 'Тройник ПВХ для наружной канализации DN160/110, 45°',
  supplierSku: 'DEMO-010',
  unitPriceKopecks: 164_000,
  shippingEta: '5-7 рабочих дней после оплаты',
} as const

function withoutOffer(line: OrderLine): OrderLine {
  return {
    ...line,
    supplierName: null,
    supplierSku: null,
    unitPriceKopecks: null,
    lineTotalKopecks: null,
    shippingEta: null,
    status: 'pending',
  }
}

function withFictionalOffer(line: OrderLine): OrderLine {
  return {
    ...line,
    ...FICTIONAL_OFFER,
    lineTotalKopecks: FICTIONAL_OFFER.unitPriceKopecks * line.quantity,
    status: 'proposed',
    isFictional: true,
  }
}

/** Строка с вымышленным предложением после ответа покупателя: отказ убирает товар, цену и срок целиком. */
function withAnswer(line: OrderLine, answer: ReviewAnswer | null): OrderLine {
  if (answer === 'replace') return { ...withoutOffer(line), isReplacement: true }
  const offered = withFictionalOffer(line)
  return answer === 'fits' ? { ...offered, status: 'agreed' } : offered
}

/**
 * Собирает снимок заявки для демо-сценария. Исходный заказ не изменяется:
 * каждая изменённая строка — новый объект.
 *
 * @param answer ответ покупателя; учитывается только в сценарии review
 */
export function buildSnapshot(order: Order, id: ScenarioId, answer: ReviewAnswer | null = null): Snapshot {
  const issuedInvoice: InvoiceState = {
    kind: 'issued',
    document: order.invoice,
    paymentStatus: order.paymentStatus,
    totalKopecks: order.totalKopecks,
    lineIds: pricedLines(order.items).map((line) => line.id),
  }
  switch (id) {
    case 'received':
      return {
        id,
        step: 'received',
        lines: order.items.map(withoutOffer),
        invoice: { kind: 'none' },
        buyerActionRequired: false,
      }
    case 'matching':
      return {
        id,
        step: 'matching',
        lines: order.items.map((line, index) => (index < LINES_MATCHED_WHILE_MATCHING ? line : withoutOffer(line))),
        invoice: { kind: 'none' },
        buyerActionRequired: false,
      }
    case 'partial':
      return {
        id,
        step: 'matching',
        lines: order.items,
        invoice: issuedInvoice,
        buyerActionRequired: false,
      }
    case 'paid':
      return {
        id,
        step: 'matching',
        lines: order.items,
        invoice: { ...issuedInvoice, paymentStatus: 'paid' },
        buyerActionRequired: false,
      }
    case 'review':
      return {
        id,
        step: answer === 'replace' ? 'matching' : 'review',
        lines: order.items.map((line) => (line.status === 'pending' ? withAnswer(line, answer) : line)),
        invoice: issuedInvoice,
        buyerActionRequired: answer === null,
      }
  }
}

export interface SnapshotTotals {
  readonly pricedCount: number
  readonly totalCount: number
  readonly totalKopecks: number
}

/** Позиции, которых нет в выставленном счёте; без счёта — пустой список. */
export function linesOutsideInvoice(snapshot: Snapshot): OrderLine[] {
  const { invoice } = snapshot
  if (invoice.kind !== 'issued') return []
  return snapshot.lines.filter((line) => !invoice.lineIds.includes(line.id))
}

/** Итог снимка по строкам с ценой; не зависит от фильтра списка. */
export function snapshotTotals(snapshot: Snapshot): SnapshotTotals {
  return {
    pricedCount: pricedLines(snapshot.lines).length,
    totalCount: snapshot.lines.length,
    totalKopecks: sumKopecks(snapshot.lines),
  }
}
