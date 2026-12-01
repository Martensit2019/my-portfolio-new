// Только Playwright: документ согласия для проверки интерфейса без подключения к БД.
// Эта подмена не попадает в приложение и не подтверждает настоящее сохранение.
export async function mockLeadConsent(page) {
  await page.route('**/api/v1/consent', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ version: 'browser-test-v1', content: 'Тестовое согласие для проверки интерфейса на синтетических данных.', isTest: true }) }))
}
