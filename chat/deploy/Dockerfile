FROM node:24-slim
WORKDIR /app
COPY host.cjs ./
COPY public ./public
RUN mkdir -m 700 /data /backups && chown node:node /data /backups
ENV NODE_ENV=production PUBLIC_DIR=/app/public DATA=/data BACKUP_DIR=/backups
USER node
VOLUME ["/data","/backups"]
CMD ["node","host.cjs"]
