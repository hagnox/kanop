# Product site (site/), every version of it, served as static files. Run scripts/site-versions.sh first: it puts the
# sources of each version in target/site-versions, the only folder sent with the nginx settings
# (site.Dockerfile.dockerignore). Each version is built under its own base: the latest release at the root, older
# minor releases under /X.Y/, main under /next/.
# Multi-platform indexes pinned on 2026-11-28: change each tag and its digest together.
ARG NODE_IMAGE=node:26.13.0-alpine@sha256:8996bb5821d62a8fd9bb27c1cb07462f3fdce6e47d640c6a881ead0b064ce216
ARG NGINX_IMAGE=nginxinc/nginx-unprivileged:1.30.6-alpine@sha256:f5116ed4606f3eb015dd4a8e28cb9b351476dc0ad4bc6e9f93b19cec130cdf03

FROM ${NODE_IMAGE} AS build
COPY target/site-versions/ /src/
RUN --mount=type=cache,target=/root/.npm \
    set -eu; \
    while read -r slot base; do \
      cd "/src/$slot/site"; \
      npm ci --no-audit --no-fund; \
      KANOP_SITE_BASE="$base" npm run build; \
      mkdir -p "/out$base"; \
      cp -R dist/. "/out$base"; \
    done < /src/slots; \
    cp /src/versions.json /out/

FROM ${NGINX_IMAGE}
COPY docker/site-nginx.conf /etc/nginx/conf.d/default.conf
COPY target/site-versions/versions.map /etc/nginx/versions.map
COPY --from=build /out /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD wget -q -O /dev/null http://127.0.0.1:8080/en/ || exit 1
