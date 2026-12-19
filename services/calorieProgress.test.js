const test = require("node:test");
const assert = require("node:assert/strict");
const {
  buildCalorieProgressReports,
  getSevenDayProgressRange,
} = require("./calorieProgress");

test("builds a seven-day calorie report per patient with zero-log days", () => {
  const now = new Date("2026-12-12T13:00:00.000Z");
  const reports = buildCalorieProgressReports(
    [
      {
        userId: "patient-1",
        meal: "Breakfast",
        calories: 350,
        createdAt: new Date("2026-12-12T08:00:00.000Z"),
      },
      {
        userId: "patient-1",
        meal: "Lunch",
        calories: 600,
        createdAt: new Date("2026-12-12T12:00:00.000Z"),
      },
      {
        userId: "patient-1",
        meal: "Dinner",
        calories: 0,
        status: "skipped",
        createdAt: new Date("2026-12-12T18:00:00.000Z"),
      },
      {
        userId: "patient-1",
        meal: "Old snack",
        calories: 100,
        createdAt: new Date("2026-12-05T12:00:00.000Z"),
      },
    ],
    ["patient-1", "patient-2"],
    now,
  );

  const patientOne = reports.get("patient-1");
  const patientTwo = reports.get("patient-2");
  assert.equal(patientOne.totalCalories, 950);
  assert.equal(patientOne.loggedMealCount, 3);
  assert.equal(patientOne.days.length, 7);
  assert.equal(patientOne.days[6].meals.length, 3);
  assert.equal(patientOne.days[6].meals[0].status, "ate");
  assert.equal(patientOne.days[6].meals[2].status, "skipped");
  assert.equal(patientTwo.totalCalories, 0);
  assert.ok(patientTwo.days.every((day) => day.meals.length === 0));
});

test("returns UTC date boundaries for the seven-day report", () => {
  const { startDate, endDate, dates } = getSevenDayProgressRange(
    new Date("2026-12-12T13:00:00.000Z"),
  );

  assert.equal(startDate.toISOString(), "2026-12-06T00:00:00.000Z");
  assert.equal(endDate.toISOString(), "2026-12-13T00:00:00.000Z");
  assert.equal(dates.length, 7);
});
