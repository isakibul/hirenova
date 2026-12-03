const { Application, Job, User } = require("../../infrastructure/database/models");
const { badRequest, notFound, authorizationError } = require("../../utils/error");
const { sendApplicationStatusEmail } = require("../../integrations/mailer");
const { getClientLink } = require("../../utils/clientUrl");
const notificationService = require("../notifications/notifications.service");

const isAdminRole = (role) => role === "admin" || role === "superadmin";

const populateApplication = (query) =>
  query
    .populate("job", "title location jobType salary author createdAt updatedAt")
    .populate("applicant", "username email role status resumeUrl createdAt");

const getApplication = async (id) => {
  const application = await populateApplication(Application.findById(id));

  if (!application) {
    throw notFound("Application not found");
  }

  return { ...application._doc, id: application.id };
};

const applyToJob = async ({ jobId, applicantId, coverLetter = "" }) => {
  const job = await Job.findById(jobId);

  if (!job) {
    throw notFound("Job not found");
  }

  if (job.status && job.status !== "open") {
    throw badRequest("This job is closed");
  }

  if (
    job.approvalStatus &&
    job.approvalStatus !== "approved"
  ) {
    throw badRequest("This job is not accepting applications yet");
  }

  if (job.expiresAt && job.expiresAt <= new Date()) {
    throw badRequest("This job has expired");
  }

  if (job.author?.toString() === applicantId) {
    throw badRequest("You cannot apply to your own job");
  }

  const existing = await Application.findOne({
    job: jobId,
    applicant: applicantId,
  });

  if (existing) {
    throw badRequest("You have already applied to this job");
  }

  const application = new Application({
    job: jobId,
    applicant: applicantId,
    coverLetter,
  });

  await application.save();

  if (job.author) {
    const applicant = await User.findById(applicantId).select("username email");
    const applicantName =
      applicant?.username || applicant?.email || "A candidate";

    await notificationService.createNotification({
      recipient: job.author,
      type: "application_submitted",
      title: "New application received",
      message: `${applicantName} applied to ${job.title}.`,
      link: `/manage-jobs/${job.id}/applications`,
      metadata: {
        job: job.id,
        application: application.id,
        applicant: applicantId,
      },
    });
  }

  return getApplication(application.id);
};

const findMine = async ({ applicantId }) => {
  const applications = await populateApplication(
    Application.find({ applicant: applicantId }).sort("-createdAt")
  );

  return applications.map((application) => ({
    ...application._doc,
    id: application.id,
  }));
};

const findForJob = async ({ jobId, user }) => {
  const job = await Job.findById(jobId);

  if (!job) {
    throw notFound("Job not found");
  }

  if (!isAdminRole(user.role) && job.author?.toString() !== user.id) {
    throw authorizationError("Operation not allowed");
  }

  const applications = await populateApplication(
    Application.find({ job: jobId }).sort("-createdAt")
  );

  return applications.map((application) => ({
    ...application._doc,
    id: application.id,
  }));
};

const updateStatus = async ({ applicationId, status, user }) => {
  const application = await Application.findById(applicationId).populate("job");

  if (!application) {
    throw notFound("Application not found");
  }

  const author = application.job?.author?.toString();

  if (!isAdminRole(user.role) && author !== user.id) {
    throw authorizationError("Operation not allowed");
  }

  const previousStatus = application.status;
  application.status = status;
  await application.save();

  if (previousStatus !== status && application.applicant) {
    const jobTitle = application.job?.title || "your application";
    await notificationService.createNotification({
      recipient: application.applicant,
      type: "application_status",
      title: "Application status updated",
      message: `Your application for ${jobTitle} is now ${status}.`,
      link: `/applications`,
      metadata: {
        job: application.job?.id,
        application: application.id,
        status,
      },
    });

    if (["shortlisted", "hired", "rejected"].includes(status)) {
      const applicant = await User.findById(application.applicant)
        .select("email username preferences.applicationUpdates")
        .lean();

      if (
        applicant?.email &&
        applicant.preferences?.applicationUpdates !== false
      ) {
        let applicationsUrl = "";
        try {
          applicationsUrl = getClientLink("/applications");
        } catch {
          applicationsUrl = "";
        }

        void sendApplicationStatusEmail({
          to: applicant.email,
          candidateName: applicant.username || "Candidate",
          jobTitle,
          status,
          applicationsUrl,
        }).catch(() => undefined);
      }
    }
  }

  return getApplication(application.id);
};

const deleteApplication = async ({ applicationId, user }) => {
  const application = await Application.findById(applicationId).populate("job");

  if (!application) {
    throw notFound("Application not found");
  }

  const author = application.job?.author?.toString();
  const applicantId = application.applicant?.toString();
  const isApplicant = applicantId === user.id;

  if (!isAdminRole(user.role) && author !== user.id && !isApplicant) {
    throw authorizationError("Operation not allowed");
  }

  if (
    isApplicant &&
    !isAdminRole(user.role) &&
    author !== user.id &&
    !["submitted", "reviewing"].includes(application.status)
  ) {
    throw badRequest("Only submitted or reviewing applications can be withdrawn");
  }

  await application.deleteOne();

  if (isApplicant && author && author !== user.id && application.job?.title) {
    await notificationService.createNotification({
      recipient: author,
      type: "application",
      title: "Application withdrawn",
      message: `${user.username || user.email || "A candidate"} withdrew their application for ${application.job.title}.`,
      link: `/manage-jobs/${application.job.id}/applications`,
      metadata: {
        job: application.job.id,
        application: application.id,
      },
    }).catch(() => undefined);
  }

  return { id: application.id };
};

const count = (filter = {}) => Application.countDocuments(filter);

module.exports = {
  applyToJob,
  deleteApplication,
  findMine,
  findForJob,
  updateStatus,
  count,
};
