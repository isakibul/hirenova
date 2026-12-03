const Joi = require("joi");
const { User } = require("../../../infrastructure/database/models");
const { authorizationError, badRequest } = require("../../../utils/error");
const { generateHash } = require("../../../utils/hashing");

const resetPasswordSchema = Joi.object({
  newPassword: Joi.string()
    .min(8)
    .max(50)
    .pattern(new RegExp("^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d).+$"))
    .message(
      "Password must contain at least one uppercase letter, one lowercase letter, and one number"
    )
    .required(),
});

const resetPassword = async (req, res, next) => {
  try {
    const token = typeof req.query.token === "string" ? req.query.token.trim() : "";

    if (!token) {
      throw badRequest("Reset token is required");
    }

    const { error, value } = resetPasswordSchema.validate(
      { newPassword: req.body?.newPassword },
      { abortEarly: false }
    );

    if (error) {
      throw badRequest(error.details.map((detail) => detail.message).join(", "));
    }

    const user = await User.findOne({
      resetPasswordToken: token,
      resetPasswordTokenExpires: { $gt: Date.now() },
    });

    if (!user) {
      throw badRequest("Invalid or expired token");
    }

    if (user.status !== "active" && user.status !== "pending") {
      throw authorizationError("Account is not eligible for password reset");
    }

    const hashedPassword = await generateHash(value.newPassword);
    user.password = hashedPassword;
    user.resetPasswordToken = undefined;
    user.resetPasswordTokenExpires = undefined;
    await user.save();

    res.status(200).json({
      code: 200,
      message: "Password has been reset successfully",
    });
  } catch (e) {
    next(e);
  }
};

module.exports = resetPassword;
