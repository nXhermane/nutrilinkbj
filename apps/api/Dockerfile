FROM node:22-slim AS builder

RUN corepack enable && corepack prepare pnpm@12.16.1 --activate

WORKDIR /app

COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/api/package.json ./apps/api/
COPY packages/database/package.json ./packages/database/

COPY packages/database ./packages/database
COPY apps/api ./apps/api


RUN pnpm --filter=@nutrilink/api --prod deploy /app/pruned

FROM oven/bun:1-slim AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=8080

USER bun

COPY --from=builder --chown=bun:bun /app/pruned ./

EXPOSE 8080

CMD ["bun", "run", "src/index.ts"]
