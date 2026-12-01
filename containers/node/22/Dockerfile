# Local development only. One image for api, app-web, app-crm and website; docker-compose.yml picks which runs.
FROM node:22-bookworm-slim

# Prisma needs OpenSSL.
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*

ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable

WORKDIR /app
RUN mkdir uploads && chown -R node:node /app
USER node

# Packages are downloaded from the lockfile first, so a source change does not download them again.
COPY --chown=node:node package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm fetch
COPY --chown=node:node . .
RUN pnpm install --offline --frozen-lockfile
