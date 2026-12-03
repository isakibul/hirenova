const router = require("express").Router();
const jobControllers = require("./controllers");
const applicationControllers = require("../applications/controllers");
const savedJobControllers = require("../saved-jobs/controllers");
const authenticate = require("../../middleware/authenticate");
const authorize = require("../../middleware/authorize");
const checkUserStatus = require("../../middleware/checkUserStatus");
const ownership = require("../../middleware/ownership");
const { assistantLimiter, writeLimiter } = require("../../middleware/rateLimits");
const { getAuthCookie } = require("../../utils/authCookie");

const optionalAuthenticate = (req, res, next) => {
  if (!req.headers.authorization && !getAuthCookie(req)) {
    next();
    return;
  }

  authenticate(req, res, (err) => {
    if (err) {
      req.user = undefined;
    }
    next();
  });
};

// jobseeker
router.get("/", optionalAuthenticate, jobControllers.findAll);
router.get(
  "/smart-match/recommendations",
  assistantLimiter,
  authenticate,
  checkUserStatus,
  jobControllers.recommended
);
router.get(
  "/recommended",
  assistantLimiter,
  authenticate,
  checkUserStatus,
  jobControllers.recommended
);

router.post(
  "/:id/apply",
  writeLimiter,
  authenticate,
  checkUserStatus,
  authorize(["jobseeker"]),
  applicationControllers.apply
);

router.get(
  "/:id/applications",
  authenticate,
  authorize(["admin", "superadmin", "employer"]),
  applicationControllers.findForJob
);

router.get(
  "/:id/applications/ranking",
  assistantLimiter,
  authenticate,
  authorize(["admin", "superadmin", "employer"]),
  applicationControllers.rankForJob
);

router.post(
  "/:id/save",
  writeLimiter,
  authenticate,
  checkUserStatus,
  authorize(["jobseeker"]),
  savedJobControllers.save
);

router.delete(
  "/:id/save",
  writeLimiter,
  authenticate,
  authorize(["jobseeker"]),
  savedJobControllers.remove
);

router.get("/:id", optionalAuthenticate, jobControllers.findSingle);

// employer/admin
router.post(
  "/",
  writeLimiter,
  authenticate,
  checkUserStatus,
  authorize(["admin", "superadmin", "employer"]),
  jobControllers.create
);

router.delete(
  "/:id",
  writeLimiter,
  authenticate,
  ownership("Job"),
  checkUserStatus,
  authorize(["admin", "superadmin", "employer"]),
  jobControllers.deleteItem
);

router.patch(
  "/:id/status",
  writeLimiter,
  authenticate,
  ownership("Job"),
  checkUserStatus,
  authorize(["admin", "superadmin", "employer"]),
  jobControllers.updateStatus
);

router.patch(
  "/:id/approval",
  writeLimiter,
  authenticate,
  authorize(["admin", "superadmin"]),
  jobControllers.updateApproval
);

router.put(
  "/:id",
  writeLimiter,
  authenticate,
  ownership("Job"),
  checkUserStatus,
  authorize(["admin", "superadmin", "employer"]),
  jobControllers.updateItem
);

router.patch(
  "/:id",
  writeLimiter,
  authenticate,
  ownership("Job"),
  checkUserStatus,
  authorize(["admin", "superadmin", "employer"]),
  jobControllers.updateItemByPatch
);

module.exports = router;
