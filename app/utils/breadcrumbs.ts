import { projects } from '~/data/projects'
import { agenciesPage, servicePages } from '~/data/services'
export function siteBreadcrumbItems(input: string): { label: string; to?: string }[] {
  const path = input.replace(/\/$/, '')
  const home = { label: 'Главная', to: '/' }
  const pages: Record<string, string> = {
    '/portfolio': 'Проекты', '/for-agencies': agenciesPage.eyebrow,
    '/contacts': 'Контакты', '/privacy': 'Конфиденциальность', '/consent': 'Согласие',
  }
  if (pages[path]) return [home, { label: pages[path] }]
  if (path.startsWith('/portfolio/')) {
    const project = projects.find(project => `/portfolio/${project.slug}` === path)
    if (project) return [home, { label: 'Проекты', to: '/portfolio' }, { label: project.title }]
  }
  if (path.startsWith('/services/')) {
    const service = servicePages[path.slice('/services/'.length)]
    if (service) return [home, { label: service.eyebrow }]
  }
  return []
}
