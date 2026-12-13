# One image that serves the React app, the API and Socket.IO on port 5000.

# ---------- 1. Build the React client ----------
FROM node:22-alpine AS client
WORKDIR /app/client
COPY client/package.json client/package-lock.json ./
RUN npm ci
COPY client/ ./
RUN npm run build

# ---------- 2. Compile the TypeScript server ----------
FROM node:22-alpine AS server
WORKDIR /app/server
COPY server/package.json server/package-lock.json ./
RUN npm ci
COPY server/ ./
RUN npm run build && npm prune --omit=dev

# ---------- 3. Small runtime image ----------
FROM node:22-alpine
ENV NODE_ENV=production PORT=5000 PM2_HOME=/home/node/.pm2
WORKDIR /app/server
RUN npm install -g pm2 && npm cache clean --force
COPY --from=server /app/server/package.json ./
COPY --from=server /app/server/node_modules ./node_modules
COPY --from=server /app/server/dist ./dist
COPY server/ecosystem.config.cjs ./
COPY --from=client /app/client/dist /app/client/dist
# Local image storage + structured backend / PM2 logs
RUN mkdir -p uploads logs /home/node/.pm2 && chown -R node:node uploads logs /home/node/.pm2
USER node
EXPOSE 5000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD wget -qO- http://127.0.0.1:5000/api/health || exit 1
CMD ["pm2-runtime", "start", "ecosystem.config.cjs", "--env", "production"]
