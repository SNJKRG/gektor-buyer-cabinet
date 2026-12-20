import { pricedLines, sumKopecks, type InvoiceDocument, type Order, type OrderLine, type PaymentStatus } from './order'

/** Демо-снимки одной заявки. partial — реальный учебный кейс из order.json. */
export type ScenarioId = 'received' | 'matching' | 'partial' | 'paid' | 'review'

/** Этап обработки заявки глазами покупателя. Не зависит от факта оплаты. */
export type StepId = 'received' | 'matching' | 'review' | 'payment'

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
  readonly step: StepId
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
  { id: 'review', title: 'Предложение готово к проверке' },
]

/** Ответ покупателя на предложение в сценарии review. В прототипе никуда не отправляется. */
export type ReviewAnswer = 'fits' | 'replace'

export const STEPS: readonly { readonly id: StepId; readonly title: string }[] = [
  { id: 'received', title: 'Заявка получена' },
  { id: 'matching', title: 'Подбор товаров' },
  { id: 'review', title: 'Проверка предложения' },
  { id: 'payment', title: 'Оплата и отгрузка' },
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

/**
 * Собирает снимок заявки для демо-сценария. Исходный заказ не изменяется:
 * каждая изменённая строка — новый объект.
 */
export function buildSnapshot(order: Order, id: ScenarioId): Snapshot {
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
    case 'review': {
      const lines = order.items.map((line) => (line.status === 'pending' ? withFictionalOffer(line) : line))
      return {
        id,
        step: 'review',
        lines,
        invoice: issuedInvoice,
        buyerActionRequired: true,
      }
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
