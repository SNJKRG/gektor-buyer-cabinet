import { useEffect, useId, useState } from 'react'
import type { OrderLine } from '../domain/order'
import { copiedLabel } from './copy'
import { buildLinesTsv } from './tsv'

const COPIED_LABEL_MS = 2500

type CopyState = { readonly kind: 'idle' } | { readonly kind: 'copied' } | { readonly kind: 'failed'; readonly text: string }

/** Лист таблицы с зелёной плашкой «X». */
function ExcelIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" className="copy-tsv__icon">
      <path d="M6 2.5h11.5v15H6zM6 7.5h11.5M6 12.5h11.5M12.5 2.5v15" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
      <rect x="1.5" y="5" width="10" height="10" rx="1.5" fill="currentColor" />
      <path d="m4.5 7.5 4 5m0-5-4 5" fill="none" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

/** Копирует видимые строки в буфер как TSV по явному нажатию; при отказе браузера показывает текст для ручного копирования. */
export function CopyForExcel({ lines }: { readonly lines: readonly OrderLine[] }) {
  const [state, setState] = useState<CopyState>({ kind: 'idle' })
  const fallbackId = useId()
  const copied = copiedLabel(lines.length)
  const [copiedVerb, ...copiedRest] = copied.split(' ')

  useEffect(() => {
    if (state.kind !== 'copied') return
    const timer = window.setTimeout(() => setState({ kind: 'idle' }), COPIED_LABEL_MS)
    return () => window.clearTimeout(timer)
  }, [state])

  const copy = async () => {
    const text = buildLinesTsv(lines)
    try {
      await navigator.clipboard.writeText(text)
      setState({ kind: 'copied' })
    } catch (error) {
      console.warn('Буфер обмена недоступен, показан текст для ручного копирования', error)
      setState({ kind: 'failed', text })
    }
  }

  return (
    <div className="copy-tsv">
      <button type="button" className="button-secondary copy-tsv__button" data-state={state.kind} title="Строки списка в текущем порядке, с заголовком" onClick={copy}>
        {state.kind === 'copied' ? (
          <svg aria-hidden="true" viewBox="0 0 16 16" className="button-secondary__icon">
            <path d="M3 8.5 6.5 12 13 4.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
          </svg>
        ) : (
          <ExcelIcon />
        )}
        {state.kind === 'copied' ? (
          <span>
            {copiedVerb}
            <span className="copy-tsv__long"> {copiedRest.join(' ')}</span>
          </span>
        ) : (
          <span>
            Копировать<span className="copy-tsv__long"> для Excel</span> ({lines.length})
          </span>
        )}
      </button>
      <span role="status" className="visually-hidden">
        {state.kind === 'copied' && `${copied}. Вставьте в таблицу.`}
        {state.kind === 'failed' && 'Браузер не дал скопировать автоматически. Текст для ручного копирования ниже.'}
      </span>
      {state.kind === 'failed' && (
        <div className="copy-tsv__fallback">
          <label htmlFor={fallbackId}>Выделите текст и скопируйте: Ctrl+C или ⌘C</label>
          <textarea
            id={fallbackId}
            readOnly
            rows={Math.min(lines.length + 1, 6)}
            value={state.text}
            onFocus={(event) => event.currentTarget.select()}
          />
        </div>
      )}
    </div>
  )
}
