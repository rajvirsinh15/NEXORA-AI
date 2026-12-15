FROM node:22-bookworm-slim
WORKDIR /srv
ENV NEXT_TELEMETRY_DISABLED=1 NEXT_PUBLIC_API_URL=/api
COPY package*.json ./
RUN npm ci --no-fund --no-audit
COPY . .
RUN npm run build && chown -R node:node .next
ENV NODE_ENV=production
USER node
CMD ["npm","run","start","--","--hostname","0.0.0.0"]
