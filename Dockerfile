# Stage 1: Base & Dependencies
FROM node:22-alpine AS base
WORKDIR /app
RUN apk add --no-cache libc6-compat

COPY package.json package-lock.json* ./
COPY apps/gateway/package.json ./apps/gateway/
COPY apps/web/package.json ./apps/web/

RUN npm install

# Stage 2: Build
FROM base AS builder
WORKDIR /app
COPY . .

# Build gateway and Next.js without localhost NEXT_PUBLIC_* overrides
RUN npm run build

# Stage 3: Runner (Single-port Cloud Run entrypoint)
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8080
ENV NEXT_INTERNAL_URL=http://127.0.0.1:3000
ENV DATABASE_URL=file:/tmp/asha_saathi.db

COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/apps/gateway/package.json ./apps/gateway/package.json
COPY --from=builder /app/apps/gateway/dist ./apps/gateway/dist
COPY --from=builder /app/apps/web/package.json ./apps/web/package.json
COPY --from=builder /app/apps/web/.next ./apps/web/.next
COPY --from=builder /app/apps/web/public ./apps/web/public
COPY --from=builder /app/apps/web/next.config.js ./apps/web/next.config.js

EXPOSE 8080

# Next.js serves UI internally on :3000; Gateway owns Cloud Run $PORT (8080) for WS + REST + UI proxy
CMD ["sh", "-c", "PORT=3000 HOSTNAME=127.0.0.1 GATEWAY_URL=http://127.0.0.1:${PORT:-8080} npm --workspace=@asha-saathi/web start & exec node apps/gateway/dist/server.js"]
