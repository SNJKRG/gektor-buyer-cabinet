import type { LineSort } from '../domain/sorting'

interface SortSelectProps {
  readonly sort: LineSort | null
  readonly onSort: (sort: LineSort | null) => void
  /** false, пока подбор не начат: цен, сумм и сроков ещё нет. */
  readonly hasOffers: boolean
}

const SORT_OPTIONS: readonly (LineSort & { readonly label: string })[] = [
  { key: 'lineTotal', direction: 'desc', label: 'Сумма: сначала больше' },
  { key: 'lineTotal', direction: 'asc', label: 'Сумма: сначала меньше' },
  { key: 'unitPrice', direction: 'desc', label: 'Цена за ед.: сначала дороже' },
  { key: 'unitPrice', direction: 'asc', label: 'Цена за ед.: сначала дешевле' },
  { key: 'quantity', direction: 'desc', label: 'Кол-во: сначала больше' },
  { key: 'quantity', direction: 'asc', label: 'Кол-во: сначала меньше' },
  { key: 'shipping', direction: 'asc', label: 'Отгрузка: сначала быстрее' },
  { key: 'shipping', direction: 'desc', label: 'Отгрузка: сначала дольше' },
]

function optionValue({ key, direction }: LineSort): string {
  return `${key}:${direction}`
}

/** Сортировка для узкого экрана, где у таблицы нет заголовков столбцов. */
export function SortSelect({ sort, onSort, hasOffers }: SortSelectProps) {
  const options = SORT_OPTIONS.filter(({ key }) => hasOffers || key === 'quantity')
  const select = (value: string) => {
    const option = options.find((item) => optionValue(item) === value)
    onSort(option ? { key: option.key, direction: option.direction } : null)
  }

  return (
    <label className="sort-select">
      Сортировка
      <select value={sort ? optionValue(sort) : ''} onChange={(event) => select(event.target.value)}>
        <option value="">Как в заявке</option>
        {options.map((option) => (
          <option key={optionValue(option)} value={optionValue(option)}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  )
}
