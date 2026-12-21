import { useEffect, useRef, useState, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import rawOrder from './data/order.json'
import { parseOrder, type Order } from './domain/order'
import { buildSnapshot, DEFAULT_SCENARIO, type ReviewAnswer, type ScenarioId } from './domain/scenarios'
import { amountCopy, invoiceDownloadName, keepVisible, type LineFilter } from './ui/copy'
import { formatRub } from './ui/format'
import { OrderHeader } from './ui/OrderHeader'
import { OrderSummary } from './ui/OrderSummary'
import { PositionsTable } from './ui/PositionsTable'

function loadOrder(): Order | null {
  try {
    return parseOrder(rawOrder)
  } catch (error) {
    console.error('Данные заявки не прошли проверку', error)
    return null
  }
}

const order = loadOrder()

/** Путь к PDF с учётом базового пути сборки (подпапка хостинга). */
function resolveAssetUrl(url: string): string {
  return `${import.meta.env.BASE_URL}${url.replace(/^\//, '')}`
}

function useIsOnScreen(ref: RefObject<HTMLElement | null>): boolean {
  const [isOnScreen, setOnScreen] = useState(true)
  useEffect(() => {
    const element = ref.current
    if (!element) return
    const observer = new IntersectionObserver(([entry]) => setOnScreen(entry?.isIntersecting ?? true))
    observer.observe(element)
    return () => observer.disconnect()
  }, [ref])
  return isOnScreen
}

function OrderPage({ order }: { readonly order: Order }) {
  const [scenario, setScenario] = useState<ScenarioId>(DEFAULT_SCENARIO)
  const [filter, setFilter] = useState<LineFilter>('all')
  const [jump, setJump] = useState(0)
  const [answer, setAnswer] = useState<ReviewAnswer | null>(null)
  const snapshot = buildSnapshot(order, scenario, answer)
  const statusRef = useRef<HTMLHeadingElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const invoiceRef = useRef<HTMLElement>(null)
  const isInvoiceOnScreen = useIsOnScreen(invoiceRef)
  const invoiceUrl = resolveAssetUrl(order.invoice.url)
  const amount = amountCopy(snapshot)

  const changeFilter = (next: LineFilter) => {
    setFilter(next)
    setJump(0)
  }

  const changeScenario = (id: ScenarioId) => {
    setScenario(id)
    setAnswer(null)
    changeFilter('all')
  }

  /** Кнопки ответа после нажатия исчезают, поэтому фокус переходит на новый заголовок статуса. */
  const changeAnswer = (next: ReviewAnswer | null) => {
    const { lines } = buildSnapshot(order, scenario, next)
    flushSync(() => {
      setAnswer(next)
      changeFilter(keepVisible(lines, filter))
    })
    statusRef.current?.focus({ preventScroll: true })
  }

  const showLines = (next: LineFilter) => {
    flushSync(() => {
      setFilter(next)
      setJump((count) => count + 1)
    })
    headingRef.current?.focus({ preventScroll: true })
    headingRef.current?.scrollIntoView({ block: 'start' })
  }

  return (
    <>
      <OrderHeader
        orderNumber={order.number}
        payer={order.payer}
        scenario={scenario}
        onScenarioChange={changeScenario}
      />
      <main className={snapshot.invoice.kind === 'issued' ? 'has-dock' : undefined}>
        <OrderSummary
          snapshot={snapshot}
          invoiceUrl={invoiceUrl}
          invoiceRef={invoiceRef}
          statusRef={statusRef}
          onShowLines={showLines}
          answer={answer}
          onAnswer={changeAnswer}
        />
        <PositionsTable
          key={scenario}
          snapshot={snapshot}
          filter={filter}
          onFilterChange={changeFilter}
          headingRef={headingRef}
          jump={jump}
        />
      </main>
      {snapshot.invoice.kind === 'issued' && amount && (
        <div className="dock" data-visible={!isInvoiceOnScreen}>
          <p className="dock__sum">
            <span className="num">{formatRub(amount.kopecks)}</span>
            <span className="dock__caption">учебный счёт {amount.caption}</span>
          </p>
          <a className="button-primary" href={invoiceUrl} download={invoiceDownloadName(snapshot.invoice.document.number)}>
            Скачать PDF
          </a>
        </div>
      )}
    </>
  )
}

export default function App() {
  if (!order) {
    return (
      <main className="wrap fatal">
        <h1>Не удалось показать заявку</h1>
        <p>Данные заявки повреждены. Обновите страницу позже или обратитесь к менеджеру.</p>
      </main>
    )
  }
  return <OrderPage order={order} />
}
