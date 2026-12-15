# syntax=docker/dockerfile:1
# Imagem do frontend da Gestão (localiza_bo) para a VPS: compila o Angular e serve-o com nginx,
# que também reencaminha /api para a localiza_bo_api (ver deploy/nginx.conf.template).

# ----------------------------------------------------------------------------- 1. compilar
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,id=localiza-bo-npm-cache,target=/root/.npm,sharing=locked \
    npm ci --no-audit --no-fund
COPY . .
RUN npx ng build --configuration production

# ----------------------------------------------------------------------------- 2. servir
FROM nginx:1.29-alpine
# Endereço interno da API (serviço "api" da stack "localiza_bo" na rede vpsnet).
ENV API_UPSTREAM=http://localiza_bo_api:3001
RUN rm /etc/nginx/conf.d/default.conf
COPY deploy/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist/frontend/browser /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1
