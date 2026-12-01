import { describe, expect, it } from 'vitest'
import { projects } from '../app/data/projects'

describe('Фактические материалы портфолио', () => {
  it('сохраняет десять сайтов, добавляет приложение и оставляет четыре избранные работы', () => {
    expect(projects).toHaveLength(11)
    expect(projects.filter(project => project.kind === 'website')).toHaveLength(10)
    expect(projects.filter(project => project.featured)).toHaveLength(4)
    expect(projects.filter(project => project.isArchive)).toHaveLength(6)
  })
  it.each(projects.filter(project => project.kind === 'website'))('$title содержит задачу, вклад, реализацию, технологии и реальные изображения', project => {
    expect(project.summary).toBeTruthy()
    expect(project.role).toBeTruthy()
    expect(project.solution).toBeTruthy()
    expect(project.demoUrl).toBeTruthy()
    expect(project.screenshots.some(shot => shot.kind === 'mobile')).toBe(true)
    expect(project.technologies).toEqual(['HTML', 'CSS', 'JavaScript'])
    expect(project.kind).toBe('website')
    expect(project.year).toBeUndefined()
  })
  it('у двух приоритетных кейсов есть подробное описание решений', () => {
    for (const slug of ['turbohub', 'rpabot']) expect(projects.find(project => project.slug === slug)?.narrative?.length).toBeGreaterThan(1)
  })
})
