// PM2 process configuration for the Chat + Video Calling backend.
// Single instance (fork mode) is intentional: Socket.IO rooms and in-memory presence
// (src/presence.ts) live in-process. Scaling to multiple instances requires adding
// @socket.io/redis-adapter and backing presence with Redis.
module.exports = {
  apps: [
    {
      name: 'chat-app-server',
      script: './dist/server.js',
      cwd: __dirname,
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      max_memory_restart: '512M',
      kill_timeout: 5000,
      listen_timeout: 10000,
      merge_logs: true,
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      out_file: './logs/pm2-out.log',
      error_file: './logs/pm2-error.log',
      env: {
        NODE_ENV: 'development',
        PORT: 5000,
        LOG_LEVEL: 'debug',
        LOG_FORMAT: 'pretty',
      },
      env_production: {
        NODE_ENV: 'production',
        PORT: 5000,
        LOG_LEVEL: 'info',
        LOG_FORMAT: 'json',
      },
    },
  ],
};
