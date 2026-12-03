const rateLimit = require("express-rate-limit");

const buildRedisStore = (prefix, windowMs) => {
  if (process.env.RATE_LIMIT_STORE !== "redis") {
    return undefined;
  }

  const { client } = require("../config/redisClient");

  return {
    async increment(key) {
      if (!client.isOpen) {
        return { totalHits: 1, resetTime: new Date(Date.now() + windowMs) };
      }

      const redisKey = `rate-limit:${prefix}:${key}`;
      const totalHits = await client.incr(redisKey);

      if (totalHits === 1) {
        await client.pExpire(redisKey, windowMs);
      }

      const ttl = await client.pTTL(redisKey);
      return {
        totalHits,
        resetTime: new Date(Date.now() + Math.max(ttl, 0)),
      };
    },
    async decrement(key) {
      if (client.isOpen) {
        await client.decr(`rate-limit:${prefix}:${key}`);
      }
    },
    async resetKey(key) {
      if (client.isOpen) {
        await client.del(`rate-limit:${prefix}:${key}`);
      }
    },
  };
};

const createLimiter = ({ prefix, windowMinutes, max, message }) => {
  if (process.env.DISABLE_RATE_LIMITS === "true") {
    return (_req, _res, next) => next();
  }

  const windowMs = windowMinutes * 60 * 1000;

  return rateLimit({
    windowMs,
    max,
    message,
    standardHeaders: true,
    legacyHeaders: false,
    store: buildRedisStore(prefix, windowMs),
  });
};

module.exports = {
  globalLimiter: createLimiter({
    prefix: "global",
    windowMinutes: 15,
    max: Number(process.env.GLOBAL_RATE_LIMIT_MAX || 300),
    message: "Too many requests, please try again after 15 minutes",
  }),
  assistantLimiter: createLimiter({
    prefix: "assistant",
    windowMinutes: 5,
    max: 20,
    message: "Too many assistant requests. Please try again shortly.",
  }),
  authLimiter: createLimiter({
    prefix: "auth",
    windowMinutes: 15,
    max: 20,
    message: "Too many authentication attempts. Please try again later.",
  }),
  passwordLimiter: createLimiter({
    prefix: "password",
    windowMinutes: 15,
    max: 8,
    message: "Too many password requests. Please try again later.",
  }),
  newsletterLimiter: createLimiter({
    prefix: "newsletter",
    windowMinutes: 15,
    max: 15,
    message: "Too many newsletter requests. Please try again later.",
  }),
  writeLimiter: createLimiter({
    prefix: "write",
    windowMinutes: 5,
    max: 60,
    message: "Too many write requests. Please slow down and try again.",
  }),
};
