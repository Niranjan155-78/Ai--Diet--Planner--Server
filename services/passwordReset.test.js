const test = require("node:test");
const assert = require("node:assert/strict");
const {
  createResetToken,
  hashResetToken,
  isSmtpConfigured,
} = require("./passwordReset");

test("creates random reset tokens and stores only a deterministic hash", () => {
  const firstToken = createResetToken();
  const secondToken = createResetToken();

  assert.match(firstToken, /^[a-f0-9]{64}$/);
  assert.notEqual(firstToken, secondToken);
  assert.match(hashResetToken(firstToken), /^[a-f0-9]{64}$/);
  assert.equal(hashResetToken(firstToken), hashResetToken(firstToken));
  assert.notEqual(hashResetToken(firstToken), firstToken);
});

test("requires complete valid SMTP settings before sending reset email", () => {
  const config = {
    SMTP_HOST: "smtp.example.com",
    SMTP_PORT: "587",
    SMTP_USER: "account@example.com",
    SMTP_PASS: "smtp-password",
    SMTP_FROM: "AI Diet Planner <no-reply@example.com>",
  };

  assert.equal(isSmtpConfigured(config), true);
  assert.equal(isSmtpConfigured({ ...config, SMTP_PASS: "" }), false);
  assert.equal(isSmtpConfigured({ ...config, SMTP_PORT: "not-a-port" }), false);
});
