FROM node:22-slim

WORKDIR /app

# Install dependencies (includes tsx runtime for executing server.ts cleanly with ESM)
COPY package.json ./
RUN npm install --no-audit --no-fund

# Copy backend source, shared modules, database schema, and Firebase project metadata
COPY tsconfig.json ./
COPY firebase-applet-config.json ./
COPY server.ts ./
COPY src/db ./src/db
COPY src/lib ./src/lib
COPY src/middleware ./src/middleware
COPY src/server ./src/server
COPY src/shared ./src/shared

ENV NODE_ENV=production
ENV API_ONLY=true
ENV PORT=8080

EXPOSE 8080

# Drop root privileges for Cloud Run container execution
RUN chown -R node:node /app
USER node

CMD ["npx", "tsx", "server.ts"]
