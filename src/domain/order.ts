/** Статус строки: подобрана, ещё в подборе, предложена и ждёт ответа покупателя, согласована покупателем. */
export type LineStatus = 'matched' | 'pending' | 'proposed' | 'agreed'

export type PaymentStatus = 'unpaid' | 'paid'

export interface OrderLine {
  readonly id: number
  readonly clientName: string
  readonly supplierName: string | null
  readonly supplierSku: string | null
  readonly quantity: number
  readonly unit: string
  readonly unitPriceKopecks: number | null
  readonly lineTotalKopecks: number | null
  readonly shippingEta: string | null
  readonly status: LineStatus
  /** true у строк, придуманных только для демо-сценария. */
  readonly isFictional: boolean
  /** true, если прежний вариант отклонён покупателем и строка вернулась в подбор. */
  readonly isReplacement: boolean
}

export interface Payer {
  readonly name: string
  readonly inn: string
  readonly kpp: string
  readonly address: string
  readonly email: string
  readonly note: string
}

export interface InvoiceDocument {
  readonly number: string
  readonly filename: string
  readonly url: string
  readonly note: string
}

export interface Order {
  readonly number: string
  readonly paymentStatus: PaymentStatus
  readonly processedCount: number
  readonly totalCount: number
  readonly totalKopecks: number
  readonly payer: Payer
  readonly invoice: InvoiceDocument
  readonly items: readonly OrderLine[]
}

const LINE_STATUSES: readonly string[] = ['matched', 'pending', 'proposed', 'agreed']
const PAYMENT_STATUSES: readonly string[] = ['unpaid', 'paid']

/** Ошибка исходных данных заявки: сообщение содержит поле и строку. */
export class OrderDataError extends Error {}

type Raw = Record<string, unknown>

function asRecord(value: unknown, path: string): Raw {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new OrderDataError(`${path}: ожидался объект`)
  }
  return value as Raw
}

function readString(raw: Raw, key: string, path: string): string {
  const value = raw[key]
  if (typeof value !== 'string' || value === '') {
    throw new OrderDataError(`${path}.${key}: ожидалась непустая строка`)
  }
  return value
}

function readNullableString(raw: Raw, key: string, path: string): string | null {
  return raw[key] === null ? null : readString(raw, key, path)
}

function readCount(raw: Raw, key: string, path: string): number {
  const value = raw[key]
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new OrderDataError(`${path}.${key}: ожидалось целое неотрицательное число`)
  }
  return value
}

function readNullableCount(raw: Raw, key: string, path: string): number | null {
  return raw[key] === null ? null : readCount(raw, key, path)
}

function readEnum<T extends string>(raw: Raw, key: string, allowed: readonly string[], path: string): T {
  const value = readString(raw, key, path)
  if (!allowed.includes(value)) {
    throw new OrderDataError(`${path}.${key}: неизвестное значение «${value}»`)
  }
  return value as T
}

function parseLine(value: unknown, index: number): OrderLine {
  const path = `items[${index}]`
  const raw = asRecord(value, path)
  const line: OrderLine = {
    id: readCount(raw, 'id', path),
    clientName: readString(raw, 'clientName', path),
    supplierName: readNullableString(raw, 'supplierName', path),
    supplierSku: readNullableString(raw, 'supplierSku', path),
    quantity: readCount(raw, 'quantity', path),
    unit: readString(raw, 'unit', path),
    unitPriceKopecks: readNullableCount(raw, 'unitPriceKopecks', path),
    lineTotalKopecks: readNullableCount(raw, 'lineTotalKopecks', path),
    shippingEta: readNullableString(raw, 'shippingEta', path),
    status: readEnum<LineStatus>(raw, 'status', LINE_STATUSES, path),
    isFictional: raw.isFictional === true,
    isReplacement: false,
  }
  assertLineConsistent(line)
  return line
}

/**
 * Проверяет, что у подобранной строки есть цена и сумма = цена × количество,
 * а у строки в подборе нет ни цены, ни суммы (отсутствие цены не равно нулю).
 *
 * @throws OrderDataError при расхождении
 */
export function assertLineConsistent(line: OrderLine): void {
  const where = `позиция №${line.id}`
  if (line.status === 'pending') {
    if (line.unitPriceKopecks !== null || line.lineTotalKopecks !== null) {
      throw new OrderDataError(`${where}: у позиции в подборе не должно быть цены`)
    }
    return
  }
  if (line.unitPriceKopecks === null || line.lineTotalKopecks === null || line.supplierName === null) {
    throw new OrderDataError(`${where}: у подобранной позиции нет товара или цены`)
  }
  if (line.unitPriceKopecks * line.quantity !== line.lineTotalKopecks) {
    throw new OrderDataError(`${where}: сумма не равна цене × количество`)
  }
}

/** Строки, у которых есть цена. Строки без цены в сумму не входят. */
export function pricedLines(lines: readonly OrderLine[]): OrderLine[] {
  return lines.filter((line) => line.lineTotalKopecks !== null)
}

/** Сумма в копейках по строкам с ценой. */
export function sumKopecks(lines: readonly OrderLine[]): number {
  return pricedLines(lines).reduce((total, line) => total + (line.lineTotalKopecks ?? 0), 0)
}

/** Количество по единицам измерения: штуки и метры не складываются между собой. */
export function quantityByUnit(lines: readonly OrderLine[]): Map<string, number> {
  const totals = new Map<string, number>()
  for (const { unit, quantity } of lines) {
    totals.set(unit, (totals.get(unit) ?? 0) + quantity)
  }
  return totals
}

/**
 * Разбирает order.json и сверяет контрольные поля: количество строк,
 * число подобранных и итог в копейках.
 *
 * @throws OrderDataError если данные не согласованы
 */
export function parseOrder(value: unknown): Order {
  const raw = asRecord(value, 'order')
  const payerRaw = asRecord(raw.payer, 'payer')
  const invoiceRaw = asRecord(raw.invoice, 'invoice')
  if (!Array.isArray(raw.items)) {
    throw new OrderDataError('order.items: ожидался массив')
  }
  const items = raw.items.map(parseLine)

  const order: Order = {
    number: readString(raw, 'number', 'order'),
    paymentStatus: readEnum<PaymentStatus>(raw, 'paymentStatus', PAYMENT_STATUSES, 'order'),
    processedCount: readCount(raw, 'processedCount', 'order'),
    totalCount: readCount(raw, 'totalCount', 'order'),
    totalKopecks: readCount(raw, 'totalKopecks', 'order'),
    payer: {
      name: readString(payerRaw, 'name', 'payer'),
      inn: readString(payerRaw, 'inn', 'payer'),
      kpp: readString(payerRaw, 'kpp', 'payer'),
      address: readString(payerRaw, 'address', 'payer'),
      email: readString(payerRaw, 'email', 'payer'),
      note: readString(payerRaw, 'note', 'payer'),
    },
    invoice: {
      number: readString(invoiceRaw, 'number', 'invoice'),
      filename: readString(invoiceRaw, 'filename', 'invoice'),
      url: readString(invoiceRaw, 'url', 'invoice'),
      note: readString(invoiceRaw, 'note', 'invoice'),
    },
    items,
  }

  if (order.totalCount !== items.length) {
    throw new OrderDataError('order.totalCount не совпадает с числом строк')
  }
  if (order.processedCount !== pricedLines(items).length) {
    throw new OrderDataError('order.processedCount не совпадает с числом подобранных строк')
  }
  if (order.totalKopecks !== sumKopecks(items)) {
    throw new OrderDataError('order.totalKopecks не совпадает с суммой строк')
  }
  return order
}
