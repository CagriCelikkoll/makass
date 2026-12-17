# Derleme bağlamı repo köküdür (servis ../lib/whatsapp'ı kullanır):
#   docker build -f worker/Dockerfile -t makass-worker .
FROM node:22-slim AS build
WORKDIR /app
COPY worker/package.json worker/package-lock.json worker/
RUN npm ci --prefix worker
COPY lib lib
COPY worker worker
RUN npm run build --prefix worker && npm prune --omit=dev --prefix worker

FROM node:22-slim
ENV NODE_ENV=production
WORKDIR /app/worker
COPY --from=build /app/worker/package.json ./
COPY --from=build /app/worker/node_modules node_modules
COPY --from=build /app/worker/dist dist
USER node
# npm araya girmez: kapanış sinyali (SIGTERM) doğrudan servise ulaşır.
CMD ["node", "dist/index.js"]
