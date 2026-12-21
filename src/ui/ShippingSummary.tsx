import type { ShippingGroup } from '../domain/shipping'
import { formatLineNumbers } from '../domain/shipping'
import { POSITION_FORMS } from './copy'
import { formatRub, formatShippingTerm, plural } from './format'

interface ShippingSummaryProps {
  readonly groups: readonly ShippingGroup[]
  readonly isInvoiced: boolean
  /** Срок, по которому сейчас отфильтрован список; undefined — список не ограничен сроком. */
  readonly selectedTerm: string | null | undefined
  readonly onToggle: (term: string | null) => void
}

/** Грузовик у известного срока, часы у неизвестного. Декоративная: смысл несёт текст рядом. */
function TermIcon({ isKnown }: { readonly isKnown: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className="ship-group__icon">
      <path
        d={
          isKnown
            ? 'M2.75 11.5H1v-8h8.5v8H5.75M9.5 6h3L15 8.5v3h-1.25M10.75 11.5H9.5M5.75 11.75a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0ZM13.75 11.75a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Z'
            : 'M14 8A6 6 0 1 1 2 8a6 6 0 0 1 12 0ZM8 4.5V8l2.5 1.5'
        }
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/** Воронка: карточка отфильтрует список. Крестик: повторное нажатие снимет фильтр. */
function FilterMark({ isActive }: { readonly isActive: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className="ship-group__mark">
      <path
        d={isActive ? 'm4 4 8 8M12 4l-8 8' : 'M2.5 3.5h11L9.5 8.25v4.25l-3-1.5V8.25z'}
        fill="none"
        stroke="currentColor"
        strokeWidth={isActive ? 1.8 : 1.3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function groupSum(group: ShippingGroup, isInvoiced: boolean) {
  if (group.pricedKopecks > 0) return <span className="num">{formatRub(group.pricedKopecks)}</span>
  return <span className="ship-group__none">{isInvoiced ? 'В счёт не входит' : 'Цены пока нет'}</span>
}

/** Карточки сроков отгрузки: позиции и сумма по каждому сроку. Нажатие фильтрует список, повторное снимает фильтр. */
export function ShippingSummary({ groups, isInvoiced, selectedTerm, onToggle }: ShippingSummaryProps) {
  return (
    <div className="ship-summary">
      <h3 className="ship-summary__title">
        Сроки отгрузки после оплаты <span className="ship-summary__note">Время доставки не входит</span>
      </h3>
      <ul className="ship-groups">
        {groups.map((group) => {
          const count = group.lines.length
          const isActive = selectedTerm === group.term
          return (
            <li key={group.term ?? 'unknown'}>
              <button
                type="button"
                className={`ship-group${group.term === null ? ' ship-group--unknown' : ''}`}
                aria-pressed={isActive}
                title={isActive ? 'Снять фильтр' : 'Показать только эти позиции'}
                onClick={() => onToggle(group.term)}
              >
                <TermIcon isKnown={group.term !== null} />
                <span className="ship-group__term">
                  {group.term === null ? 'Срок уточняется' : formatShippingTerm(group.term)}
                </span>
                <span className="ship-group__sum">{groupSum(group, isInvoiced)}</span>
                <span className="ship-group__lines">
                  {count} {plural(count, POSITION_FORMS)}, {formatLineNumbers(group.lines.map((line) => line.id))}
                </span>
                <FilterMark isActive={isActive} />
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
