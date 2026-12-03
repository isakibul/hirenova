const path = require("path");

require("dotenv").config({ path: path.resolve(__dirname, "../.env") });
const http = require("http");
const logger = require("./infrastructure/observability/logger");
const app = require("./app");
const { connectDatabase, disconnectDatabase } = require("./db");
const { connectRedis, disconnectRedis } = require("./config/redisClient");
const { validateRuntimeEnv } = require("./config/env");
const { ensureInitialAdmin } = require("./infrastructure/bootstrap/initialAdmin");
const { initRealtime, closeRealtime } = require("./realtime/socket");

/**
 * Create HTTP server
 */
const server = http.createServer(app);
initRealtime(server);

/**
 * Server configuration
 */
const PORT = Number(process.env.PORT) || 4000;
const HOST = process.env.HOST || "127.0.0.1";

/**
 * Main function
 * Connects to MongoDB and starts the HTTP server
 */
const main = async () => {
  const startedAt = Date.now();
  try {
    const envErrors = validateRuntimeEnv();
    if (envErrors.length) {
      throw new Error(`Invalid production environment:\n- ${envErrors.join("\n- ")}`);
    }

    await connectDatabase();
    await ensureInitialAdmin();
    await connectRedis();

    server.listen(PORT, HOST, () => {
      logger.info("Server ready", {
        component: "server",
        api: `http://${HOST}:${PORT}/api/v1`,
        startup: `${Date.now() - startedAt}ms`,
      });
    });
  } catch (e) {
    logger.error("Application startup failed", { error: e.message, stack: e.stack });
    process.exit(1);
  }
};

let isShuttingDown = false;

const shutdown = async (signal) => {
  if (isShuttingDown) {
    return;
  }
  isShuttingDown = true;

  logger.info("Graceful shutdown initiated", { component: "server", signal });

  const forceExitTimer = setTimeout(() => {
    logger.error("Forced shutdown after timeout", { component: "server", signal });
    process.exit(1);
  }, 10000);
  forceExitTimer.unref();

  try {
    await new Promise((resolve) => {
      if (!server.listening) {
        resolve(undefined);
        return;
      }
      server.close(() => resolve(undefined));
    });
    await closeRealtime();
    await disconnectRedis().catch(() => undefined);
    await disconnectDatabase().catch(() => undefined);
    clearTimeout(forceExitTimer);
    logger.info("Graceful shutdown complete", { component: "server", signal });
    process.exit(0);
  } catch (error) {
    logger.error("Error during graceful shutdown", {
      component: "server",
      signal,
      error: error.message,
    });
    process.exit(1);
  }
};

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));

main();
