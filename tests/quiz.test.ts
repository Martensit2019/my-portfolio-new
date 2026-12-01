import { describe, expect, it, vi } from 'vitest'
import { formatQuizPlan, formatQuizSummary, getQuizQuestions, getQuizRecommendation, quizBranches, quizEntry, selectQuizAnswer } from '../app/data/quiz'
import { leadTypes } from '../app/utils/lead-intent'
import { deliverLead, validateLead } from '../server/utils/leads'

const leads = ['Нужны обращения от клиентов', 'Одну услугу', 'Реклама', 'Оставить заявку', 'Только идея']
const presentation = ['Нужно представить компанию, услуги или продукт', 'Партнёры', 'Как работает продукт', 'Несколько направлений', 'Презентация']
const improvement = ['Сайт уже есть, но его нужно улучшить', 'Неудобно на телефоне', 'Обращение не отправляется', 'Готов рассмотреть переработку', 'Частично']
const automation = ['Хочу сократить ручную работу', 'Переносить данные', 'Несколько сервисов', 'Сотрудники', 'Ежедневно']
const developer = ['Нужен разработчик для готовой задачи', 'Подключить API', 'Документация API', 'Подключение к команде', 'Есть конкретная дата']

describe('Пути квиза', () => {
  it('начинает с общей задачи и показывает четыре вопроса выбранного пути', () => {
    expect(getQuizQuestions([])).toEqual([quizEntry])
    expect(quizEntry.options).toHaveLength(5)
    for (const branch of quizEntry.options) {
      const questions = getQuizQuestions([branch])
      expect(questions).toHaveLength(5)
      expect(questions.slice(1)).toEqual(quizBranches[branch])
    }
    expect(getQuizQuestions(leads)[1]?.title).not.toBe(getQuizQuestions(automation)[1]?.title)
  })
  it('сбрасывает ответы старого пути, сохраняя ответы при повторном выборе того же пути', () => {
    expect(selectQuizAnswer(leads, 0, automation[0]!)).toEqual([automation[0]])
    expect(selectQuizAnswer(leads, 0, leads[0]!)).toEqual(leads)
    expect(selectQuizAnswer(leads, 1, 'Telegram')).toEqual(leads)
    expect(selectQuizAnswer(leads, 1, 'Несколько услуг')).toEqual([leads[0], 'Несколько услуг', ...leads.slice(2)])
    expect(leads[1]).toBe('Одну услугу')
  })
  it('подбирает лендинг, страницы услуг или каталог и учитывает трафик и главное действие', () => {
    expect(getQuizRecommendation(leads).title).toContain('Лендинг')
    expect(getQuizRecommendation([leads[0]!, 'Несколько услуг', 'Поиск', 'Записаться', 'Действующий сайт'])).toMatchObject({
      title: 'Сайт с отдельными страницами услуг',
      includes: expect.arrayContaining(['Сценарий записи и подтверждение']),
      description: expect.stringContaining('из поиска'),
      preparation: expect.arrayContaining(['Ссылка на сайт']),
    })
    expect(getQuizRecommendation([leads[0]!, 'Товары', 'Реклама', 'Оставить заявку', 'Только идея']).projectSlug).toBe('alpek')
    expect(getQuizRecommendation([leads[0]!, 'Пока проверяю идею', 'Пока не решил', 'Написать', 'Только идея'])).toMatchObject({
      description: expect.stringContaining('проверки предложения'),
      includes: expect.arrayContaining(['Заметные контакты и переход в удобный канал']),
    })
  })
  it('предлагает структуру презентации под аудиторию, направления и содержание', () => {
    const result = getQuizRecommendation(presentation)
    expect(result.description).toContain('условиях сотрудничества')
    expect(result.includes).toContain('Возможности, сценарии использования и демонстрация')
    expect(result.includes[0]).toContain('направления')
    expect(result.preparation).toContain('Ссылка на актуальную презентацию')
    const compact = getQuizRecommendation([presentation[0]!, 'Потенциальные клиенты', 'Какие у нас есть работы', 'Одно направление', 'Фотографии и кейсы'])
    expect(compact.title).not.toBe(result.title)
    expect(compact.includes).toContain('Портфолио с задачами и результатами проектов')
    expect(compact.preparation.join()).toContain('разрешением на публикацию')
  })
  it('даёт план проверки существующего сайта, не выдавая диагноз до просмотра', () => {
    const result = getQuizRecommendation(improvement)
    expect(result.title).toContain('мобильную')
    expect(result.includes[0]).toContain('доставки обращения')
    expect(result.description).toContain('после просмотра сайта')
    expect(result.steps[2]).toContain('Сравнить')
    expect(result.preparation.join()).toContain('к каким частям сайта есть доступ')
    expect(result.projectType).toBe('Доработка сайта')
    expect(result.projectSlug).toBeUndefined()
  })
  it('отличает бота от интеграции, учитывает участников и частоту процесса', () => {
    const integration = getQuizRecommendation(automation)
    expect(integration.projectType).toBe('Автоматизация')
    expect(integration.includes[0]).toContain('передаются в нужный сервис')
    expect(integration.includes[1]).toContain('Роли сотрудников')
    expect(integration.description).toContain('ежедневного процесса')
    const bot = getQuizRecommendation([automation[0]!, 'Собирать заявки', 'Telegram', 'Клиенты и сотрудники', 'Много раз в день'])
    expect(bot.projectType).toBe('Telegram-бот с админкой')
    expect(bot.includes[0]).toContain('заявка сохраняется')
    expect(bot.includes[1]).toContain('клиента и сотрудника')
    expect(bot.description).toContain('ошибки, повторы')
    expect(bot.defer.join()).toContain('Админ-панель до уточнения')
    expect(bot.projectSlug).toBeUndefined()
    expect(getQuizRecommendation([automation[0]!, 'Отправлять уведомления', 'CRM', 'Я один', 'Несколько раз в месяц']).description).toContain('сравним пользу')
  })
  it('формирует первый шаг frontend-задачи по материалам, формату работы и сроку', () => {
    const result = getQuizRecommendation(developer)
    expect(result.title).toContain('API')
    expect(result.steps[0]).toContain('Изучить API')
    expect(result.description).toContain('взаимодействие с командой')
    expect(result.nextStep).toContain('нужную дату')
    expect(result.projectType).toBe('Frontend / Vue 3')
    expect(result.projectSlug).toBeUndefined()
  })
})

describe('План и отправка результатов', () => {
  it.each([leads, presentation, improvement, automation, developer].map(answers => [answers[0], answers] as const))('сохраняет ответы и полезный план для «%s»', (_, answers) => {
    const plan = formatQuizPlan(answers)
    for (const answer of answers) expect(plan).toContain(answer)
    for (const section of ['Первый этап:', 'План действий:', 'Подготовьте:', 'Можно отложить:', 'Следующий шаг:']) expect(plan).toContain(section)
    expect(plan).toContain(getQuizRecommendation(answers).description)
  })
  it('все комбинации сохраняют полные ответы в лимите формы и поддерживаемое направление', () => {
    let checked = 0
    for (const branch of quizEntry.options) {
      const questions = quizBranches[branch]!
      const combinations = questions.reduce<string[][]>((rows, question) => rows.flatMap(row => question.options.map(option => [...row, option])), [[branch]])
      for (const answers of combinations) {
        const result = getQuizRecommendation(answers)
        const summary = formatQuizSummary(answers)
        expect(summary.length).toBeLessThanOrEqual(2000)
        for (const answer of answers) expect(summary).toContain(answer)
        expect(leadTypes).toContain(result.projectType)
        expect(result.steps).toHaveLength(3)
        expect(result.includes.length).toBeGreaterThan(0)
        const lead = validateLead({ method: 'email', contact: 'test@example.com', consent: true, message: summary, projectType: result.projectType })
        expect(lead.message).toBe(summary)
        checked++
      }
    }
    expect(checked).toBe(925)
  })
  it('сохраняет путь в заявке и исключает ответы из служебного Telegram', async () => {
    const answers = selectQuizAnswer(leads, 0, automation[0]!)
    for (const answer of automation.slice(1)) answers.push(answer)
    const result = getQuizRecommendation(answers)
    const message = formatQuizSummary(answers)
    const lead = validateLead({ method: 'email', contact: 'test@example.com', consent: true, message, projectType: result.projectType })
    const transport = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({ ok: true, result: { message_id: 1, chat: { id: 123, type: 'private' } } })))
    await deliverLead(lead, { token: '123456:synthetic_test_token_not_a_real_bot_000000', chatId: '123' }, transport)
    const body = JSON.parse(transport.mock.calls[0]![1]!.body as string)
    for (const answer of automation) { expect(lead.message).toContain(answer); expect(body.text).not.toContain(answer) }
    expect(lead.message).toContain(result.title)
    expect(body.text).not.toContain(result.title)
    expect(body.text).toContain('Поступила новая заявка')
    expect(body.text).not.toContain(leads[0])
  })
})
