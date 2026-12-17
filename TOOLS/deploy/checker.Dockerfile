ARG PACKAGE_SOURCE=network
FROM atoms-lite-node:22-bookworm-slim AS network
ARG DEBIAN_MIRROR=deb.debian.org
# Node slim includes trusted roots in Node itself, but not in the system store.
RUN node -p "require('tls').rootCertificates.join('\\n')" > /tmp/roots.pem \
    && sed -i "s|http://deb.debian.org|https://$DEBIAN_MIRROR|g" /etc/apt/sources.list.d/debian.sources \
    && echo 'Acquire::https::CaInfo "/tmp/roots.pem";' > /etc/apt/apt.conf.d/99bootstrap \
    && apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates chromium-headless-shell fonts-wqy-zenhei \
    && rm -rf /var/lib/apt/lists/* /etc/apt/apt.conf.d/99bootstrap /tmp/roots.pem

# A local Debian mirror can be mounted during the build on slow networks.
FROM atoms-lite-node:22-bookworm-slim AS cached
RUN --network=none --mount=type=bind,source=debs,target=/packages \
    cp /packages/list /etc/apt/sources.list \
    && mv /etc/apt/sources.list.d/debian.sources /tmp/ \
    && apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates chromium-headless-shell fonts-wqy-zenhei \
    && mv /tmp/debian.sources /etc/apt/sources.list.d/ \
    && rm -rf /var/lib/apt/lists/* /etc/apt/sources.list

FROM ${PACKAGE_SOURCE}
WORKDIR /opt/atoms
COPY package.json package-lock.json ./
ARG NPM_REGISTRY=https://registry.npmjs.org
RUN npm ci --ignore-scripts --no-fund --no-audit --registry="$NPM_REGISTRY"
COPY --chmod=0444 TOOLS/checker.mjs ./TOOLS/
ENV CHROMIUM_PATH=/usr/bin/chromium-headless-shell
USER node
CMD ["node", "TOOLS/checker.mjs"]
