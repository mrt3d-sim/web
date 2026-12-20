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
    PUBLIC_WEB_URL=$PUBLIC_WEB_URL
RUN pnpm build

FROM alpine:3.23.3
RUN apk add --no-cache busybox-extras && adduser -D -H -u 10001 web
COPY --from=build /app/dist /www
COPY httpd.conf /etc/httpd.conf
USER web
EXPOSE 4321
CMD ["busybox-extras","httpd","-f","-p","4321","-h","/www","-c","/etc/httpd.conf"]
