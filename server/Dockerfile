# Base Node LTS image
FROM node:20-alpine

# Set environment
ENV NODE_ENV=production

# Install curl for health checks
RUN apk add --no-cache curl

# Create directory structure
WORKDIR /usr/src/app

# Copy dependency manifests
COPY package*.json ./

# Install production dependencies only
RUN npm ci --only=production

# Copy server code
COPY . .

# Change files owner to non-root 'node' user
RUN chown -R node:node /usr/src/app

# Expose server port
EXPOSE 5000

# Use non-root node user
USER node

# Healthcheck
HEALTHCHECK --interval=30s --timeout=10s --retries=3 --start-period=300s \
  CMD curl -f http://127.0.0.1:5000/health || exit 1

# Start script
CMD ["node", "server.js"]
