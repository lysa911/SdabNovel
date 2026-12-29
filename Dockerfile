FROM node:24-bookworm-slim
WORKDIR /app
COPY --chown=node:node package.json index.html app.js api-client.mjs styles.css sw.js manifest.webmanifest ./
COPY --chown=node:node assets ./assets
COPY --chown=node:node server ./server
RUN mkdir /data && chown node:node /data
USER node
EXPOSE 4176
CMD ["node","server/index.mjs"]
