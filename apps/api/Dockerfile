FROM node:20-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json* ./
COPY apps/api/package.json apps/api/
COPY packages/shared packages/shared
COPY packages/sdk packages/sdk
COPY packages/theme packages/theme
RUN npm install --workspace=@neostore/api --include-workspace-root || npm install --prefix apps/api

FROM node:20-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/apps ./apps
COPY --from=deps /app/packages ./packages
COPY package.json ./
COPY apps/api apps/api
COPY packages/shared packages/shared
COPY packages/sdk packages/sdk
COPY packages/theme packages/theme
# Compile local packages to JS so Nest/runtime can require() them
RUN npx --package=typescript@5.7.2 tsc -p packages/theme/tsconfig.json \
  && npx --package=typescript@5.7.2 tsc -p packages/sdk/tsconfig.json
WORKDIR /app/apps/api
RUN npx prisma generate --schema=prisma/schema.prisma && npx nest build

FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
RUN apk add --no-cache openssl
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/packages/shared ./packages/shared
COPY --from=build /app/packages/sdk ./packages/sdk
COPY --from=build /app/packages/theme ./packages/theme
COPY --from=build /app/apps/api/dist ./dist
COPY --from=build /app/apps/api/package.json ./
COPY --from=build /app/apps/api/prisma ./prisma
COPY --from=build /app/apps/api/nest-cli.json ./nest-cli.json
COPY apps/api/docker-entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh \
  && mkdir -p node_modules/@neostore \
  && ln -sfn /app/packages/sdk /app/node_modules/@neostore/sdk \
  && ln -sfn /app/packages/theme /app/node_modules/@neostore/theme \
  && ln -sfn /app/packages/shared /app/node_modules/@neostore/shared || true
EXPOSE 4100
ENTRYPOINT ["/entrypoint.sh"]
