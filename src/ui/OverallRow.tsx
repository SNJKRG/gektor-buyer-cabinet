import { pricedLines, quantityByUnit, sumKopecks, type LineStatus, type OrderLine } from '../domain/order'
import { formatLineNumbers, groupByShippingTerm, longestShippingTerm } from '../domain/shipping'
import { LINE_STATUS_LABELS, POSITION_FORMS } from './copy'
import { formatQuantity, formatRub, formatShippingTerm, plural } from './format'

interface OverallRowProps {
  readonly lines: readonly OrderLine[]
  /** false, пока подбор не начат: в таблице нет столбцов предложения. */
  readonly hasOffers: boolean
}

const STATUS_ORDER: readonly LineStatus[] = ['matched', 'proposed', 'pending']

function MobileLabel({ text }: { readonly text: string }) {
  return (
    <span className="m-label" aria-hidden="true">
      {text}
    </span>
  )
}

/**
 * Строка «Всего в заявке»: итог под каждым столбцом по всем позициям, независимо от фильтра и состава счёта.
 * Пока у части позиций нет цены, вместо общей суммы называет эти позиции.
 */
export function OverallRow({ lines, hasOffers }: OverallRowProps) {
  const statuses = STATUS_ORDER.map((status) => ({
    status,
    count: lines.filter((line) => line.status === status).length,
  })).filter(({ count }) => count > 0)
  const priced = pricedLines(lines)
  const unpriced = lines.filter((line) => !priced.includes(line))
  const longestTerm = longestShippingTerm(lines)
  const hasUnknownTerm = groupByShippingTerm(lines).some((group) => group.term === null)

  return (
    <tr role="row" className="overall">
      <td role="cell" colSpan={2} className="overall__title">
        Всего в заявке
        <span className="overall__hint">
          {lines.length} {plural(lines.length, POSITION_FORMS)}
        </span>
      </td>
      {hasOffers && (
        <td role="cell">
          <MobileLabel text="Подбор" />
          {statuses.map(({ status, count }) => (
            <span key={status} className="overall__status">
              {LINE_STATUS_LABELS[status]} <strong className="num">{count}</strong>
            </span>
          ))}
        </td>
      )}
      <td role="cell" className="overall__qty num">
        <MobileLabel text="Количество" />
        {[...quantityByUnit(lines)].map(([unit, quantity]) => (
          <span key={unit} className="overall__value">
            {formatQuantity(quantity, unit)}
          </span>
        ))}
      </td>
      {hasOffers && (
        <>
          <td role="cell" className="overall__spacer" aria-hidden="true" />
          <td role="cell" className="overall__sum num">
            <MobileLabel text="Сумма по всем позициям" />
            {unpriced.length === 0 ? (
              <span className="overall__value">{formatRub(sumKopecks(lines))}</span>
            ) : (
              <span className="excluded">{formatLineNumbers(unpriced.map((line) => line.id))} без цены</span>
            )}
          </td>
          <td role="cell" className="overall__ship">
            <MobileLabel text="Отгрузка" />
            {longestTerm !== null && (
              <>
                <span className="overall__value">{formatShippingTerm(longestTerm)}</span>
                <span className="overall__hint">{hasUnknownTerm ? 'самый долгий из известных' : 'самый долгий срок'}</span>
              </>
            )}
          </td>
        </>
      )}
    </tr>
  )
}
