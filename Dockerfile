# Stage 1: builder
FROM node:22-alpine AS builder

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

# Stage 2: production
FROM node:22-alpine AS production

WORKDIR /app

# Create non-root user for security
RUN addgroup -S appgroup && adduser -S appuser -G appgroup

COPY package*.json ./
# Install production dependencies only — keeps the image lean
RUN npm ci --omit=dev

COPY --from=builder /app/dist ./dist

ARG PORT=3000
EXPOSE $PORT

USER appuser

CMD ["node", "dist/main"]
