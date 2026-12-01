import { describe, expect, it } from 'vitest'
import { agenciesPage, servicePages } from '../app/data/services'
import { projects } from '../app/data/projects'
import { services } from '../app/data/site'
import { projectCta, projectTypeForService } from '../app/utils/lead-intent'

describe('Два направления без дублирования кейсов', () => {
  it('выделяет сайты и студии как основные, автоматизацию как дополнительную услугу', () => {
    expect(services.filter(service => !service.additional).map(service => service.intent)).toEqual(['websites', 'frontend'])
    expect(services.filter(service => service.additional).map(service => service.intent)).toEqual(['telegram'])
  })
  it('на посадочных используются существующие кейсы и уникальные SEO-данные', () => {
    const pages = [servicePages.websites!, agenciesPage]
    expect(new Set(pages.map(page => page.seoTitle)).size).toBe(2)
    expect(new Set(pages.map(page => page.description)).size).toBe(2)
    for (const page of pages) for (const slug of page.projectSlugs) expect(projects.filter(project => project.slug === slug)).toHaveLength(1)
    expect(new Set(projects.map(project => project.slug)).size).toBe(projects.length)
  })
  it.each(projects)('у кейса $title есть содержание и техническая реализация', project => {
    expect(project.solution.trim()).toBeTruthy()
    if (project.kind === 'vue-app') expect(project.narrative?.length).toBeGreaterThan(0)
    else {
      expect(project.contentWork?.trim()).toBeTruthy()
      expect(project.technicalFeatures?.length).toBeGreaterThan(0)
    }
  })
  it('показывает Sudoku первым для студий и сохраняет коммерческую подборку', () => {
    expect(agenciesPage.projectSlugs).toEqual(['sudoku', 'rpabot', 'alpek'])
    expect(projects.filter(project => project.featured).map(project => project.slug)).toEqual(['turbohub', 'kep', 'galochka', 'rpabot'])
    for (const page of Object.values(servicePages)) expect(page.projectSlugs).not.toContain('sudoku')
    const sudoku = projects.find(project => project.slug === 'sudoku')!
    expect(sudoku.isArchive).toBe(false)
    expect(sudoku.kind).toBe('vue-app')
    expect(sudoku.technologies).toEqual(['Vue 3', 'Composition API', 'TypeScript', 'Pinia', 'Vue Router', 'Vite', 'SCSS'])
    expect(sudoku.repositoryUrl).toBe('https://github.com/Martensit2019/sudoku')
  })
  it('CTA соответствует выбранному направлению', () => {
    expect(projectCta(projectTypeForService('websites'))).toBe('Обсудить сайт')
    expect(projectCta(projectTypeForService('frontend'))).toBe('Оценить задачу')
    expect(projectCta('')).toBe('Обсудить проект')
  })
})
