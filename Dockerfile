# Production Dockerfile for Matchboxd on Render.com (with Puppeteer & Chromium)
FROM node:20-bookworm-slim

# Install system dependencies, Chromium and international fonts
RUN apt-get update && apt-get install -y \
    chromium \
    fonts-freefont-ttf \
    fonts-ipafont-gothic \
    fonts-wqy-zenhei \
    fonts-kacst \
    --no-install-recommends \
    && rm -rf /var/lib/apt/lists/*

# Configure Puppeteer to use the pre-installed Debian Chromium binary
ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true \
    PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium \
    PORT=3000

WORKDIR /app

# Copy application source and dependency manifests
COPY . .

# Install dependencies, build Next.js, and prune devDependencies in a single layer
RUN npm ci && npm run build && npm prune --omit=dev && rm -rf scratch

ENV NODE_ENV=production

# Render provides the port via $PORT, defaults to 3000
EXPOSE 3000

CMD ["npm", "start"]
