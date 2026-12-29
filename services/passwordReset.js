const crypto = require("crypto");
const nodemailer = require("nodemailer");

const createResetToken = () => crypto.randomBytes(32).toString("hex");

const hashResetToken = (token) =>
  crypto.createHash("sha256").update(token).digest("hex");

const getSmtpConfig = (env = process.env) => {
  const port = Number(env.SMTP_PORT || 587);
  if (
    !env.SMTP_HOST ||
    !env.SMTP_USER ||
    !env.SMTP_PASS ||
    !env.SMTP_FROM ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535
  ) {
    return null;
  }

  return {
    host: env.SMTP_HOST,
    port,
    secure: env.SMTP_SECURE === "true",
    auth: {
      user: env.SMTP_USER,
      pass: env.SMTP_PASS,
    },
    from: env.SMTP_FROM,
  };
};

const isSmtpConfigured = (env = process.env) => Boolean(getSmtpConfig(env));

const sendPasswordResetEmail = async (email, token, env = process.env) => {
  const config = getSmtpConfig(env);
  if (!config) {
    throw new Error("SMTP password reset settings are incomplete.");
  }

  const clientUrl = env.CLIENT_URL || "http://localhost:3000";
  const resetUrl = new URL("/reset-password", clientUrl);
  resetUrl.searchParams.set("token", token);
  const transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: {
      user: config.auth.user,
      pass: config.auth.pass,
    },
  });

  await transporter.sendMail({
    from: config.from,
    to: email,
    subject: "Reset your AI Diet Planner password",
    text: `Use this link to reset your password. It expires in 30 minutes:\n\n${resetUrl.toString()}\n\nIf you did not request this, you can ignore this email.`,
    html: `<p>Use the link below to reset your password. It expires in 30 minutes.</p><p><a href="${resetUrl.toString()}">Reset password</a></p><p>If you did not request this, you can ignore this email.</p>`,
  });
};

module.exports = {
  createResetToken,
  hashResetToken,
  isSmtpConfigured,
  sendPasswordResetEmail,
};
