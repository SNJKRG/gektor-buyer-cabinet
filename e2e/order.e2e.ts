import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { expect, test as base, type Page } from '@playwright/test'

const PDF_SIZE = 79_481
const PDF_SHA256 = '2ef1a0789df8505bd1e3615409a79b0af3f1978f07ba7931021730a383d8c7fd'

/** Открывает заявку и роняет тест, если в консоли есть ошибки или предупреждения. */
const test = base.extend<{ order: Page }>({
  order: async ({ page }, provide) => {
    const problems: string[] = []
    page.on('console', (message) => {
      if (['error', 'warning'].includes(message.type())) problems.push(message.text())
    })
    page.on('pageerror', (error) => problems.push(error.message))
    await page.goto('./')
    await provide(page)
    expect(problems).toEqual([])
  },
})

const rows = (page: Page) => page.locator('tbody tr')
const row10 = (page: Page) => rows(page).filter({ hasText: 'Тройник DN160/110' })
const status = (page: Page) => page.locator('.summary__status')
const currentStep = (page: Page) => page.locator('[aria-current="step"]')
const overallRow = (page: Page) => page.getByRole('row', { name: /Вся заявка/ })
const chooseScenario = (page: Page, title: string) => page.getByLabel('Демо-сценарий').selectOption({ label: title })
const REVIEW = 'Предложение на согласовании'

test('исходная заявка: 10 строк, №10 без цены, счёт на 9 позиций', async ({ order }) => {
  await expect(rows(order)).toHaveCount(10)
  await expect(order.getByRole('heading', { name: 'Подобрали 9 из 10 позиций' })).toBeVisible()
  await expect(row10(order)).toContainText('Подбираем товар')
  await expect(row10(order)).not.toContainText('₽')
  await expect(order.locator('.invoice')).toContainText(/131\s786\s₽ за 9 позиций/)
  await expect(order.getByRole('heading', { name: /Сроки отгрузки после оплаты/ })).toBeVisible()
})

test('кнопка скачивает исходный PDF без изменений', async ({ order }) => {
  const [download] = await Promise.all([
    order.waitForEvent('download'),
    order.locator('.invoice').getByRole('link', { name: 'Скачать счёт · PDF' }).click(),
  ])
  expect(download.suggestedFilename()).toBe('invoice-DEMO-853933.pdf')
  const file = await readFile(await download.path())
  expect(file.byteLength).toBe(PDF_SIZE)
  expect(createHash('sha256').update(file).digest('hex')).toBe(PDF_SHA256)
})

test('«Подходит»: №10 согласована, счёт прежний, ответ можно изменить', async ({ order }) => {
  await chooseScenario(order, REVIEW)
  await expect(currentStep(order)).toContainText('Согласование предложения')
  await order.getByRole('button', { name: 'Подходит' }).click()

  await expect(order.getByRole('heading', { name: 'Позиция №10 согласована' })).toBeFocused()
  await expect(status(order)).toContainText(/138\s346\s₽/)
  await expect(status(order)).toContainText('обновлённый счёт, в этом демо он не формируется')
  await expect(order.getByRole('button', { name: 'Подходит' })).toHaveCount(0)
  await expect(row10(order)).toContainText('Согласовано')
  await expect(order.locator('.invoice__sum')).toHaveText(/131\s786\s₽/)
  await expect(overallRow(order)).toContainText(/138\s346\s₽/)

  await order.getByRole('button', { name: 'Изменить ответ' }).click()
  await expect(order.getByRole('button', { name: 'Нужна замена' })).toBeVisible()
  await expect(row10(order)).toContainText('Ждёт ответа')
})

test('«Нужна замена»: цена, срок и фильтр возвращаются к подбору', async ({ order }) => {
  await chooseScenario(order, REVIEW)
  await order.getByRole('button', { name: /^Ждёт ответа/ }).click()
  await expect(rows(order)).toHaveCount(1)
  await order.getByRole('button', { name: 'Нужна замена' }).click()

  await expect(rows(order)).toHaveCount(10)
  await expect(currentStep(order)).toContainText('Подбор товаров')
  await expect(order.getByRole('heading', { name: 'Подобрали 9 из 10 позиций' })).toBeVisible()
  await expect(row10(order)).toContainText('Подбираем замену')
  await expect(row10(order)).not.toContainText('₽')
  await expect(order.getByRole('button', { name: /^Срок уточняется/ })).toContainText('1 позиция, №10')
  await expect(order.getByRole('button', { name: /^5–.*7 рабочих дней/ })).toContainText(/65\s942\s₽/)
  await expect(order.locator('body')).not.toContainText(/138\s346/)

  await chooseScenario(order, 'Идёт подбор')
  await chooseScenario(order, REVIEW)
  await expect(row10(order)).toContainText('Ждёт ответа')
})

test('оплата не двигает этап и объясняет статус в PDF', async ({ order }) => {
  await expect(currentStep(order)).toContainText('Подбор товаров')
  await chooseScenario(order, 'Счёт оплачен, подбор продолжается')
  await expect(order.locator('.pay-status')).toHaveText('Оплачен')
  await expect(currentStep(order)).toContainText('Подбор товаров')
  await expect(order.locator('.invoice')).toContainText('В PDF указано «не оплачено»')
  await order.getByRole('button', { name: 'Сбросить' }).click()
  await expect(order.locator('.pay-status')).toHaveText('Не оплачен')
})

test('карточка срока фильтрует список, но не итоги', async ({ order }) => {
  const card = order.getByRole('button', { name: /^5–.*7 рабочих дней/ })
  await card.click()
  await expect(card).toHaveAttribute('aria-pressed', 'true')
  await expect(rows(order)).toHaveCount(2)
  await expect(order.locator('.filter-note')).toContainText('· 2 из 10')
  await expect(order.getByRole('row', { name: /Показано 2 из 10/ })).toContainText(/65\s942\s₽/)
  await expect(order.locator('.total')).toContainText(/131\s786\s₽/)
  await card.click()
  await expect(rows(order)).toHaveCount(10)
})

test('переход к №10 показывает и подсвечивает её', async ({ order }) => {
  await order.getByRole('button', { name: 'Показать позицию №10' }).click()
  await expect(rows(order)).toHaveCount(1)
  await expect(order.locator('tbody')).toHaveClass('is-jump')
  await expect(order.getByRole('heading', { name: 'Позиции заявки' })).toBeInViewport()
  await expect(order.locator('.filter-note')).toContainText('В подборе · 1 из 10')
})

test.describe('десктоп', () => {
  test.skip(({ isMobile }) => isMobile, 'заголовки столбцов и буфер обмена проверяются в Chromium')

  test('ни на одной ширине нет горизонтальной прокрутки; 640 px — это 1280 при масштабе 200%', async ({ order }) => {
    const scenarios = await order.getByLabel('Демо-сценарий').locator('option').evaluateAll((options) => options.map((o) => (o as HTMLOptionElement).value))
    for (const width of [320, 375, 390, 430, 640, 720, 768, 1024, 1280, 1920]) {
      await order.setViewportSize({ width, height: 800 })
      for (const scenario of scenarios) {
        await order.getByLabel('Демо-сценарий').selectOption(scenario)
        const overflow = await order.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
        expect(overflow, `${width} px, ${scenario}`).toBe(0)
      }
    }
  })

  test('в буфер попадают видимые строки в текущем порядке', async ({ order, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    const copiedIds = async () => {
      const text = await order.evaluate(() => navigator.clipboard.readText())
      return text.split('\r\n').slice(1).map((line) => line.split('\t')[0])
    }
    const shownIds = () => order.locator('tbody .c-num').allTextContents()

    await order.getByRole('button', { name: 'Копировать для Excel (10)' }).click()
    await expect(order.getByRole('button', { name: 'Скопировано 10 позиций' })).toBeVisible()
    expect(await copiedIds()).toHaveLength(10)

    await order.getByRole('button', { name: 'Сумма', exact: true }).click()
    await expect(order.getByRole('columnheader', { name: 'Сумма' })).toHaveAttribute('aria-sort', 'descending')
    await order.getByRole('button', { name: /^Подобрано/ }).click()
    await order.getByRole('button', { name: 'Копировать для Excel (9)' }).click()
    await expect(order.getByRole('button', { name: 'Скопировано 9 позиций' })).toBeVisible()
    expect(await copiedIds()).toEqual((await shownIds()).map((id) => id.replace('№', '')))
  })

  test('без доступа к буферу показывает текст для ручного копирования', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('запрещено')) } })
    })
    await page.goto('./')
    await page.getByRole('button', { name: 'Копировать для Excel (10)' }).click()
    await expect(page.getByLabel(/Выделите текст/)).toHaveValue(/Тройник DN160\/110 45°/)
  })

  test('ответ на предложение доступен с клавиатуры', async ({ order }) => {
    await chooseScenario(order, REVIEW)
    await order.getByRole('button', { name: 'Подходит' }).focus()
    await order.keyboard.press('Tab')
    await expect(order.getByRole('button', { name: 'Нужна замена' })).toBeFocused()
    await order.keyboard.press('Enter')
    await expect(order.getByRole('heading', { name: 'Подобрали 9 из 10 позиций' })).toBeFocused()
  })
})

test.describe('телефон', () => {
  test.skip(({ isMobile }) => !isMobile, 'нижняя панель есть только на узком экране')

  test('срок в карточке назван целиком', async ({ order }) => {
    await expect(rows(order).first().locator('.c-ship')).toHaveText(/^Отгрузка через 2–.?3\sрабочих\sдня после\sоплаты$/)
  })

  test('нижняя панель появляется, когда счёт ушёл с экрана, и не закрывает итог', async ({ order }) => {
    const dock = order.locator('.dock')
    await expect(dock).toBeHidden()
    await order.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }))
    await expect(dock).toBeInViewport({ ratio: 1 })
    const total = (await order.locator('.total').boundingBox())!
    const panel = (await dock.boundingBox())!
    expect(total.y + total.height).toBeLessThanOrEqual(panel.y)
  })
})
