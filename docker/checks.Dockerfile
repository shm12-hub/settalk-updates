FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends python3-pytest && rm -rf /var/lib/apt/lists/* \
 && npm install --global --ignore-scripts --no-audit --no-fund typescript@5 eslint@9 vitest@4
ENV NODE_PATH=/usr/local/lib/node_modules
USER 65534:65534
