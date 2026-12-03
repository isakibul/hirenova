const { verifyEmailToken, generateToken } = require("../../../shared/security/token");
const { findUserByEmail } = require("../../users/users.service");
const { authorizationError, badRequest, notFound } = require("../../../utils/error");
const { setAuthCookie } = require("../../../utils/authCookie");

const confirmEmail = async (req, res, next) => {
  try {
    const { token } = req.params;
    const decoded = verifyEmailToken(token);

    const user = await findUserByEmail(decoded.email);
    if (!user) {
      throw notFound("User not found");
    }

    if (user.status === "active") {
      throw badRequest("Email is already confirmed");
    }

    if (user.status !== "pending") {
      throw authorizationError("Account is not eligible for email confirmation");
    }

    user.status = "active";
    await user.save();

    const payload = {
      id: user.id,
      username: user.username,
      email: user.email,
      role: user.role,
    };

    const access_token = generateToken({ payload });
    setAuthCookie(res, access_token);

    const response = {
      message: "Email confirmed successfully.",
      data: null,
      links: {
        self: `${req.protocol}://${req.get("host")}${req.originalUrl}`,
      },
    };

    return res.status(200).json(response);
  } catch (e) {
    next(e);
  }
};

module.exports = confirmEmail;
