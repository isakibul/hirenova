const nodemailer = require("nodemailer");
const getConfirmationEmailHtml = require("../../utils/confirmationEmail");
const getResetPasswordEmailHtml = require("../../utils/resetPasswordEmail");
const { recordEmailEvent } = require("../../infrastructure/observability/emailEvents");

/**
 * MailHog transporter - Dev Only
 */
const transporter = nodemailer.createTransport({
  host: process.env.EMAIL_HOST,
  port: process.env.EMAIL_PORT,
  secure: process.env.EMAIL_SECURE === "true",
  auth:
    process.env.EMAIL_USER && process.env.EMAIL_PASS
      ? {
          user: process.env.EMAIL_USER,
          pass: process.env.EMAIL_PASS,
        }
      : undefined,
});

const sendTrackedMail = async ({ type, to, subject, html }) => {
  const start = Date.now();

  try {
    const info = await transporter.sendMail({
      from: process.env.EMAIL_FROM || `"Hirenova" <no-reply@hirenova.com>`,
      to,
      subject,
      html,
    });

    await recordEmailEvent({
      type,
      to,
      status: "sent",
      providerMessageId: info.messageId,
      durationMs: Date.now() - start,
    }).catch((error) => {
      console.error("Email event write failed:", error.message);
    });

    return info;
  } catch (error) {
    await recordEmailEvent({
      type,
      to,
      status: "failed",
      errorMessage: error.message,
      durationMs: Date.now() - start,
    }).catch((eventError) => {
      console.error("Email event write failed:", eventError.message);
    });

    throw error;
  }
};

const escapeHtml = (value = "") =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");

const renderNewsletterHtml = ({ subject, previewText = "", body }) => {
  const paragraphs = String(body)
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .map((paragraph) => `<p>${escapeHtml(paragraph).replace(/\n/g, "<br />")}</p>`)
    .join("");

  return `
    <div style="display:none;max-height:0;overflow:hidden;color:transparent;">
      ${escapeHtml(previewText)}
    </div>
    <main style="font-family:Arial,sans-serif;line-height:1.6;color:#111827;max-width:640px;margin:0 auto;padding:24px;">
      <p style="font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#2563eb;font-weight:700;">HireNova Newsletter</p>
      <h1 style="font-size:24px;line-height:1.25;margin:12px 0 20px;">${escapeHtml(subject)}</h1>
      <section style="font-size:15px;color:#1f2937;">${paragraphs}</section>
      <hr style="border:0;border-top:1px solid #e5e7eb;margin:28px 0;" />
      <p style="font-size:12px;color:#64748b;">
        You are receiving this because you subscribed to HireNova updates.
      </p>
    </main>
  `;
};

const sendConfirmationEmail = async (to, confirmUrl) => {
  const html = getConfirmationEmailHtml(confirmUrl);

  await sendTrackedMail({
    type: "confirmation",
    to,
    subject: "Confirm your email address",
    html,
  });
};

const sendResetEmail = async (to, resetLink) => {
  const html = getResetPasswordEmailHtml(resetLink);

  await sendTrackedMail({
    type: "password_reset",
    to,
    subject: "Reset your password",
    html,
  });
};

const sendNewsletterEmail = async ({ to, subject, previewText, body }) => {
  await sendTrackedMail({
    type: "newsletter_campaign",
    to,
    subject,
    html: renderNewsletterHtml({ subject, previewText, body }),
  });
};

const sendApplicationStatusEmail = async ({
  to,
  candidateName = "Candidate",
  jobTitle = "your application",
  status,
  applicationsUrl,
}) => {
  const safeStatus = escapeHtml(status);
  const safeTitle = escapeHtml(jobTitle);
  const safeName = escapeHtml(candidateName);
  const ctaHtml = applicationsUrl
    ? `<p style="margin-top:20px;"><a href="${escapeHtml(applicationsUrl)}" style="display:inline-block;background:#0f6b4f;color:#ffffff;padding:10px 18px;border-radius:6px;text-decoration:none;font-weight:600;">View Your Applications</a></p>`
    : "";

  await sendTrackedMail({
    type: "application_status",
    to,
    subject: `Application update: ${jobTitle} (${status})`,
    html: `
      <main style="font-family:Arial,sans-serif;line-height:1.6;color:#111827;max-width:600px;margin:0 auto;padding:24px;">
        <p style="font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#0f6b4f;font-weight:700;">HireNova</p>
        <h1 style="font-size:22px;margin:10px 0 16px;">Application Status Updated</h1>
        <p>Hi ${safeName},</p>
        <p>Your application for <strong>${safeTitle}</strong> has been updated to <strong style="text-transform:capitalize;">${safeStatus}</strong>.</p>
        ${ctaHtml}
      </main>
    `,
  });
};

const sendJobApprovalEmail = async ({
  to,
  employerName = "Employer",
  jobTitle = "your job listing",
  approvalStatus,
  rejectionNote = "",
  manageJobsUrl,
}) => {
  const isApproved = approvalStatus === "approved";
  const safeTitle = escapeHtml(jobTitle);
  const safeName = escapeHtml(employerName);
  const noteHtml =
    !isApproved && rejectionNote
      ? `<p style="padding:12px;background:#fef2f2;border-left:3px solid #dc2626;color:#991b1b;"><strong>Reviewer note:</strong> ${escapeHtml(rejectionNote)}</p>`
      : "";
  const ctaHtml = manageJobsUrl
    ? `<p style="margin-top:20px;"><a href="${escapeHtml(manageJobsUrl)}" style="display:inline-block;background:#0f6b4f;color:#ffffff;padding:10px 18px;border-radius:6px;text-decoration:none;font-weight:600;">Manage Jobs</a></p>`
    : "";

  await sendTrackedMail({
    type: "job_approval",
    to,
    subject: isApproved
      ? `Job approved: ${jobTitle}`
      : `Job review update: ${jobTitle}`,
    html: `
      <main style="font-family:Arial,sans-serif;line-height:1.6;color:#111827;max-width:600px;margin:0 auto;padding:24px;">
        <p style="font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#0f6b4f;font-weight:700;">HireNova</p>
        <h1 style="font-size:22px;margin:10px 0 16px;">${isApproved ? "Your Job Listing Is Live" : "Job Listing Needs Changes"}</h1>
        <p>Hi ${safeName},</p>
        <p>${
          isApproved
            ? `<strong>${safeTitle}</strong> has been approved and is now visible to candidates.`
            : `<strong>${safeTitle}</strong> was declined during admin review.`
        }</p>
        ${noteHtml}
        ${ctaHtml}
      </main>
    `,
  });
};

module.exports = {
  sendApplicationStatusEmail,
  sendConfirmationEmail,
  sendJobApprovalEmail,
  sendNewsletterEmail,
  sendResetEmail,
};
