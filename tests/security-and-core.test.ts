import { describe, it } from "node:test";
import assert from "node:assert/strict";

const { validateRuntimeEnv, getAllowedOrigins } = require("../src/config/env");
const {
  createCsrfToken,
  verifyCsrfToken,
  getCsrfCookieOptions,
} = require("../src/utils/csrf");
const {
  getAuthCookie,
  getCookieOptions,
} = require("../src/utils/authCookie");
const { getClientLink } = require("../src/utils/clientUrl");
const { jobSchema } = require("../src/modules/jobs/jobs.validation");
const {
  getResumeFilename,
  getResumeUrl,
  validateOwnResumeUrl,
} = require("../src/modules/auth/controllers/resumeAccess");

describe("Production environment validation", () => {
  const validProdEnv = {
    NODE_ENV: "production",
    DATABASE_CONNECTION_URL: "mongodb://127.0.0.1:27018",
    DB_NAME: "hirenova",
    CLIENT_URL: "https://hirenova.isakibul.online",
    CORS_ORIGINS: "https://hirenova.isakibul.online",
    ACCESS_TOKEN_SECRET: "a".repeat(64),
    EMAIL_SECRET: "b".repeat(64),
    CSRF_SECRET: "c".repeat(64),
    OBSERVABILITY_HASH_SECRET: "d".repeat(64),
    EMAIL_HOST: "smtp.gmail.com",
    EMAIL_PORT: "465",
    EMAIL_FROM: "HireNova <no-reply@hirenova.isakibul.online>",
    S3_BUCKET: "hirenova-resumes",
    S3_ACCESS_KEY: "minio-user",
    S3_SECRET_KEY: "minio-secret-key",
    RATE_LIMIT_STORE: "redis",
    REDIS_HOST: "127.0.0.1",
    REDIS_PORT: "6379",
  };

  it("passes with a complete production environment", () => {
    assert.deepEqual(validateRuntimeEnv(validProdEnv), []);
  });

  it("rejects placeholder or short secrets and non-redis rate limit store", () => {
    const errors = validateRuntimeEnv({
      ...validProdEnv,
      ACCESS_TOKEN_SECRET: "replace-with-secret",
      EMAIL_SECRET: "short",
      RATE_LIMIT_STORE: "memory",
    });

    assert.ok(errors.some((e) => e.includes("ACCESS_TOKEN_SECRET")));
    assert.ok(errors.some((e) => e.includes("EMAIL_SECRET")));
    assert.ok(errors.some((e) => e.includes("RATE_LIMIT_STORE")));
  });

  it("parses CSV CORS origins cleanly", () => {
    const origins = getAllowedOrigins({
      NODE_ENV: "production",
      CORS_ORIGINS: "https://hirenova.isakibul.online, https://admin.isakibul.online ",
    });

    assert.deepEqual(origins, [
      "https://hirenova.isakibul.online",
      "https://admin.isakibul.online",
    ]);
  });
});

describe("CSRF and auth cookie security", () => {
  it("verifies valid signed CSRF tokens and rejects tampered ones", () => {
    const token = createCsrfToken();
    assert.equal(verifyCsrfToken(token), true);
    assert.equal(verifyCsrfToken(`${token}tampered`), false);
    assert.equal(verifyCsrfToken("malformed"), false);
  });

  it("applies AUTH_COOKIE_DOMAIN when configured", () => {
    const prevDomain = process.env.AUTH_COOKIE_DOMAIN;
    try {
      process.env.AUTH_COOKIE_DOMAIN = ".hirenova.isakibul.online";
      assert.equal(getCookieOptions().domain, ".hirenova.isakibul.online");
      assert.equal(getCsrfCookieOptions().domain, ".hirenova.isakibul.online");
    } finally {
      if (prevDomain === undefined) delete process.env.AUTH_COOKIE_DOMAIN;
      else process.env.AUTH_COOKIE_DOMAIN = prevDomain;
    }
  });

  it("safely parses malformed percent-encoded cookies without throwing", () => {
    const token = getAuthCookie({
      headers: { cookie: "bad=%E0%A4%A; hirenova_access=hello%20world" },
    });
    assert.equal(token, "hello world");
  });
});

describe("Client URL generation", () => {
  it("builds clean client links without double slashes", () => {
    const prevClientUrl = process.env.CLIENT_URL;
    try {
      process.env.CLIENT_URL = "https://hirenova.isakibul.online/";
      assert.equal(
        getClientLink("/confirm-email?token=abc"),
        "https://hirenova.isakibul.online/confirm-email?token=abc"
      );
    } finally {
      if (prevClientUrl === undefined) delete process.env.CLIENT_URL;
      else process.env.CLIENT_URL = prevClientUrl;
    }
  });
});

describe("Job validation contract", () => {
  it("accepts a valid job payload", () => {
    const { error } = jobSchema.validate({
      title: "Senior Full-Stack Engineer",
      location: "Remote",
      jobType: "remote",
      experienceMin: 2,
      experienceMax: 5,
      salary: 90000,
    });
    assert.equal(error, undefined);
  });

  it("rejects experienceMin greater than experienceMax", () => {
    const { error } = jobSchema.validate({
      title: "Senior Backend Node Engineer",
      experienceMin: 6,
      experienceMax: 3,
    });
    assert.ok(error);
  });
});

describe("Resume access and relative URLs", () => {
  it("generates relative same-origin resume paths without leaking host", () => {
    const url = getResumeUrl({}, "user123-resume.pdf");
    assert.equal(url, "/api/v1/auth/resumes/user123-resume.pdf");
  });

  it("handles malformed percent encoding in resume URLs safely", () => {
    assert.equal(getResumeFilename("/api/v1/auth/resumes/%E0%A4%A"), "");
  });

  it("rejects resume URLs owned by another user", () => {
    assert.throws(() => {
      validateOwnResumeUrl("userA", "/api/v1/auth/resumes/userB-123.pdf");
    });
    assert.doesNotThrow(() => {
      validateOwnResumeUrl("userA", "/api/v1/auth/resumes/userA-123.pdf");
    });
  });
});
