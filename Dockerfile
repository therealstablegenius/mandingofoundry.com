FROM node:24-bookworm-slim AS build
WORKDIR /srv/engine
COPY engine/package*.json ./
RUN npm ci --no-audit --no-fund
COPY engine/*.sol engine/*.mjs ./
RUN node compile.mjs && node test.mjs && rm -rf build/fixture
FROM node:24-bookworm-slim
WORKDIR /srv/engine
COPY --from=build /srv/engine ./
COPY public /srv/public
RUN mkdir -p state && chown node:node state
ENV PORT=3000 NODE_ENV=production BIND_ADDRESS=0.0.0.0
USER node
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://127.0.0.1:3000/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
EXPOSE 3000
CMD ["node","server.mjs"]
