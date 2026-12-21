import { useState, type Ref } from 'react'
import type { OrderLine } from '../domain/order'
import { linesOutsideInvoice, type Snapshot } from '../domain/scenarios'
import { groupByShippingTerm } from '../domain/shipping'
import { sortLines, type LineSort } from '../domain/sorting'
import { amountCopy, LINE_STATUS_LABELS, LINE_STATUS_ORDER, visibleLines, type LineFilter } from './copy'
import { CopyForExcel } from './CopyForExcel'
import { formatQuantity, formatRub, formatShippingTerm, splitNameParams } from './format'
import { ShippingSummary } from './ShippingSummary'
import { SortableHeader } from './SortableHeader'
import { SortSelect } from './SortSelect'
import { OverallRow, SelectionRow } from './TotalRows'

interface PositionsTableProps {
  readonly snapshot: Snapshot
  readonly filter: LineFilter
  readonly onFilterChange: (filter: LineFilter) => void
  readonly headingRef: Ref<HTMLHeadingElement>
  /** Номер перехода из сводки: строки результата коротко подсвечиваются. 0 — без подсветки. */
  readonly jump: number
}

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
    return <span className="pending-label">{line.isReplacement ? 'Подбираем замену' : 'Подбираем товар'}</span>
  }
  return (
    <>
      <ProductName text={line.supplierName} />
      {line.supplierSku !== null && <span className="sku num">Арт. {line.supplierSku}</span>}
      {line.status !== 'matched' && <span className="line-status">{LINE_STATUS_LABELS[line.status]}</span>}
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
                <span className="m-only"> после{'\u00A0'}оплаты</span>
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

/** Спецификация заявки: сопоставление «Вы запросили» и «Предлагаем», фильтр по статусу и сроку, итог. */
export function PositionsTable({ snapshot, filter, onFilterChange, headingRef, jump }: PositionsTableProps) {
  const { lines } = snapshot
  const hasOffers = lines.some((line) => line.supplierName !== null)
  const isInvoiced = snapshot.invoice.kind === 'issued'
  const [sort, setSort] = useState<LineSort | null>(null)
  const visible = sortLines(visibleLines(lines, filter), sort)
  const filters = LINE_STATUS_ORDER.map((status) => ({
    status,
    count: lines.filter((line) => line.status === status).length,
  })).filter(({ count }) => count > 0 && count < lines.length)
  const amount = amountCopy(snapshot)
  const excluded = linesOutsideInvoice(snapshot)
  const groups = groupByShippingTerm(lines)
  const hasTerms = groups.some((group) => group.term !== null)
  const selectedTerm = typeof filter === 'object' ? filter.term : undefined
  /** Меняется вместе с составом, порядком и статусами строк: сообщение о копировании не переживает прежний список. */
  const visibleKey = visible.map((line) => `${line.id}:${line.status}`).join()

  return (
    <section className="positions wrap" aria-labelledby="positions-heading">
      <div className="positions__head">
        <h2 id="positions-heading" ref={headingRef} tabIndex={-1} className="positions__title">
          Позиции заявки
        </h2>
        <CopyForExcel key={visibleKey} lines={visible} />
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
              <strong className="filter-note__label">{filterLabel(filter)}</strong> · {visible.length} из {lines.length}
            </span>
            <button type="button" className="text-link" onClick={() => onFilterChange('all')}>
              Показать все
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
                  note="после оплаты"
                />
              </>
            )}
          </tr>
        </thead>
        <tbody role="rowgroup" key={`${jump}/${visibleKey}`} className={jump > 0 ? 'is-jump' : undefined}>
          {visible.map((line) => (
            <LineRow key={line.id} line={line} hasOffers={hasOffers} isOutsideInvoice={excluded.includes(line)} />
          ))}
        </tbody>
        <tfoot role="rowgroup">
          {visible.length < lines.length && <SelectionRow lines={visible} totalCount={lines.length} hasOffers={hasOffers} />}
          <OverallRow lines={lines} hasOffers={hasOffers} />
          {amount && (
            <tr role="row" className="total">
              <td role="cell" colSpan={5} className="total__label">
                {amount.isPreliminary ? 'Предварительно' : 'Действующий счёт'} {amount.caption}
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
