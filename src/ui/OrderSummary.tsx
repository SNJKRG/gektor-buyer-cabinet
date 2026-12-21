import type { Ref } from 'react'
import { STEPS, type ReviewAnswer, type Snapshot } from '../domain/scenarios'
import { amountCopy, invoiceDownloadName, invoiceNote, paidDocumentNote, statusCopy, type LineFilter } from './copy'
import { formatRub } from './format'

interface OrderSummaryProps {
  readonly snapshot: Snapshot
  readonly invoiceUrl: string
  readonly invoiceRef: Ref<HTMLElement>
  readonly statusRef: Ref<HTMLHeadingElement>
  readonly onShowLines: (filter: LineFilter) => void
  readonly answer: ReviewAnswer | null
  /** null отменяет ответ. */
  readonly onAnswer: (answer: ReviewAnswer | null) => void
}

const ANSWER_BUTTONS: readonly { readonly id: ReviewAnswer; readonly label: string }[] = [
  { id: 'fits', label: 'Подходит' },
  { id: 'replace', label: 'Нужна замена' },
]

const PAYMENT_LABELS = { unpaid: 'Не оплачен', paid: 'Оплачен' } as const

function DoneIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" className="summary__done">
      <circle cx="10" cy="10" r="9" fill="currentColor" />
      <path d="m6 10.3 2.7 2.7L14 7.5" fill="none" stroke="#fff" strokeWidth="1.8" />
    </svg>
  )
}

function StepTrack({ current }: { readonly current: Snapshot['step'] }) {
  const currentIndex = STEPS.findIndex((step) => step.id === current)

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
            <span className="step__title">{step.title}</span>
            <span className="step__short" aria-hidden="true">
              {step.shortTitle}
            </span>
            <span className="visually-hidden">
              {state === 'done' ? ' — пройден' : state === 'current' ? ' — сейчас' : ' — впереди'}
            </span>
            <span className="step__line" aria-hidden="true" />
          </li>
        )
      })}
    </ol>
  )
}

function InvoicePanel({ snapshot, invoiceUrl }: { readonly snapshot: Snapshot; readonly invoiceUrl: string }) {
  const amount = amountCopy(snapshot)
  const { invoice } = snapshot
  const paidNote = paidDocumentNote(snapshot)

  return (
    <>
      <div className="invoice__head">
        <h2 className="invoice__title">
          {invoice.kind === 'issued' && `Счёт №${invoice.document.number}`}
          {invoice.kind === 'none' && 'Счёт ещё не выставлен'}
        </h2>
        {invoice.kind === 'issued' && <span className={`pay-status pay-status--${invoice.paymentStatus}`}>{PAYMENT_LABELS[invoice.paymentStatus]}</span>}
      </div>

      {amount && (
        <p className="invoice__amount">
          {amount.isPreliminary && <span className="invoice__prefix">Предварительно </span>}
          <span className="invoice__sum num">{formatRub(amount.kopecks)}</span>{' '}
          <span className="invoice__caption">{amount.caption}</span>
        </p>
      )}
      <p className="invoice__note">{invoiceNote(snapshot)}</p>

      {invoice.kind === 'issued' && (
        <>
          <div className="invoice__document">
            <div className="invoice__actions">
              <a className="button-primary" href={invoiceUrl} download={invoiceDownloadName(invoice.document.number)}>
                <svg aria-hidden="true" viewBox="0 0 16 16" className="button-primary__icon">
                  <path d="M8 2v8.5M4.5 7 8 10.5 11.5 7M3 13.5h10" fill="none" stroke="currentColor" strokeWidth="1.6" />
                </svg>
                Скачать счёт · PDF
              </a>
              <a className="text-link" href={invoiceUrl} target="_blank" rel="noopener">
                Открыть<span className="visually-hidden"> PDF в новой вкладке</span>
              </a>
            </div>
            <p className="invoice__legal">Учебный документ. Не для оплаты.</p>
          </div>
          {paidNote && <p className="invoice__paid-note">{paidNote}</p>}
        </>
      )}
    </>
  )
}

/** Верхняя сводка: что происходит с заявкой и что с деньгами и документом. */
export function OrderSummary({ snapshot, invoiceUrl, invoiceRef, statusRef, onShowLines, answer, onAnswer }: OrderSummaryProps) {
  const { title, text, action, link } = statusCopy(snapshot)

  return (
    <section className="summary wrap" aria-label="Состояние заявки">
      <StepTrack current={snapshot.step} />
      <div className="summary__status">
        <h2 className="summary__title" ref={statusRef} tabIndex={-1}>
          {answer === 'fits' && <DoneIcon />}
          {title}
        </h2>
        <p className="summary__text" aria-live="polite">
          {text}
        </p>
        {action && <p className="summary__action">{action}</p>}
        {snapshot.buyerActionRequired && (
          <div className="review-answer" role="group" aria-label="Ваш ответ по предложению">
            {ANSWER_BUTTONS.map(({ id, label }) => (
              <button key={id} type="button" className="button-secondary" onClick={() => onAnswer(id)}>
                {label}
              </button>
            ))}
          </div>
        )}
        <div className="summary__links">
          {link && (
            <button type="button" className="text-link" onClick={() => onShowLines(link.filter)}>
              {link.label}
            </button>
          )}
          {answer !== null && (
            <button type="button" className="text-link" onClick={() => onAnswer(null)}>
              Изменить ответ
            </button>
          )}
        </div>
        {(answer !== null || snapshot.buyerActionRequired) && (
          <p className="demo-note">Демо: вариант вымышленный, ответ никуда не отправляется.</p>
        )}
      </div>
      <aside className="invoice" ref={invoiceRef} aria-label="Сумма и счёт">
        <InvoicePanel snapshot={snapshot} invoiceUrl={invoiceUrl} />
      </aside>
    </section>
  )
}
