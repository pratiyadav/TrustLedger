FROM rust:1-bookworm AS rustbuild
WORKDIR /src
COPY indexer/ ./
RUN cargo test --locked && cargo build --release --locked

FROM node:24-bookworm-slim AS web
WORKDIR /app
COPY package*.json ./
RUN npm ci --include=dev --no-audit
COPY --from=rustbuild /src/target/release/trust-index /usr/local/bin/trust-index
COPY contracts/ contracts/
COPY *.js ./
COPY ui/ ui/
COPY tests/ tests/
RUN npm test && npm run ui && chown -R node:node /app/generated
ENV BIND=0.0.0.0 INDEXER=/usr/local/bin/trust-index
USER node
CMD ["node","server.js"]
