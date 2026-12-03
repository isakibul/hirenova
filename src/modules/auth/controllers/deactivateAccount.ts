const bcrypt = require("bcryptjs");
const { findUserById } = require("../../users/users.service");
const { badRequest, notFound } = require("../../../utils/error");
const { clearAuthCookie } = require("../../../utils/authCookie");
const { blacklistToken } = require("../../../utils/tokenBlacklist");
const tokenService = require("../../../shared/security/token");

const deactivateAccount = async (req, res, next) => {
  try {
    const { password } = req.body;

    if (!password) {
      throw badRequest("Password is required");
    }

    const user = await findUserById(req.user.id);

    if (!user) {
      throw notFound("User not found");
    }

    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      throw badRequest("Password is incorrect");
    }

    user.status = "suspended";
    await user.save();

    if (req.token) {
      try {
        const decoded = tokenService.verifyToken({ token: req.token });
        const ttl = decoded?.exp
          ? Math.max(decoded.exp - Math.floor(Date.now() / 1000), 60)
          : 8 * 60 * 60;
        await blacklistToken(req.token, ttl);
      } catch {
        // Ignore decode errors during deactivation cleanup
      }
    }
    clearAuthCookie(res);

    res.status(200).json({
      code: 200,
      message: "Account deactivated successfully",
    });
  } catch (e) {
    next(e);
  }
};

module.exports = deactivateAccount;
