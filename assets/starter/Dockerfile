# Builds the web bundle, then runs the Hono API, which also serves that bundle.
FROM oven/bun:1.4.2 AS build
WORKDIR /app
COPY package.json bun.lock bunfig.toml ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/ui/package.json packages/ui/
RUN bun install --frozen-lockfile
COPY . .
RUN bun run check && bun run build

FROM oven/bun:1.4.2-slim
COPY --from=build --chown=bun:bun /app /app
ENV NODE_ENV=production WEB_DIST=/app/apps/web/dist
WORKDIR /app/apps/api
USER bun
CMD ["bun", "src/index.ts"]
