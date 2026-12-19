const test = require("node:test");
const assert = require("node:assert/strict");
const { buildInHousePlan } = require("./inHouseDietPlanner");

test("builds a complete seven-day plan without external services", () => {
  const plan = buildInHousePlan({});

  assert.equal(plan.weekly.length, 7);
  for (const day of plan.weekly) {
    assert.deepEqual(Object.keys(day.meals), ["breakfast", "lunch", "dinner", "snacks"]);
    assert.ok(Object.values(day.meals).every((meal) => meal.length > 0));
  }
  assert.equal(new Set(plan.weekly.map((day) => day.meals.breakfast)).size, 6);
});

test("creates a different weekly schedule for each generated entry", () => {
  const first = buildInHousePlan({ seed: "entry-one" });
  const second = buildInHousePlan({ seed: "entry-two" });

  const firstSchedule = JSON.stringify(first.weekly);
  const secondSchedule = JSON.stringify(second.weekly);

  assert.notEqual(firstSchedule, secondSchedule);
  assert.equal(first.weekly.length, 7);
  assert.equal(second.weekly.length, 7);
});

test("selects different meal options for weight-loss and weight-gain goals", () => {
  const weightLossPlan = buildInHousePlan({
    goal: "weight-loss",
    seed: "same-profile-seed",
  });
  const weightGainPlan = buildInHousePlan({
    goal: "weight-gain",
    seed: "same-profile-seed",
  });

  assert.notDeepEqual(weightLossPlan.weekly, weightGainPlan.weekly);
});

test("uses diabetes guidance in meal selection and avoids added sugar", () => {
  const baseline = buildInHousePlan({ seed: "diabetes-seed" });
  const plan = buildInHousePlan({
    conditions: ["diabetes"],
    seed: "diabetes-seed",
  });

  assert.notDeepEqual(plan.weekly, baseline.weekly);
  assert.ok(plan.notes.some((note) => note.includes("diabetes")));
  assert.ok(plan.weekly.every((day) =>
    Object.values(day.meals).every((meal) => meal.includes("do not add sugar")),
  ));
});

test("does not use medication names to change the plan and adds an interaction warning", () => {
  const baseline = buildInHousePlan({ seed: "medication-seed" });
  const withMedication = buildInHousePlan({
    medications: "example medicine",
    seed: "medication-seed",
  });

  assert.deepEqual(withMedication.weekly, baseline.weekly);
  assert.ok(withMedication.notes.some((note) => note.includes("Medication-food interactions")));
  assert.ok(withMedication.notes.every((note) => !note.includes("example medicine")));
});

test("filters recipes for vegan, gluten-free, dairy-free, and soy-free needs", () => {
  const plan = buildInHousePlan({
    dietaryRestrictions: ["vegan", "gluten-free", "dairy-free"],
    allergies: "soy",
  });
  const allMeals = plan.weekly.flatMap((day) => Object.values(day.meals)).join(" ").toLowerCase();

  assert.doesNotMatch(allMeals, /\b(chicken|egg|yogurt|salmon|tuna|tofu|soy|bread|pasta)\b/);
});

test("filters meals containing listed common allergens", () => {
  const plan = buildInHousePlan({ allergies: "egg, fish, dairy" });
  const allMeals = plan.weekly.flatMap((day) => Object.values(day.meals)).join(" ").toLowerCase();

  assert.doesNotMatch(allMeals, /\b(egg|salmon|tuna|yogurt|greek yogurt)\b/);
});

test("returns a clear error when no safe meal options remain", () => {
  assert.throws(
    () => buildInHousePlan({
      dietaryRestrictions: ["vegan", "gluten-free"],
      allergies: "oats, banana, chia, chickpea, spinach, tomato, quinoa, avocado, beans",
    }),
    { code: "NO_COMPATIBLE_MEALS" },
  );
});

test("does not silently ignore dietary restrictions the planner cannot support", () => {
  assert.throws(
    () => buildInHousePlan({ dietaryRestrictions: ["keto"] }),
    { code: "UNSUPPORTED_RESTRICTION" },
  );
});

test("does not silently ignore an unsupported diet preference", () => {
  assert.throws(
    () => buildInHousePlan({ dietPreference: "pescatarian" }),
    { code: "UNSUPPORTED_PREFERENCE" },
  );
});

test("adds preparation guidance for low-sodium and low-sugar requests", () => {
  const plan = buildInHousePlan({
    dietaryRestrictions: ["low-sodium", "low-sugar"],
  });
  const meal = plan.weekly[0].meals.breakfast;

  assert.match(meal, /without added salt/);
  assert.match(meal, /do not add sugar/);
});
