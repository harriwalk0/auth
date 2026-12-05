module.exports = {
  apps: [
    {
      name: 'unoauth',
      script: 'server.js',
      instances: 1, // 1 instance is required for SQLite DatabaseSync WAL mode
      autorestart: true,
      watch: false,
      max_memory_restart: '500M',
      env: {
        NODE_ENV: 'production',
        PORT: 3000,
        HOST: '127.0.0.1'
      }
    }
  ]
};
