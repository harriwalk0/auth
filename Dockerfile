# UnoAuth Dockerfile for Ubuntu / Linux
# Requires Node.js >= 22.5.0 for native 'node:sqlite'
FROM node:22-bookworm-slim

# Set working directory
WORKDIR /app

# Environment variables
ENV NODE_ENV=production
ENV PORT=3000
ENV HOST=0.0.0.0

# Copy application files
COPY package*.json ./
COPY . .

# Create SQLite storage directory
RUN mkdir -p /app/data

# Persistent storage volume for SQLite database
VOLUME ["/app/data"]

# Expose port
EXPOSE 3000

# Health check endpoint
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD node -e "require('http').get('http://127.0.0.1:3000/api/stats', (r) => { if (r.statusCode !== 200) process.exit(1); })" || exit 1

# Start UnoAuth server
CMD ["node", "server.js"]
