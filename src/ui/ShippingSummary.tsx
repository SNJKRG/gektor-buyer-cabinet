import type { ShippingGroup } from '../domain/shipping'
import { formatLineNumbers } from '../domain/shipping'
import { POSITION_FORMS } from './copy'
import { formatRub, formatShippingTerm, plural } from './format'

interface ShippingSummaryProps {
  readonly id: string
  readonly hidden: boolean
  readonly groups: readonly ShippingGroup[]
  readonly isInvoiced: boolean
  /** Срок, по которому сейчас отфильтрован список; undefined — список не ограничен сроком. */
  readonly selectedTerm: string | null | undefined
  readonly onSelect: (term: string | null) => void
}

function groupSum(group: ShippingGroup, isInvoiced: boolean) {
  if (group.pricedKopecks > 0) return <span className="num">{formatRub(group.pricedKopecks)}</span>
  return <span className="ship-group__none">{isInvoiced ? 'В счёт не входит' : 'Цены пока нет'}</span>
}

/** Раскрываемая сводка «Отгрузка после оплаты»: позиции и сумма по каждому указанному сроку; строка фильтрует список. */
export function ShippingSummary({ id, hidden, groups, isInvoiced, selectedTerm, onSelect }: ShippingSummaryProps) {
  return (
    <div id={id} className="ship-summary" hidden={hidden}>
      <h3 className="ship-summary__title">Отгрузка после оплаты</h3>
      <ul className="ship-groups">
        {groups.map((group) => {
          const count = group.lines.length
          return (
            <li key={group.term ?? 'unknown'}>
              <button
                type="button"
                className="ship-group"
                aria-pressed={selectedTerm === group.term}
                onClick={() => onSelect(group.term)}
              >
                <span className="ship-group__term">
                  {group.term === null ? 'Срок уточняется' : formatShippingTerm(group.term)}
                </span>
                <span className="ship-group__lines">
                  {count} {plural(count, POSITION_FORMS)}, {formatLineNumbers(group.lines.map((line) => line.id))}
                </span>
                <span className="ship-group__sum">{groupSum(group, isInvoiced)}</span>
              </button>
            </li>
          )
        })}
      </ul>
      <p className="ship-summary__note">Ориентир из предложения: срок считается со дня оплаты и не включает доставку.</p>
    </div>
  )
}
