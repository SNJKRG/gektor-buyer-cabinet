import { useId, useRef, type PointerEvent, type ReactNode, type ToggleEvent } from 'react'

/** Ставит поповер под кнопку в координатах документа: так он прокручивается вместе с ней. */
function placeUnder(button: HTMLElement | null, popover: HTMLElement): void {
  if (!button) return
  const { left, bottom } = button.getBoundingClientRect()
  popover.style.setProperty('--anchor-left', `${left + window.scrollX}px`)
  popover.style.top = `${bottom + window.scrollY}px`
}

/**
 * Подпись «Отгрузка» с пояснением, от чего считается срок. Открывается наведением мыши, касанием или с клавиатуры;
 * Esc и нажатие мимо закрывают его средствами браузера.
 *
 * @param children элемент вместо подписи со своим действием; тогда поповер по нажатию открывает только значок
 */
export function ShippingTermHint({ children }: { readonly children?: ReactNode }) {
  const popoverId = useId()
  const buttonRef = useRef<HTMLButtonElement>(null)
  const popoverRef = useRef<HTMLSpanElement>(null)

  const toggleOnHover = (event: PointerEvent, isOpen: boolean) => {
    if (event.pointerType === 'mouse') popoverRef.current?.togglePopover(isOpen)
  }

  return (
    <span
      className="term-hint"
      onPointerEnter={(event) => toggleOnHover(event, true)}
      onPointerLeave={(event) => toggleOnHover(event, false)}
    >
      {children}
      <button
        ref={buttonRef}
        type="button"
        className="term-hint__button"
        popoverTarget={popoverId}
        aria-label={children ? 'Как считается срок отгрузки' : undefined}
      >
        {!children && 'Отгрузка'}
        <svg aria-hidden="true" viewBox="0 0 16 16" className="term-hint__icon">
          <path d="M14 8A6 6 0 1 1 2 8a6 6 0 0 1 12 0ZM8 7.25v3.5M8 5v.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      </button>
      <span
        ref={popoverRef}
        id={popoverId}
        popover="auto"
        className="term-hint__popover"
        onBeforeToggle={(event: ToggleEvent<HTMLSpanElement>) => placeUnder(buttonRef.current, event.currentTarget)}
      >
        Срок считается со дня оплаты. Это ориентир из предложения, доставка в него не входит.
      </span>
    </span>
  )
}
