const User = require("../../model/User");
const { generateHash } = require("../../utils/hashing");
const logger = require("../observability/logger");

const ALLOWED_BOOTSTRAP_ROLES = new Set(["admin", "superadmin"]);

const sanitizeUsername = (value = "") => {
  const cleaned = String(value)
    .trim()
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(0, 50);

  return cleaned.length >= 3 ? cleaned : "superadmin";
};

const ensureInitialAdmin = async () => {
  const email = process.env.INITIAL_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.INITIAL_ADMIN_PASSWORD?.trim();

  if (!email || !password) {
    return;
  }

  const requestedRole = (process.env.INITIAL_ADMIN_ROLE || "superadmin").trim().toLowerCase();
  const role = ALLOWED_BOOTSTRAP_ROLES.has(requestedRole) ? requestedRole : "superadmin";
  const username = sanitizeUsername(
    process.env.INITIAL_ADMIN_USERNAME || email.split("@")[0] || "superadmin"
  );

  const existingAdmin = await User.findOne({
    role: { $in: ["admin", "superadmin"] },
  })
    .select("_id email role")
    .lean();

  if (existingAdmin) {
    return;
  }

  const existingByIdentity = await User.findOne({
    $or: [{ email }, { username }],
  })
    .select("_id email username role")
    .lean();

  if (existingByIdentity) {
    logger.warn("Initial admin bootstrap skipped: email or username already exists", {
      component: "bootstrap",
      email,
      username,
    });
    return;
  }

  const hashedPassword = await generateHash(password);

  await User.create({
    username,
    email,
    password: hashedPassword,
    role,
    status: "active",
  });

  logger.info("Initial admin account created", {
    component: "bootstrap",
    email,
    username,
    role,
  });
};

module.exports = {
  ensureInitialAdmin,
};
