FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json tsconfig.base.json ./
COPY packages ./packages
RUN npm ci
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production WEB_DIST=/app/packages/web/dist SEED_DEMO=false
COPY --from=build /app /app
EXPOSE 8787
CMD ["npx", "tsx", "packages/server/src/index.ts"]
