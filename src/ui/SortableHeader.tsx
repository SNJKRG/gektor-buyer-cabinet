import type { ReactNode } from 'react'
import { nextSort, type LineSort, type SortKey } from '../domain/sorting'

interface SortableHeaderProps {
  readonly sortKey: SortKey
  readonly label: string
  readonly className: string
  readonly sort: LineSort | null
  readonly onSort: (sort: LineSort | null) => void
  /** Обёртка кнопки, например с пояснением к столбцу. */
  readonly wrap?: (button: ReactNode) => ReactNode
}

const ARIA_SORT = { asc: 'ascending', desc: 'descending' } as const

/** Заголовок столбца, который сортирует таблицу. В карточках на узком экране вместо кнопки остаётся текст для скринридера. */
export function SortableHeader({ sortKey, label, className, sort, onSort, wrap }: SortableHeaderProps) {
  const direction = sort?.key === sortKey ? sort.direction : null
  const button = (
    <button type="button" className="sort-button" title="Сортировать" onClick={() => onSort(nextSort(sort, sortKey))}>
      <svg aria-hidden="true" viewBox="0 0 12 12" className="sort-button__icon">
        <path className={direction === 'asc' ? 'is-active' : undefined} d="M3 5l3-3 3 3" />
        <path className={direction === 'desc' ? 'is-active' : undefined} d="M3 7l3 3 3-3" />
      </svg>
      {label}
    </button>
  )

  return (
    <th role="columnheader" scope="col" className={className} aria-sort={direction ? ARIA_SORT[direction] : 'none'}>
      <span className="m-only">{label}</span>
      {wrap ? wrap(button) : button}
    </th>
  )
}
