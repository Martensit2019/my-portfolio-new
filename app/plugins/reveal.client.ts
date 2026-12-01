export default defineNuxtPlugin(nuxtApp => {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue
      entry.target.setAttribute('data-reveal', 'visible')
      observer.unobserve(entry.target)
    }
  }, { threshold: 0.06, rootMargin: '0px 0px -24px 0px' })

  nuxtApp.vueApp.directive('reveal', {
    mounted(el: HTMLElement) {
      if (reduced.matches || el.getBoundingClientRect().top < window.innerHeight) return
      el.classList.add('reveal-ready')
      el.dataset.reveal = 'pending'
      observer.observe(el)
    },
    unmounted(el: HTMLElement) { observer.unobserve(el) },
  })
  reduced.addEventListener('change', event => {
    if (!event.matches) return
    document.querySelectorAll('[data-reveal="pending"]').forEach(el => {
      el.setAttribute('data-reveal', 'visible')
      observer.unobserve(el)
    })
  })
})
