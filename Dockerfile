FROM node:24-bookworm-slim
WORKDIR /app
COPY --chown=node:node package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --chown=node:node index.html success.html demo.html app.js api-client.mjs success.js styles.css success.css sw.js manifest.webmanifest terms.html privacy.html refund.html support.html ./
COPY --chown=node:node assets ./assets
COPY --chown=node:node i18n ./i18n
COPY --chown=node:node server ./server
COPY --chown=node:node scripts ./scripts
RUN mkdir -p /data /media && chown node:node /data /media
USER node
EXPOSE 4176
HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||4176)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node","server/index.mjs"]
