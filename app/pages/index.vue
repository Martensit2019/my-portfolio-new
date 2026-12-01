<script setup lang="ts">
import { Button } from '~/components/ui/button'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '~/components/ui/accordion'
import { projects } from '~/data/projects'
import { faqs, site } from '~/data/site'
usePageSeo('Андрей Спичак — разработка сайтов, Vue 3 и Telegram-ботов', 'Веб-разработчик с 2018 года. Сайты под ключ, frontend на Vue 3 и TypeScript, Telegram-боты с админ-панелями. Работа напрямую с разработчиком.', '/')
const featuredProjects = projects.filter(project => project.featured).slice(0, 4)
const heroBenefits = [{ icon: 'responsive', text: 'Адаптив под телефон' }, { icon: 'telegram', text: 'Заявки в удобный сервис' }, { icon: 'agreement', text: 'Договор и условия' }] as const
const config = useRuntimeConfig()
useJsonLd({ '@context': 'https://schema.org', '@type': 'Person', name: site.name, url: config.public.siteUrl, jobTitle: 'Веб-разработчик', description: 'Веб-разработка с 2018 года, frontend с 2020 года. Сайты, Vue 3, TypeScript и Telegram-боты с административными панелями.', knowsAbout: ['Vue 3', 'Composition API', 'TypeScript', 'JavaScript', 'Разработка сайтов', 'Telegram-боты с административными панелями'], sameAs: [site.telegram.profileUrl] })
const standards = [
  { icon: 'idea-to-launch', title: 'От идеи до реализации', text: 'Продумываю структуру, содержание и интерфейс, затем воплощаю их в работающем сайте.' },
  { icon: 'frontend-expertise', title: 'Frontend-экспертиза', text: 'Работаю с Vue 3, Composition API, JavaScript и TypeScript.' },
  { icon: 'modern-approach', title: 'Современный подход', text: 'С 2025 года активно использую ИИ-инструменты. Проверяю результат и отвечаю за качество реализации.' },
  { icon: 'integrations-automation', title: 'Интеграции и автоматизация', text: 'Разрабатываю Telegram-ботов с административными панелями и подключаю необходимые сервисы.' },
  { icon: 'direct-communication', title: 'Прямое общение', text: 'Вы обсуждаете проект непосредственно со мной — без цепочки посредников.' },
  { icon: 'clear-agreements', title: 'Понятные договорённости', text: 'До старта согласовываем задачи, состав работ, стоимость и сроки.' },
] as const
</script>

<template>
  <div class="home-page">
    <section class="hero">
      <div class="container hero-grid">
        <div class="hero-copy">
          <span class="eyebrow"><span class="status-dot"></span> Веб-разработка с 2018 года</span>
          <h1>Разработаю сайт<br>для вашего бизнеса:<br>от структуры до<br><span class="accent-word">приёма заявок</span></h1>
          <p class="hero-description">Сам продумываю структуру, готовлю тексты, разрабатываю интерфейс и техническую часть. Подключаю формы, интеграции и помогаю с запуском. Вы работаете напрямую со мной — от первой идеи до готового сайта.</p>
          <div class="hero-actions">
            <Button as-child class="button"><NuxtLink :prefetch="false" to="/contacts?service=websites#brief" data-event="hero_cta_click">Обсудить сайт <AppIcon name="arrowRight" :size="18" /></NuxtLink></Button>
            <Button as-child variant="outline" class="button button-outline"><NuxtLink :prefetch="false" to="/portfolio">Посмотреть проекты</NuxtLink></Button>
          </div>
          <p class="hero-note">Расскажите о задаче — предложу формат решения,<br class="desktop-break"> состав работ и предварительную стоимость.</p>
          <ul class="hero-benefits"><li v-for="benefit in heroBenefits" :key="benefit.text"><AppIcon name="success" :size="17" /><span>{{ benefit.text }}</span></li></ul>
        </div>
        <div class="hero-showcase" aria-label="Реальные работы из портфолио">
          <div class="hero-orbit" aria-hidden="true"></div>
          <div class="hero-orbit-glow" aria-hidden="true"></div>
          <div class="hero-laptop">
            <div class="hero-laptop-screen"><span class="laptop-camera" aria-hidden="true"></span><img src="/projects/galochka-960.webp" srcset="/projects/galochka-480.webp 480w, /projects/galochka-960.webp 960w, /projects/galochka.webp 1440w" sizes="(max-width: 767px) 90vw, 650px" alt="Главная страница сайта финансовой платформы «Галочка»" width="1440" height="1000" fetchpriority="high"></div>
            <div class="hero-laptop-base" aria-hidden="true"><span></span></div>
          </div>
          <div class="hero-phone"><div class="phone-notch"></div><img src="/projects/galochka-mobile.webp" :srcset="projectImageSet('/projects/galochka-mobile.webp')" sizes="(max-width: 767px) 24vw, 180px" alt="Мобильная версия сайта финансовой платформы «Галочка»" width="390" height="844" loading="eager"><span class="phone-home"></span></div>
          <span class="showcase-label"><AppIcon name="responsive" :size="17" /> Галочка · desktop и mobile</span>
        </div>
      </div>
      <div class="container hero-bottom"><span><AppIcon name="website" :size="20" /> Сайты для бизнеса</span><span><AppIcon name="telegram" :size="20" /> Telegram и автоматизация</span><span><AppIcon name="code" :size="20" /> Frontend для студий</span></div>
    </section>

    <section id="services" v-reveal class="section services-section">
      <div class="container">
        <div class="section-heading section-heading-stack"><span class="eyebrow">Чем могу помочь</span><h2>Ваша задача. Подходящее решение.</h2><p>Готовый сайт для бизнеса или техническая реализация для вашей студии.</p></div>
        <ServiceCards />
      </div>
    </section>

    <section v-reveal class="section standards-section">
      <div class="container">
        <div class="section-heading section-heading-stack"><span class="eyebrow">Мой подход</span><h2>Один специалист. Ответственность за результат.</h2><p>Совмещаю комплексную разработку сайтов с опытом frontend-разработки. Понимаю задачи бизнеса и техническую сторону проекта.</p></div>
        <div class="standards-inner"><article v-for="item in standards" :key="item.title"><AppIcon :name="item.icon" :size="30" /><div><h3>{{ item.title }}</h3><p>{{ item.text }}</p></div></article></div>
      </div>
    </section>

    <section id="projects" v-reveal class="section projects-section">
      <div class="container">
        <div class="section-heading section-heading-stack"><span class="eyebrow">Избранные проекты</span><div class="section-title-row"><h2>Реальные проекты. Конкретные решения.</h2><NuxtLink :prefetch="false" to="/portfolio" class="text-link">Все проекты <span class="count-badge">{{ projects.length }}</span><AppIcon name="arrowRight" :size="18" /></NuxtLink></div><p>В портфолио — мои реальные работы: от разработки структуры и текстов до реализации интерфейсов и функциональности. В каждом кейсе показываю задачу, собственный вклад и готовый результат.</p></div>
        <div class="projects-grid"><ProjectCard v-for="project in featuredProjects" :key="project.slug" :project="project" cover-variant="devices" /></div>
        <div class="portfolio-more"><div><strong>Это только избранные работы</strong><p>Здесь — {{ featuredProjects.length }} проекта из {{ projects.length }}. В полном портфолио — ещё сайты услуг, каталоги и лендинги.</p></div><Button as-child variant="outline" class="button button-outline button-small"><NuxtLink :prefetch="false" to="/portfolio">Ещё {{ projects.length - featuredProjects.length }} работ в портфолио <AppIcon name="arrowRight" :size="17" /></NuxtLink></Button></div>
      </div>
    </section>

    <ProjectQuiz />

    <section v-reveal class="section process-section">
      <div class="container">
        <div class="section-heading section-heading-stack"><span class="eyebrow">Понятно на каждом этапе</span><h2>От первого «привет» до запуска сайта.</h2><p>Сначала договариваемся о результате. Затем последовательно идём к нему.</p></div>
        <WorkProcess />
      </div>
    </section>

    <section id="about" v-reveal class="section about-section">
      <div class="container about-grid">
        <div class="about-photo"><img src="/andrey-workspace-v5-1448.webp" srcset="/andrey-workspace-v5-720.webp 720w, /andrey-workspace-v5-1448.webp 1448w" sizes="(max-width: 767px) calc(100vw - 40px), 550px" alt="Андрей Спичак за рабочим столом с монитором и открытым проектом сайта" width="1448" height="1086" loading="lazy"><span class="photo-caption"><span class="status-dot"></span> Андрей Спичак <span>Разработчик</span></span></div>
        <div class="about-copy"><span class="eyebrow">Давайте познакомимся</span><h2>Разработчик, с которым можно говорить <span class="text-blue">и о бизнесе, и о коде.</span></h2><p class="large-text">Меня зовут Андрей Спичак. Я занимаюсь веб-разработкой с 2018 года. С 2020 года работаю frontend-разработчиком, используя Vue 3, Composition API, TypeScript и JavaScript.</p><p>Сегодня работаю как независимый разработчик полного цикла: самостоятельно продумываю структуру сайтов, пишу тексты, разрабатываю интерфейсы и реализую техническую часть.</p><p>С 2025 года активно использую нейросети в работе и занимаюсь разработкой Telegram-ботов с административными панелями.</p><p>Мне важно создать понятное, удобное решение для конкретной задачи. Работаю напрямую с заказчиком, обсуждаю требования до старта и отвечаю за согласованный результат.</p><div class="about-links"><NuxtLink :prefetch="false" to="/contacts" class="text-link">Познакомиться и обсудить задачу <AppIcon name="arrowRight" :size="18" /></NuxtLink></div></div>
      </div>
    </section>

    <section v-reveal class="section faq-section">
      <div class="container faq-grid">
        <div><span class="eyebrow">До начала работы</span><h2>Хорошие вопросы.<br>Честные ответы.</h2><p>Не нашли свой вопрос?<br><TelegramLink source="general" class="text-link">Напишите мне в Telegram</TelegramLink></p></div>
        <Accordion type="single" collapsible class="faq-list"><AccordionItem v-for="(faq, index) in faqs" :key="faq.q" :value="'faq-' + index" class="faq-item"><AccordionTrigger class="faq-trigger">{{ faq.q }}</AccordionTrigger><AccordionContent class="faq-answer"><p>{{ faq.a }}</p></AccordionContent></AccordionItem></Accordion>
      </div>
    </section>
    <ContactSection />
  </div>
</template>
