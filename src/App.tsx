import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import rawOrder from './data/order.json'
import { parseOrder, type Order } from './domain/order'
import { buildSnapshot, DEFAULT_SCENARIO, type ReviewAnswer, type ScenarioId } from './domain/scenarios'
import { amountCopy, invoiceDownloadName, type LineFilter } from './ui/copy'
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
  const snapshot = useMemo(() => buildSnapshot(order, scenario), [order, scenario])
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

  const showLines = (next: LineFilter) => {
    flushSync(() => {
      setFilter(next)
      setJump((count) => count + 1)
    })
    headingRef.current?.focus({ preventScroll: true })
    headingRef.current?.scrollIntoView({ block: 'start' })
  }

  const showDockedInvoice = snapshot.invoice.kind === 'issued' && !isInvoiceOnScreen

  return (
    <>
      <OrderHeader
        orderNumber={order.number}
        payer={order.payer}
        scenario={scenario}
        onScenarioChange={changeScenario}
      />
      <main className={showDockedInvoice ? 'has-dock' : undefined}>
        <OrderSummary
          snapshot={snapshot} invoiceUrl={invoiceUrl} invoiceRef={invoiceRef} onShowLines={showLines}
          answer={answer}
          onAnswer={setAnswer}
        />
        <PositionsTable snapshot={snapshot} filter={filter} onFilterChange={changeFilter} headingRef={headingRef} jump={jump} />
      </main>
      {showDockedInvoice && snapshot.invoice.kind === 'issued' && amount && (
        <div className="dock">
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
