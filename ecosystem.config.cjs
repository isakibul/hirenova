module.exports = {
  apps: [
    {
      name: "hirenova-api",
      script: "dist/index.js",
      instances: 1,
      exec_mode: "fork",
      autorestart: true,
      max_memory_restart: "512M",
      env_production: {
        NODE_ENV: "production",
        HOST: "127.0.0.1",
      },
    },
  ],
};
