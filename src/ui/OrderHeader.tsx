import { useId, useState } from 'react'
import type { Payer } from '../domain/order'
import { DEFAULT_SCENARIO, SCENARIOS, type ScenarioId } from '../domain/scenarios'

interface OrderHeaderProps {
  readonly orderNumber: string
  readonly payer: Payer
  readonly scenario: ScenarioId
  readonly onScenarioChange: (id: ScenarioId) => void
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
              <dt>Плательщик</dt>
              <dd>{payer.name}</dd>
            </div>
            <div>
              <dt>ИНН</dt>
              <dd className="num">{payer.inn}</dd>
            </div>
            <div>
              <dt>КПП</dt>
              <dd className="num">{payer.kpp}</dd>
            </div>
            <div>
              <dt>Адрес</dt>
              <dd>{payer.address}</dd>
            </div>
            <div>
              <dt>Эл. почта</dt>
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
