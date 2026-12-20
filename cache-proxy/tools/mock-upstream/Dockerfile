FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY index.js ./

ENV NODE_ENV=production
ENV PORT=4000
ENV DELAY_MS=400

EXPOSE 4000

CMD ["node", "index.js"]
