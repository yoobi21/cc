# Build stage: install everything and build the Astro server.
FROM node:22-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
# PUBLIC_* values are baked into the browser bundle at build time.
ARG PUBLIC_GOOGLE_MAPS_KEY
ENV PUBLIC_GOOGLE_MAPS_KEY=$PUBLIC_GOOGLE_MAPS_KEY
RUN npm run build

# Run stage: production dependencies, the built server and the signature used in agreements.
FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080
COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=build /app/dist ./dist
COPY signatures ./signatures
EXPOSE 8080
CMD ["node", "dist/server/entry.mjs"]
