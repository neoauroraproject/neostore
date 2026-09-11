FROM node:20-alpine AS build
WORKDIR /app
COPY packages/ui ./packages/ui
COPY packages/theme ./packages/theme
COPY packages/i18n ./packages/i18n
COPY apps/admin ./apps/admin
RUN npm install -g typescript@5.7.2 \
  && tsc -p packages/theme/tsconfig.json \
  && tsc -p packages/i18n/tsconfig.json
WORKDIR /app/apps/admin
ENV NEXT_TELEMETRY_DISABLED=1
ARG NEXT_PUBLIC_API_URL=/api
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
RUN npm install \
  && ln -sfn /app/apps/admin/node_modules /app/node_modules \
  && npm run build

FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=4101
COPY --from=build /app/apps/admin/.next ./.next
COPY --from=build /app/apps/admin/node_modules ./node_modules
COPY --from=build /app/apps/admin/package.json ./package.json
COPY --from=build /app/apps/admin/next.config.js ./next.config.js
COPY --from=build /app/packages/ui ./node_modules/@neostore/ui
COPY --from=build /app/packages/theme ./node_modules/@neostore/theme
COPY --from=build /app/packages/i18n ./node_modules/@neostore/i18n
RUN mkdir -p public
EXPOSE 4101
CMD ["npm", "run", "start"]
