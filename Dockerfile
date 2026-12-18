FROM node:24-bookworm-slim AS deps
ENV CI=true PNPM_HOME=/pnpm
ENV PATH=/pnpm:$PATH
WORKDIR /app
RUN npm install -g pnpm@11.25.0 --no-audit --no-fund
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

FROM deps AS build
COPY client client
COPY public public
COPY server server
COPY shared shared
COPY tests tests
COPY index.html vite.config.ts tsconfig.json playwright.config.ts ./
RUN pnpm build

FROM deps AS production
# Compose uses the database service. Omit embedded server binaries from the runtime image.
RUN pnpm prune --prod && \
    rm -rf node_modules/@embedded-postgres node_modules/.pnpm/@embedded-postgres+*

FROM caddy:2-alpine AS frontend
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist/ /srv/

FROM node:24-bookworm-slim AS backend
WORKDIR /app
ENV NODE_ENV=production BIND=0.0.0.0 SUNWARD_HOME=/tmp/sunward
COPY --from=production /app/node_modules ./node_modules
COPY package.json ./
COPY server server
COPY shared shared
COPY scripts/start.mjs scripts/start.mjs
USER node
EXPOSE 4317
CMD ["node","scripts/start.mjs"]
