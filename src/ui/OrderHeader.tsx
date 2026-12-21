import { useId, useState } from 'react'
import type { Payer } from '../domain/order'
import { DEFAULT_SCENARIO, SCENARIOS, type ScenarioId } from '../domain/scenarios'

interface OrderHeaderProps {
  readonly orderNumber: string
  readonly payer: Payer
  readonly scenario: ScenarioId
  readonly onScenarioChange: (id: ScenarioId) => void
}

/** Контуры иконок реквизитов в сетке 16×16. */
const PAYER_ICONS = {
  name: 'M3 13.5v-11h7v11M10 6.5h3v7M1.5 13.5h13M5.5 5.5h2M5.5 8h2M5.5 10.5h2',
  inn: 'M1.5 3.5h13v9h-13zM4 6.5h3v3H4zM9.5 6.5H12M9.5 9.5H12',
  kpp: 'M3.5 1.5h6l3 3v10h-9zM9.5 1.5v3h3M6 8h4M6 11h4',
  address: 'M8 14.5S3 10 3 6.5a5 5 0 0 1 10 0C13 10 8 14.5 8 14.5ZM8 8.25a1.75 1.75 0 1 0 0-3.5 1.75 1.75 0 0 0 0 3.5Z',
  email: 'M1.5 3.5h13v9h-13zM1.5 4.5 8 9l6.5-4.5',
} as const

/** Иконка реквизита, декоративная: смысл несёт подпись рядом. */
function PayerIcon({ name }: { readonly name: keyof typeof PAYER_ICONS }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className="payer-panel__icon">
      <path d={PAYER_ICONS[name]} fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
    </svg>
  )
}

/** Шапка заявки: номер, плательщик с раскрываемыми реквизитами и демо-переключатель. */
export function OrderHeader({ orderNumber, payer, scenario, onScenarioChange }: OrderHeaderProps) {
  const [isPayerOpen, setPayerOpen] = useState(false)
  const payerPanelId = useId()

  return (
    <header className="masthead">
      <div className="wrap title-block">
        <h1>Заявка №{orderNumber}</h1>
        <div className="payer">
          <span className="payer__name">
            <span className="visually-hidden">Плательщик: </span>
            {payer.name}
          </span>
          <button
            type="button"
            className="payer__toggle"
            aria-expanded={isPayerOpen}
            aria-controls={payerPanelId}
            onClick={() => setPayerOpen((open) => !open)}
          >
            {isPayerOpen ? 'Скрыть реквизиты' : 'Реквизиты'}
            <svg aria-hidden="true" viewBox="0 0 12 12" className="chevron">
              <path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
            </svg>
          </button>
        </div>
        <div id={payerPanelId} className="payer-panel" hidden={!isPayerOpen}>
          <dl>
            <div>
              <dt>
                <PayerIcon name="name" />
                Плательщик
              </dt>
              <dd>{payer.name}</dd>
            </div>
            <div>
              <dt>
                <PayerIcon name="inn" />
                ИНН
              </dt>
              <dd className="num">{payer.inn}</dd>
            </div>
            <div>
              <dt>
                <PayerIcon name="kpp" />
                КПП
              </dt>
              <dd className="num">{payer.kpp}</dd>
            </div>
            <div>
              <dt>
                <PayerIcon name="address" />
                Адрес
              </dt>
              <dd>{payer.address}</dd>
            </div>
            <div>
              <dt>
                <PayerIcon name="email" />
                Эл. почта
              </dt>
              <dd>
                <a href={`mailto:${payer.email}`}>{payer.email}</a>
              </dd>
            </div>
          </dl>
          <p className="payer-panel__note">{payer.note}</p>
        </div>
        <label className="demo-switch">
          <span className="demo-switch__label">
            Демо<span className="demo-switch__long">-сценарий</span>
          </span>
          <select aria-label="Демо-сценарий" value={scenario} onChange={(event) => onScenarioChange(event.target.value as ScenarioId)}>
            {SCENARIOS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.title}
                {item.id === DEFAULT_SCENARIO ? ' · исходная' : ''}
              </option>
            ))}
          </select>
        </label>
      </div>
      {scenario !== DEFAULT_SCENARIO && (
        <div className="wrap">
          <div className="demo-banner" role="status">
            <p>Демо-пример для проверки интерфейса. Исходная заявка не изменена.</p>
            <button type="button" className="link-button" onClick={() => onScenarioChange(DEFAULT_SCENARIO)}>
              Вернуть исходную заявку
            </button>
          </div>
        </div>
      )}
    </header>
  )
}
