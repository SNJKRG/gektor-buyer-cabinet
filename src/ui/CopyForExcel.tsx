import { useEffect, useId, useState } from 'react'
import type { OrderLine } from '../domain/order'
import { POSITION_FORMS } from './copy'
import { plural } from './format'
import { buildLinesTsv } from './tsv'

const COPIED_LABEL_MS = 2500

type CopyState = { readonly kind: 'idle' } | { readonly kind: 'copied' } | { readonly kind: 'failed'; readonly text: string }

/** Копирует видимые строки в буфер как TSV по явному нажатию; при отказе браузера показывает текст для ручного копирования. */
export function CopyForExcel({ lines }: { readonly lines: readonly OrderLine[] }) {
  const [state, setState] = useState<CopyState>({ kind: 'idle' })
  const fallbackId = useId()
  const count = `${lines.length} ${plural(lines.length, POSITION_FORMS)}`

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
      <button type="button" className="button-secondary" data-state={state.kind} onClick={copy}>
        <svg aria-hidden="true" viewBox="0 0 16 16" className="button-secondary__icon">
          {state.kind === 'copied' ? (
            <path d="M3 8.5 6.5 12 13 4.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
          ) : (
            <path d="M5.5 5.5V3h7.5v7.5h-2.5M3 5.5h7.5V13H3z" fill="none" stroke="currentColor" strokeWidth="1.4" />
          )}
        </svg>
        {state.kind === 'copied' ? `Скопировано: ${count}` : 'Копировать для Excel'}
      </button>
      {state.kind !== 'copied' && (
        <span className="copy-tsv__hint">{count} из списка выше, с заголовком</span>
      )}
      <span role="status" className="visually-hidden">
        {state.kind === 'copied' && `Скопировано в буфер: ${count}. Вставьте в таблицу.`}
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
