const test = require("node:test");
const assert = require("node:assert/strict");
const User = require("./user");

const makeUser = (overrides = {}) =>
  new User({
    name: "Test User",
    email: "test@example.com",
    password: "hashed-password",
    ...overrides,
  });

test("accepts valid current weight entries", async () => {
  const user = makeUser({
    currentWeightKg: 72.5,
    currentWeightUpdatedAt: new Date("2026-12-16T00:00:00.000Z"),
    weightHistory: [
      {
        weightKg: 72.5,
        loggedAt: new Date("2026-12-16T00:00:00.000Z"),
      },
    ],
  });

  await assert.doesNotReject(user.validate());
});

test("rejects weight history entries outside the supported range", async () => {
  const user = makeUser({
    currentWeightKg: 301,
    weightHistory: [
      {
        weightKg: 301,
        loggedAt: new Date("2026-12-16T00:00:00.000Z"),
      },
    ],
  });
  await assert.rejects(user.validate(), (error) => {
    assert.ok(error.errors.currentWeightKg);
    assert.ok(error.errors["weightHistory.0.weightKg"]);
    return true;
  });
});
