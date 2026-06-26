{
  apps: [{
    name: 'bili-cache',
    script: 'index.js',
    cwd: __dirname,
    env: { PORT: 3456 },
    restart_delay: 3000,
    max_restarts: 10
  }]
}