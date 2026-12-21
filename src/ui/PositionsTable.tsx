import { useState, type Ref } from 'react'
import { sumKopecks, type LineStatus, type OrderLine } from '../domain/order'
import { linesOutsideInvoice, type Snapshot } from '../domain/scenarios'
import { groupByShippingTerm } from '../domain/shipping'
import { sortLines, type LineSort } from '../domain/sorting'
import { amountCopy, LINE_STATUS_LABELS, visibleLines, type LineFilter } from './copy'
import { CopyForExcel } from './CopyForExcel'
import { formatQuantity, formatRub, formatShippingTerm, splitNameParams } from './format'
import { OverallRow } from './OverallRow'
import { ShippingSummary } from './ShippingSummary'
import { ShippingTermHint } from './ShippingTermHint'
import { SortableHeader } from './SortableHeader'
import { SortSelect } from './SortSelect'

interface PositionsTableProps {
  readonly snapshot: Snapshot
  readonly filter: LineFilter
  readonly onFilterChange: (filter: LineFilter) => void
  readonly headingRef: Ref<HTMLHeadingElement>
  /** Номер перехода из сводки: строки результата коротко подсвечиваются. 0 — без подсветки. */
  readonly jump: number
}

const FILTER_ORDER: readonly LineStatus[] = ['matched', 'proposed', 'pending']

function ProductName({ text }: { readonly text: string }) {
  return (
    <span className="name">
      {splitNameParams(text).map((part, index) =>
        part.isParam ? (
          <span key={index} className="param">
            {part.text}
          </span>
        ) : (
          part.text
        ),
      )}
    </span>
  )
}

function Missing({ label }: { readonly label: string }) {
  return (
    <>
      <span aria-hidden="true">—</span>
      <span className="visually-hidden">{label}</span>
    </>
  )
}

function OfferCell({ line }: { readonly line: OrderLine }) {
  if (line.supplierName === null) {
    return <span className="pending-label">Подбираем товар</span>
  }
  return (
    <>
      <ProductName text={line.supplierName} />
      <span className="sku-gap"> </span>
      <span className="sku">
        Арт. <span className="num">{line.supplierSku ?? '—'}</span>
      </span>
      {line.isFictional && <span className="fiction-tag">Вымышленные данные для демо</span>}
    </>
  )
}

function LineRow({ line, hasOffers, isOutsideInvoice }: { readonly line: OrderLine; readonly hasOffers: boolean; readonly isOutsideInvoice: boolean }) {
  const quantity = (
    <td role="cell" className="c-qty num">
      {formatQuantity(line.quantity, line.unit)}
    </td>
  )

  return (
    <tr role="row" className={`line line--${line.status}`}>
      <td role="cell" className="c-num num">
        <span className="m-only" aria-hidden="true">№</span>
        {line.id}
      </td>
      <td role="cell" className="c-request">
        <span className="m-label" aria-hidden="true">
          Вы запросили
        </span>
        <ProductName text={line.clientName} />
      </td>
      {hasOffers ? (
        <>
          <td role="cell" className="c-offer">
            <span className="m-label" aria-hidden="true">
              Предлагаем
            </span>
            <OfferCell line={line} />
          </td>
          {quantity}
          <td role="cell" className={`c-price num${line.unitPriceKopecks === null ? ' is-empty' : ''}`}>
            {line.unitPriceKopecks === null ? <Missing label="Цены пока нет" /> : formatRub(line.unitPriceKopecks)}
          </td>
          <td role="cell" className="c-sum num">
            {line.lineTotalKopecks !== null ? (
              <>
                {formatRub(line.lineTotalKopecks)}
                {isOutsideInvoice && <span className="excluded excluded--below">В счёт не входит</span>}
              </>
            ) : isOutsideInvoice ? (
              <span className="excluded">В счёт не входит</span>
            ) : (
              <Missing label="Суммы пока нет" />
            )}
          </td>
          <td role="cell" className={`c-ship${line.shippingEta === null ? ' is-empty' : ''}`}>
            {line.shippingEta === null ? (
              <Missing label="Срок станет известен после подбора" />
            ) : (
              <>
                <span className="m-only">Отгрузка через </span>
                {formatShippingTerm(line.shippingEta)}
              </>
            )}
          </td>
        </>
      ) : (
        quantity
      )}
    </tr>
  )
}

function filterLabel(filter: Exclude<LineFilter, 'all'>): string {
  if (typeof filter !== 'object') return LINE_STATUS_LABELS[filter]
  return filter.term === null ? 'Срок уточняется' : `Отгрузка через ${formatShippingTerm(filter.term)}`
}

/** Ключ состояния списка: при его смене сбрасываются подсказки, привязанные к прежнему набору строк. */
function filterKey(filter: LineFilter): string {
  return typeof filter === 'object' ? `term:${filter.term ?? ''}` : filter
}

/** Спецификация заявки: сопоставление «Вы запросили» и «Предлагаем», фильтр по статусу и сроку, итог. */
export function PositionsTable({ snapshot, filter, onFilterChange, headingRef, jump }: PositionsTableProps) {
  const { lines } = snapshot
  const hasOffers = lines.some((line) => line.supplierName !== null)
  const isInvoiced = snapshot.invoice.kind === 'issued'
  const [chosenSort, setSort] = useState<LineSort | null>(null)
  const sort = hasOffers || chosenSort?.key === 'quantity' ? chosenSort : null
  const visible = sortLines(visibleLines(lines, filter), sort)
  const filters = FILTER_ORDER.map((status) => ({
    status,
    count: lines.filter((line) => line.status === status).length,
  })).filter(({ count }) => count > 0 && count < lines.length)
  const amount = amountCopy(snapshot)
  const excluded = linesOutsideInvoice(snapshot)
  const groups = groupByShippingTerm(lines)
  const hasTerms = groups.some((group) => group.term !== null)
  const selectedTerm = typeof filter === 'object' ? filter.term : undefined
  const visibleKopecks = sumKopecks(visible)

  return (
    <section className="positions wrap" aria-labelledby="positions-heading">
      <div className="positions__head">
        <h2 id="positions-heading" ref={headingRef} tabIndex={-1} className="positions__title">
          Позиции заявки
        </h2>
        {visible.length > 0 && <CopyForExcel key={`${snapshot.id}:${filterKey(filter)}:${sort?.key}:${sort?.direction}`} lines={visible} />}
        {filters.length > 0 && (
          <div className="filters" role="group" aria-label="Показать позиции">
            <button type="button" className="chip" aria-pressed={filter === 'all'} onClick={() => onFilterChange('all')}>
              Все <span className="chip__count">{lines.length}</span>
            </button>
            {filters.map(({ status, count }) => (
              <button
                key={status}
                type="button"
                className={`chip chip--${status}`}
                aria-pressed={filter === status}
                onClick={() => onFilterChange(status)}
              >
                {LINE_STATUS_LABELS[status]} <span className="chip__count">{count}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {hasTerms && (
        <ShippingSummary
          groups={groups}
          isInvoiced={isInvoiced}
          selectedTerm={selectedTerm}
          onToggle={(term) => onFilterChange(term === selectedTerm ? 'all' : { term })}
        />
      )}

      <SortSelect sort={sort} onSort={setSort} hasOffers={hasOffers} />

      <div className="filter-note" aria-live="polite">
        {filter !== 'all' && (
          <>
            <span>
              <strong className="filter-note__label">{filterLabel(filter)}</strong> · показаны {visible.length} из{' '}
              {lines.length}
              {visibleKopecks > 0 && visible.length < lines.length && (
                <>
                  {' '}
                  · <span className="num">{formatRub(visibleKopecks)}</span> по{' '}
                  {visible.length === 1 ? 'выбранной позиции' : 'выбранным позициям'}
                </>
              )}
            </span>
            <button type="button" className="text-link" onClick={() => onFilterChange('all')}>
              Показать все {lines.length}
            </button>
          </>
        )}
      </div>

      <table className={`lines${hasOffers ? '' : ' lines--request-only'}`} role="table">
        <thead role="rowgroup">
          <tr role="row">
            <th role="columnheader" scope="col" className="c-num">
              №
            </th>
            <th role="columnheader" scope="col" className="c-request">
              Вы запросили
            </th>
            {hasOffers && (
              <th role="columnheader" scope="col" className="c-offer">
                Предлагаем
              </th>
            )}
            <SortableHeader sortKey="quantity" label="Кол-во" className="c-qty" sort={sort} onSort={setSort} />
            {hasOffers && (
              <>
                <SortableHeader sortKey="unitPrice" label="Цена за ед." className="c-price" sort={sort} onSort={setSort} />
                <SortableHeader sortKey="lineTotal" label="Сумма" className="c-sum" sort={sort} onSort={setSort} />
                <SortableHeader
                  sortKey="shipping"
                  label="Отгрузка"
                  className="c-ship"
                  sort={sort}
                  onSort={setSort}
                  wrap={(button) => <ShippingTermHint>{button}</ShippingTermHint>}
                />
              </>
            )}
          </tr>
        </thead>
        <tbody role="rowgroup" key={jump} className={jump > 0 ? 'is-jump' : undefined}>
          {visible.map((line) => (
            <LineRow key={line.id} line={line} hasOffers={hasOffers} isOutsideInvoice={excluded.includes(line)} />
          ))}
        </tbody>
        <tfoot role="rowgroup">
          <OverallRow lines={lines} hasOffers={hasOffers} />
          {amount && (
            <tr role="row" className="total">
              <td role="cell" colSpan={5} className="total__label">
                <span className="total__title">
                  {amount.isPreliminary ? 'Предварительно' : 'Итого по счёту'} {amount.caption}
                </span>
                {excluded.length > 0 && (
                  <span className="total__hint">
                    {excluded.map((line) => `№${line.id}`).join(', ')} в счёт не {excluded.length === 1 ? 'входит' : 'входят'}
                  </span>
                )}
              </td>
              <td role="cell" className="c-sum num total__sum">
                {formatRub(amount.kopecks)}
              </td>
              <td role="cell" className="c-ship total__spacer" aria-hidden="true" />
            </tr>
          )}
        </tfoot>
      </table>
    </section>
  )
}
