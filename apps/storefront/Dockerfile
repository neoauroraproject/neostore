FROM node:20-alpine AS build
WORKDIR /app
COPY packages/ui ./packages/ui
COPY packages/theme ./packages/theme
COPY packages/i18n ./packages/i18n
COPY apps/storefront ./apps/storefront
RUN npm install -g typescript@5.7.2 \
  && tsc -p packages/theme/tsconfig.json \
  && tsc -p packages/i18n/tsconfig.json
WORKDIR /app/apps/storefront
ENV NEXT_TELEMETRY_DISABLED=1
ARG NEXT_PUBLIC_API_URL=/api
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
RUN npm install \
  && ln -sfn /app/apps/storefront/node_modules /app/node_modules \
  && npm run build

FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=4102
COPY --from=build /app/apps/storefront/.next ./.next
COPY --from=build /app/apps/storefront/node_modules ./node_modules
COPY --from=build /app/apps/storefront/package.json ./package.json
COPY --from=build /app/apps/storefront/next.config.js ./next.config.js
COPY --from=build /app/packages/ui ./node_modules/@neostore/ui
COPY --from=build /app/packages/theme ./node_modules/@neostore/theme
COPY --from=build /app/packages/i18n ./node_modules/@neostore/i18n
RUN mkdir -p public
EXPOSE 4102
CMD ["npm", "run", "start"]
