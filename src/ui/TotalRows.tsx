import { pricedLines, quantityByUnit, sumKopecks, type LineStatus, type OrderLine } from '../domain/order'
import { formatLineNumbers, linesWithShippingTerm, longestShippingTerm } from '../domain/shipping'
import { LINE_STATUS_LABELS, LINE_STATUS_ORDER, POSITION_FORMS } from './copy'
import { formatQuantity, formatRub, formatShippingTerm, plural } from './format'

interface SummaryRowProps {
  readonly lines: readonly OrderLine[]
  /** false, пока подбор не начат: в таблице нет столбцов предложения. */
  readonly hasOffers: boolean
}

function MobileLabel({ text }: { readonly text: string }) {
  return (
    <span className="m-label" aria-hidden="true">
      {text}
    </span>
  )
}

function QuantityCell({ lines }: { readonly lines: readonly OrderLine[] }) {
  return (
    <td role="cell" className="overall__qty num">
      <MobileLabel text="Количество" />
      {[...quantityByUnit(lines)].map(([unit, quantity]) => (
        <span key={unit} className="overall__value">
          {formatQuantity(quantity, unit)}
        </span>
      ))}
    </td>
  )
}

/** Подытог показанных строк. Стоит сразу под ними и отделён от итогов всей заявки. */
export function SelectionRow({ lines, totalCount, hasOffers }: SummaryRowProps & { readonly totalCount: number }) {
  const kopecks = sumKopecks(lines)

  return (
    <tr role="row" className="selection">
      <td role="cell" colSpan={hasOffers ? 3 : 2} className="overall__title">
        Показано {lines.length} из {totalCount}
      </td>
      <QuantityCell lines={lines} />
      {hasOffers && (
        <>
          <td role="cell" className="overall__spacer" aria-hidden="true" />
          <td role="cell" className="overall__sum num">
            <MobileLabel text="Сумма показанных" />
            {kopecks > 0 ? <span className="overall__value">{formatRub(kopecks)}</span> : 'Цены пока нет'}
          </td>
          <td role="cell" className="overall__spacer" aria-hidden="true" />
        </>
      )}
    </tr>
  )
}

function offerStage(lines: readonly OrderLine[]): string | null {
  const has = (status: LineStatus) => lines.some((line) => line.status === status)
  if (has('proposed')) return 'предварительно'
  return has('agreed') ? 'согласовано' : null
}

/**
 * Строка «Вся заявка»: итог под каждым столбцом по всем позициям, независимо от фильтра и состава счёта.
 * Пока у части позиций нет цены, вместо общей суммы называет эти позиции.
 */
export function OverallRow({ lines, hasOffers }: SummaryRowProps) {
  const statuses = LINE_STATUS_ORDER.map((status) => ({
    status,
    count: lines.filter((line) => line.status === status).length,
  })).filter(({ count }) => count > 0)
  const priced = pricedLines(lines)
  const unpriced = lines.filter((line) => !priced.includes(line))
  const longestTerm = longestShippingTerm(lines)
  const withoutTerm = linesWithShippingTerm(lines, null)
  const stage = offerStage(lines)

  return (
    <tr role="row" className="overall">
      <td role="cell" colSpan={2} className="overall__title">
        Вся заявка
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
      <QuantityCell lines={lines} />
      {hasOffers && (
        <>
          <td role="cell" className="overall__spacer" aria-hidden="true" />
          <td role="cell" className="overall__sum num">
            <MobileLabel text="Сумма заявки" />
            {unpriced.length === 0 ? (
              <>
                <span className="overall__value">{formatRub(sumKopecks(lines))}</span>
                {stage && <span className="overall__hint">{stage}</span>}
              </>
            ) : (
              <span className="overall__unpriced">{formatLineNumbers(unpriced.map((line) => line.id))} без цены</span>
            )}
          </td>
          <td role="cell" className="overall__ship">
            <MobileLabel text="Отгрузка после оплаты" />
            {longestTerm !== null && (
              <>
                <span className="overall__value">{formatShippingTerm(longestTerm)}</span>
                <span className="overall__hint">максимум{withoutTerm.length > 0 && `, без\u00A0${formatLineNumbers(withoutTerm.map((line) => line.id))}`}</span>
              </>
            )}
          </td>
        </>
      )}
    </tr>
  )
}
