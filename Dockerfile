FROM node:26.13.1-alpine3.23 AS build
RUN npm install -g pnpm@11.9.0
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
ARG PUBLIC_DASHBOARD_URL=http://localhost:5173
ARG PUBLIC_VIEWER_URL=http://localhost:5174
ARG PUBLIC_API_DOCS_URL=http://localhost:4322
ARG PUBLIC_CMS_URL=http://localhost:8082
ARG PUBLIC_WEB_URL=http://localhost:4321
ENV PUBLIC_DASHBOARD_URL=$PUBLIC_DASHBOARD_URL \
    PUBLIC_VIEWER_URL=$PUBLIC_VIEWER_URL \
    PUBLIC_API_DOCS_URL=$PUBLIC_API_DOCS_URL \
    PUBLIC_CMS_URL=$PUBLIC_CMS_URL \
    PUBLIC_WEB_URL=$PUBLIC_WEB_URL \
    ASTRO_TELEMETRY_DISABLED=1
# The addresses stay in .env for the builds in the container (start.sh, ADR 0016).
RUN env | grep '^PUBLIC_' > .env && pnpm build && pnpm prune --prod

FROM node:26.13.1-alpine3.23
RUN apk add --no-cache busybox-extras && adduser -D -H -u 10001 web
COPY --from=build --chown=web /app /app
COPY --from=build --chown=web /app/dist /www
COPY httpd.conf /etc/httpd.conf
COPY --chmod=755 start.sh /start.sh
ENV ASTRO_TELEMETRY_DISABLED=1
USER web
EXPOSE 4321
CMD ["/start.sh"]
