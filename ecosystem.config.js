/**
 * PM2 进程管理配置
 * 使用: npm install -g pm2 && pm2 start ecosystem.config.js
 */
module.exports = {
  apps: [{
    name: 'performance',
    script: 'server.js',
    instances: 1,
    exec_mode: 'fork',
    env: {
      NODE_ENV: 'production',
      PORT: 3000
    },
    // 自动重启配置
    max_memory_restart: '500M',
    watch: false,
    // 日志
    log_date_format: 'YYYY-MM-DD HH:mm:ss',
    error_file: './logs/error.log',
    out_file: './logs/out.log',
    merge_logs: true,
    // 崩溃自动重启
    autorestart: true,
    max_restarts: 10,
    restart_delay: 4000
  }]
};
