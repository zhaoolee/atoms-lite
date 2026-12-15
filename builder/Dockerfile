FROM node:22-bookworm-slim
WORKDIR /opt/runner
# Pin the build toolchain to the workspace lockfile, independently of project dependencies.
COPY frontend/package*.json ./
RUN npm ci --ignore-scripts --no-fund --no-audit
COPY --chmod=0444 builder/*.mjs ./
USER node
CMD ["node","server.mjs"]
