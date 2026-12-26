FROM node:22-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY migrations migrations
COPY public public
COPY tsconfig.json .
COPY src src
RUN mkdir -p /data && chown node:node /data
ENV DATA_DIR=/data
USER node
EXPOSE 4000
CMD ["node", "--import", "tsx", "src/server.tsx"]
