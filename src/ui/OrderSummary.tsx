import type { Ref } from 'react'
import type { OrderLine } from '../domain/order'
import { linesOutsideInvoice, STEPS, snapshotTotals, type ReviewAnswer, type Snapshot } from '../domain/scenarios'
import { formatLineNumbers } from '../domain/shipping'
import { amountCopy, invoiceDownloadName, statusCopy, type LineFilter } from './copy'
import { formatRub } from './format'

interface OrderSummaryProps {
  readonly snapshot: Snapshot
  readonly invoiceUrl: string
  readonly invoiceRef: Ref<HTMLElement>
  readonly onShowLines: (filter: LineFilter) => void
  readonly answer: ReviewAnswer | null
  readonly onAnswer: (answer: ReviewAnswer) => void
}

const ANSWER_BUTTONS: readonly { readonly id: ReviewAnswer; readonly label: string }[] = [
  { id: 'fits', label: 'Подходит' },
  { id: 'replace', label: 'Нужна замена' },
]

const PAYMENT_LABELS = { unpaid: 'Не оплачен', paid: 'Оплачен' } as const

function StepTrack({ snapshot, isAnswered }: { readonly snapshot: Snapshot; readonly isAnswered: boolean }) {
  const currentIndex = STEPS.findIndex((step) => step.id === snapshot.step)
  const { pricedCount, totalCount } = snapshotTotals(snapshot)
  const currentDetail: Record<Snapshot['step'], string> = {
    received: 'Ждёт подбора',
    matching: `${pricedCount} из ${totalCount}`,
    review: isAnswered ? 'Ответ получен' : 'Нужна ваша проверка',
    payment: '',
  }

  return (
    <ol className="steps" aria-label="Этапы заявки">
      {STEPS.map((step, index) => {
        const state = index < currentIndex ? 'done' : index === currentIndex ? 'current' : 'next'
        return (
          <li key={step.id} className={`step step--${state}`} aria-current={state === 'current' ? 'step' : undefined}>
            <span className="step__mark" aria-hidden="true">
              {state === 'done' && (
                <svg viewBox="0 0 12 12">
                  <path d="M2.5 6.2 5 8.6l4.6-5" fill="none" stroke="currentColor" strokeWidth="1.8" />
                </svg>
              )}
            </span>
            <span className="step__text">
              <span className="step__title">{step.title}</span>
              <span className="visually-hidden">
                {state === 'done' ? ' — пройден' : state === 'current' ? ' — сейчас' : ' — впереди'}
              </span>
              {state === 'current' && <span className="step__detail">{currentDetail[step.id]}</span>}
            </span>
            <span className="step__line" aria-hidden="true" />
          </li>
        )
      })}
    </ol>
  )
}

/**
 * Пояснение к счёту, в который вошли не все позиции. Если у них уже есть цена, называет предварительный итог
 * вместе с ними; замену счёта не обещает.
 */
function outsideInvoiceNote(snapshot: Snapshot, outside: readonly OrderLine[]): string {
  const numbers = formatLineNumbers(outside.map((line) => line.id))
  const lead = outside.length === 1 ? `Позиция ${numbers} в счёт не входит.` : `${numbers} в счёт не входят.`
  if (outside.some((line) => line.lineTotalKopecks === null)) return `${lead} После подбора сумма заявки может измениться.`
  const together = outside.length === 1 ? 'Вместе с ней' : 'Вместе с ними'
  return `${lead} ${together} предварительно ${formatRub(snapshotTotals(snapshot).totalKopecks)}.`
}

function InvoicePanel({ snapshot, invoiceUrl }: { readonly snapshot: Snapshot; readonly invoiceUrl: string }) {
  const amount = amountCopy(snapshot)
  const { invoice } = snapshot
  const outside = linesOutsideInvoice(snapshot)

  return (
    <>
      <div className="invoice__head">
        <h2 className="invoice__title">
          {invoice.kind === 'issued' && `Счёт №${invoice.document.number}`}
          {invoice.kind === 'none' && 'Счёт ещё не выставлен'}
        </h2>
        {invoice.kind === 'issued' && <span className="pay-status">{PAYMENT_LABELS[invoice.paymentStatus]}</span>}
      </div>

      {amount ? (
        <p className="invoice__amount">
          {amount.isPreliminary && <span className="invoice__prefix">Предварительно </span>}
          <span className="invoice__sum num">{formatRub(amount.kopecks)}</span>{' '}
          <span className="invoice__caption">{amount.caption}</span>
        </p>
      ) : (
        <p className="invoice__note">Сумма и счёт появятся после подбора товаров.</p>
      )}

      {invoice.kind === 'issued' && (
        <>
          <p className="invoice__note">
            {outside.length > 0 ? outsideInvoiceNote(snapshot, outside) : invoice.document.note}
          </p>
          <div className="invoice__document">
            <div className="invoice__actions">
              <a className="button-primary" href={invoiceUrl} download={invoiceDownloadName(invoice.document.number)}>
                <svg aria-hidden="true" viewBox="0 0 16 16" className="button-primary__icon">
                  <path d="M8 2v8.5M4.5 7 8 10.5 11.5 7M3 13.5h10" fill="none" stroke="currentColor" strokeWidth="1.6" />
                </svg>
                Скачать счёт · PDF
              </a>
              <a className="text-link" href={invoiceUrl} target="_blank" rel="noopener">
                Открыть PDF<span className="visually-hidden"> в новой вкладке</span>
              </a>
            </div>
            <p className="invoice__legal">Учебный документ. Не для оплаты.</p>
          </div>
        </>
      )}
      {invoice.kind === 'none' && amount && (
        <p className="invoice__note">Сумма вырастет по мере подбора. Счёт выставим, когда цены будут готовы.</p>
      )}
    </>
  )
}

/** Верхняя сводка: что происходит с заявкой и что с деньгами и документом. */
export function OrderSummary({ snapshot, invoiceUrl, invoiceRef, onShowLines, answer, onAnswer }: OrderSummaryProps) {
  const status = statusCopy(snapshot, answer)
  const { link } = status

  return (
    <section className="summary wrap" aria-label="Состояние заявки">
      <StepTrack snapshot={snapshot} isAnswered={answer !== null} />
      <div className="summary__status">
        <h2 className="summary__title">{status.title}</h2>
        <p className="summary__text" aria-live="polite">
          {status.text}
        </p>
        <div className="summary__actions">
          {link && (
            <button type="button" className="text-link summary__link" onClick={() => onShowLines(link.filter)}>
              {link.label}
            </button>
          )}
          {snapshot.buyerActionRequired && (
            <div className="review-answer" role="group" aria-label="Ваш ответ по предложению">
              {ANSWER_BUTTONS.map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  className="button-secondary"
                  aria-pressed={answer === id}
                  onClick={() => onAnswer(id)}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
        {snapshot.buyerActionRequired && (
          <p className="review-answer__note">Демо: ответ никуда не отправляется и сбрасывается при смене сценария.</p>
        )}
      </div>
      <aside className="invoice" ref={invoiceRef} aria-label="Сумма и счёт">
        <InvoicePanel snapshot={snapshot} invoiceUrl={invoiceUrl} />
      </aside>
    </section>
  )
}
