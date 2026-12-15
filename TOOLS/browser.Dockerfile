FROM mcr.microsoft.com/playwright:v1.66.0-noble
WORKDIR /opt/atoms
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY TOOLS/checker.mjs ./TOOLS/
