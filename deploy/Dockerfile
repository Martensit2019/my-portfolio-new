# Только будущий production-вариант. Локальная разработка Docker не требует.
FROM node:24.15.0-bookworm-slim AS build
WORKDIR /workspace
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build

FROM node:24.15.0-bookworm-slim AS worker
ENV NODE_ENV=production APP_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY --chown=node:node server ./server
COPY --chown=node:node shared ./shared
COPY --chown=node:node scripts ./scripts
COPY --chown=node:node drizzle ./drizzle
# Валидация допустимых публичных страниц использует модель проектов; HTTP worker её не вызывает.
COPY --chown=node:node app/data ./app/data
USER node
CMD ["node", "--import", "tsx", "scripts/notification-worker.ts"]

FROM node:24.15.0-bookworm-slim AS app
ENV NODE_ENV=production APP_ENV=production HOST=0.0.0.0 PORT=3000
WORKDIR /app
COPY --from=build --chown=node:node /workspace/.output ./.output
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", ".output/server/index.mjs"]
