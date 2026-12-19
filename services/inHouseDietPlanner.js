const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

function hashSeed(seed) {
  if (seed == null || seed === "") return 0;
  let hash = 2166136261;
  const text = String(seed);
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

const makeMeal = (description, ingredients, tags, allergens = []) => ({
  description,
  ingredients,
  tags: new Set(tags),
  allergens: new Set([
    ...allergens,
    ...(/\b(lentils?|chickpeas?|beans?|peas?|tofu|edamame|soy milk)\b/i.test(ingredients.join(" "))
      ? ["legume"]
      : []),
    ...(/\b(seeds?|chia)\b/i.test(ingredients.join(" ")) ? ["seed"] : []),
  ]),
});

const MEALS = {
  breakfast: [
    makeMeal(
      "50 g steel-cut oats cooked in 250 ml unsweetened soy milk, topped with 1 sliced banana and 1 tablespoon chia seeds.",
      ["oats", "banana", "chia", "soy milk"],
      ["vegan", "vegetarian", "dairy-free"],
      ["soy", "gluten"],
    ),
    makeMeal(
      "2 eggs scrambled with 1 cup spinach and 1 chopped tomato, served with 150 g boiled potato; cook with herbs and a little olive oil.",
      ["egg", "spinach", "tomato", "potato", "olive oil"],
      ["vegetarian", "gluten-free", "dairy-free"],
      ["egg"],
    ),
    makeMeal(
      "200 g plain Greek yogurt with 100 g blueberries and 15 g pumpkin seeds; choose unsweetened yogurt.",
      ["Greek yogurt", "blueberries", "pumpkin seeds"],
      ["vegetarian", "gluten-free"],
      ["dairy"],
    ),
    makeMeal(
      "2 medium chickpea-flour pancakes made with 60 g flour, spinach, and tomato; pan-cook with a little olive oil.",
      ["chickpea flour", "spinach", "tomato", "olive oil"],
      ["vegan", "vegetarian", "gluten-free", "dairy-free"],
      [],
    ),
    makeMeal(
      "60 g dry quinoa simmered in water with 1 banana and cinnamon.",
      ["quinoa", "banana", "cinnamon"],
      ["vegan", "vegetarian", "gluten-free", "dairy-free"],
    ),
    makeMeal(
      "1 slice (40 g) whole-grain toast topped with 50 g mashed avocado and 100 g white beans; add lemon and black pepper.",
      ["whole-grain bread", "avocado", "white beans", "lemon"],
      ["vegan", "vegetarian", "dairy-free"],
      ["gluten"],
    ),
  ],
  lunch: [
    makeMeal(
      "150 g cooked lentils and 150 g cooked brown rice with 1 cup spinach and tomato; simmer with garlic, cumin, and lemon.",
      ["lentils", "brown rice", "spinach", "tomato", "garlic", "lemon"],
      ["vegan", "vegetarian", "gluten-free", "dairy-free"],
    ),
    makeMeal(
      "120 g cooked chicken and 150 g cooked quinoa with roasted peppers and cucumber; season with herbs and lemon.",
      ["chicken", "quinoa", "bell pepper", "cucumber", "lemon"],
      ["gluten-free", "dairy-free"],
    ),
    makeMeal(
      "150 g tofu and 150 g cooked brown rice with broccoli and carrots; stir-fry with ginger and a little oil.",
      ["tofu", "brown rice", "broccoli", "carrot", "ginger"],
      ["vegan", "vegetarian", "gluten-free", "dairy-free"],
      ["soy"],
    ),
    makeMeal(
      "120 g drained tuna with 200 g boiled potato and green beans; use plain tuna, lemon, and olive oil.",
      ["tuna", "potato", "green beans", "lemon", "olive oil"],
      ["gluten-free", "dairy-free"],
      ["fish"],
    ),
    makeMeal(
      "130 g black beans and 150 g cooked brown rice with corn, tomato, and avocado; season with lime and cumin.",
      ["black beans", "corn", "brown rice", "tomato", "avocado", "lime"],
      ["vegan", "vegetarian", "gluten-free", "dairy-free"],
    ),
    makeMeal(
      "2 boiled eggs with 200 g roasted potatoes and spinach; add herbs and a little olive oil.",
      ["egg", "potato", "spinach", "olive oil"],
      ["vegetarian", "gluten-free", "dairy-free"],
      ["egg"],
    ),
  ],
  dinner: [
    makeMeal(
      "120 g baked salmon with 200 g potatoes and 1 cup broccoli; bake with lemon, dill, and a little olive oil.",
      ["salmon", "potato", "broccoli", "lemon", "olive oil"],
      ["gluten-free", "dairy-free"],
      ["fish"],
    ),
    makeMeal(
      "150 g cooked chickpeas in tomato curry with 150 g cooked brown rice; simmer with garlic, ginger, and mild spices.",
      ["chickpeas", "tomato", "brown rice", "garlic", "ginger"],
      ["vegan", "vegetarian", "gluten-free", "dairy-free"],
    ),
    makeMeal(
      "150 g tofu with 150 g cooked rice, broccoli, and peppers; stir-fry with ginger and a little oil.",
      ["tofu", "rice", "broccoli", "bell pepper", "ginger"],
      ["vegan", "vegetarian", "gluten-free", "dairy-free"],
      ["soy"],
    ),
    makeMeal(
      "120 g chicken and 100 g cooked lentils in vegetable stew; serve with 150 g cooked brown rice and herbs.",
      ["chicken", "lentils", "carrot", "tomato", "brown rice"],
      ["gluten-free", "dairy-free"],
    ),
    makeMeal(
      "150 g beans in vegetable chili with 150 g cooked brown rice; simmer tomato and peppers with cumin.",
      ["beans", "tomato", "bell pepper", "brown rice", "cumin"],
      ["vegan", "vegetarian", "gluten-free", "dairy-free"],
    ),
    makeMeal(
      "75 g dry whole-wheat pasta with 100 g cooked lentils in tomato sauce and spinach; simmer with garlic and herbs.",
      ["whole-wheat pasta", "lentils", "tomato", "spinach", "garlic"],
      ["vegan", "vegetarian", "dairy-free"],
      ["gluten"],
    ),
  ],
  snacks: [
    makeMeal(
      "1 apple with 1 tablespoon sunflower-seed butter.",
      ["apple", "sunflower-seed butter"],
      ["vegan", "vegetarian", "gluten-free", "dairy-free"],
      ["sunflower seed"],
    ),
    makeMeal(
      "200 g plain yogurt with 100 g blueberries; choose unsweetened yogurt.",
      ["yogurt", "blueberries"],
      ["vegetarian", "gluten-free"],
      ["dairy"],
    ),
    makeMeal(
      "1 small handful of roasted chickpeas; season with paprika and lemon, without added salt.",
      ["chickpeas", "paprika", "lemon"],
      ["vegan", "vegetarian", "gluten-free", "dairy-free"],
    ),
    makeMeal(
      "Carrot and cucumber sticks with 3 tablespoons lemon-herb hummus made without tahini.",
      ["carrot", "cucumber", "chickpeas", "lemon"],
      ["vegan", "vegetarian", "gluten-free", "dairy-free"],
    ),
    makeMeal(
      "1 small bowl of steamed edamame; choose plain, unsalted pods.",
      ["edamame"],
      ["vegan", "vegetarian", "gluten-free", "dairy-free"],
      ["soy"],
    ),
    makeMeal(
      "1 boiled egg with 1 orange.",
      ["egg", "orange"],
      ["vegetarian", "gluten-free", "dairy-free"],
      ["egg"],
    ),
  ],
};

const ALLERGEN_ALIASES = {
  "tree nut": ["tree nut", "almond", "cashew", "walnut", "pistachio", "hazelnut", "pecan", "macadamia", "nut", "nuts"],
  peanut: ["peanut", "groundnut", "nut", "nuts"],
  dairy: ["dairy", "milk", "yogurt", "cheese", "butter", "cream", "whey"],
  egg: ["egg"],
  soy: ["soy", "tofu", "edamame"],
  gluten: ["gluten", "wheat", "barley", "rye"],
  fish: ["fish", "salmon", "tuna"],
  shellfish: ["shellfish", "shrimp", "prawn", "crab", "lobster"],
  sesame: ["sesame", "tahini"],
  "sunflower seed": ["sunflower seed"],
  legume: ["legume", "lentil", "chickpea", "bean", "pea"],
  seed: ["seed", "chia", "pumpkin seed", "sunflower seed"],
};

const normalize = (value) => value.toLowerCase().replace(/[-_]/g, " ").trim();

const containsTerm = (text, term) => {
  const escapedTerm = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pluralSuffix = term.endsWith("y")
    ? `(?:y|ies)`
    : `(?:s|es)?`;
  const singular = term.endsWith("y") ? escapedTerm.slice(0, -1) : escapedTerm;
  return new RegExp(`\\b${singular}${pluralSuffix}\\b`, "i").test(text);
};

function isAllergen(recipe, allergyText, allergyTerms) {
  for (const [allergen, aliases] of Object.entries(ALLERGEN_ALIASES)) {
    if (
      recipe.allergens.has(allergen) &&
      aliases.some((alias) => containsTerm(allergyText, alias))
    ) {
      return true;
    }
  }

  return allergyTerms.some((term) =>
    recipe.ingredients.some((ingredient) =>
      containsTerm(ingredient, term) || containsTerm(term, ingredient),
    ),
  );
}

function isAllowedByDiet(recipe, restrictions, preference) {
  const isVegan = restrictions.includes("vegan") || preference === "vegan";
  const isVegetarian = isVegan || restrictions.includes("vegetarian") || preference === "vegetarian";

  if (isVegan && !recipe.tags.has("vegan")) return false;
  if (isVegetarian && !recipe.tags.has("vegetarian")) return false;
  if (restrictions.includes("gluten free") && !recipe.tags.has("gluten-free")) return false;
  if (restrictions.includes("dairy free") && !recipe.tags.has("dairy-free")) return false;
  return true;
}

function scoreMealForProfile(meal, goal, conditions) {
  const ingredients = meal.ingredients.join(" ").toLowerCase();
  const has = (terms) => terms.some((term) => ingredients.includes(term));
  const proteinSources = [
    "chicken", "egg", "yogurt", "tofu", "tuna", "salmon",
    "lentils", "beans", "chickpeas", "edamame",
  ];
  const fibreSources = [
    "oats", "beans", "lentils", "chickpeas", "brown rice",
    "quinoa", "spinach", "broccoli", "apple", "chia",
  ];
  const energySources = [
    "avocado", "seeds", "rice", "potato", "pasta",
    "bread", "quinoa", "oats", "beans",
  ];
  let score = 0;

  if (["weight-loss", "lose", "obesity"].includes(goal)) {
    if (has(proteinSources)) score += 2;
    if (has(fibreSources)) score += 2;
    if (has(["avocado", "seeds", "pasta"])) score -= 1;
  } else if (["weight-gain", "gain"].includes(goal)) {
    if (has(proteinSources)) score += 2;
    if (has(energySources)) score += 2;
  } else if (goal === "muscle-building") {
    if (has(proteinSources)) score += 3;
    if (has(energySources)) score += 1;
  }

  if (conditions.includes("diabetes")) {
    if (has(proteinSources)) score += 1;
    if (has(fibreSources)) score += 2;
  }
  if (conditions.includes("hypertension") || conditions.includes("heart disease")) {
    if (has(fibreSources)) score += 1;
  }

  return score;
}

function buildInHousePlan({
  dietaryRestrictions = [],
  dietPreference = "",
  allergies = "",
  goal = "",
  conditions = [],
  medications = "",
  seed = "",
}) {
  if (
    dietaryRestrictions != null &&
    (!Array.isArray(dietaryRestrictions) || dietaryRestrictions.some((item) => typeof item !== "string"))
  ) {
    const error = new Error("Dietary restrictions must be a list of supported text values.");
    error.code = "UNSUPPORTED_RESTRICTION";
    throw error;
  }
  if (allergies != null && typeof allergies !== "string") {
    const error = new Error("Allergies must be provided as text so the planner can filter ingredients.");
    error.code = "INVALID_ALLERGY_INPUT";
    throw error;
  }
  if (dietPreference != null && typeof dietPreference !== "string") {
    const error = new Error("Diet preference must be provided as a supported text value.");
    error.code = "UNSUPPORTED_PREFERENCE";
    throw error;
  }

  const restrictions = Array.isArray(dietaryRestrictions)
    ? dietaryRestrictions.map(normalize)
    : [];
  const selectedConditions = Array.isArray(conditions)
    ? conditions.filter((condition) => typeof condition === "string").map(normalize)
    : [];
  const normalizedGoal = typeof goal === "string" ? goal.toLowerCase().trim() : "";
  const preference = typeof dietPreference === "string" ? normalize(dietPreference) : "";
  const supportedRestrictions = new Set([
    "none",
    "vegan",
    "vegetarian",
    "gluten free",
    "dairy free",
    "low sodium",
    "low sugar",
  ]);
  const unsupportedRestrictions = restrictions.filter((restriction) => !supportedRestrictions.has(restriction));
  if (unsupportedRestrictions.length > 0) {
    const error = new Error(`The in-house planner does not support these restrictions yet: ${unsupportedRestrictions.join(", ")}.`);
    error.code = "UNSUPPORTED_RESTRICTION";
    throw error;
  }
  if (!["", "balanced", "balanced diet", "vegan", "vegetarian"].includes(preference)) {
    const error = new Error(`The in-house planner does not support the "${preference}" diet preference yet.`);
    error.code = "UNSUPPORTED_PREFERENCE";
    throw error;
  }
  const allergyText = typeof allergies === "string" && normalize(allergies) !== "none"
    ? normalize(allergies)
    : "";
  const allergyTerms = allergyText
    .replace(/\b(i am|i'm|allergic|allergy|to)\b/g, "")
    .split(/[,;\n]|\band\b/)
    .map((term) => term.trim())
    .filter(Boolean);

  const availableMeals = {};
  for (const [mealType, meals] of Object.entries(MEALS)) {
    availableMeals[mealType] = meals.filter(
      (meal) =>
        isAllowedByDiet(meal, restrictions, preference) &&
        !isAllergen(meal, allergyText, allergyTerms),
    );
    if (availableMeals[mealType].length === 0) {
      const error = new Error(`No safe ${mealType} options match the selected restrictions and allergies.`);
      error.code = "NO_COMPATIBLE_MEALS";
      throw error;
    }
  }

  const weekly = DAYS.map((day, dayIndex) => ({
    day,
    meals: Object.fromEntries(
      Object.entries(availableMeals).map(([mealType, meals], mealIndex) => {
        const rankedMeals = meals.slice().sort((first, second) => {
          const scoreDifference =
            scoreMealForProfile(second, normalizedGoal, selectedConditions) -
            scoreMealForProfile(first, normalizedGoal, selectedConditions);
          if (scoreDifference !== 0) return scoreDifference;
          if (seed == null || seed === "") return 0;
          return (
            hashSeed(`${seed}-${mealType}-${first.description}`) -
            hashSeed(`${seed}-${mealType}-${second.description}`)
          );
        });
        const selectedMeals =
          seed == null || seed === ""
            ? rankedMeals
            : rankedMeals.slice(0, Math.min(4, rankedMeals.length));
        const seedOffset =
          seed == null || seed === ""
            ? 0
            : (hashSeed(`${seed}-${mealType}`) % selectedMeals.length);
        const selected =
          selectedMeals[(dayIndex + mealIndex * 2 + seedOffset) % selectedMeals.length];
        const preparationNotes = [];
        if (
          restrictions.includes("low sodium") ||
          selectedConditions.includes("hypertension") ||
          selectedConditions.includes("heart disease")
        ) {
          preparationNotes.push("prepare without added salt and choose no-added-salt ingredients");
        }
        if (
          restrictions.includes("low sugar") ||
          selectedConditions.includes("diabetes")
        ) {
          preparationNotes.push("use unsweetened products and do not add sugar");
        }
        const description = preparationNotes.length
          ? `${selected.description} (${preparationNotes.join("; ")}).`
          : selected.description;
        return [mealType, description];
      }),
    ),
  }));

  const notes = [
    "This in-house plan uses fixed recipes with standard portions; meals may not precisely match profile-based calorie and macro targets.",
    "Check ingredient labels and cross-contact warnings for every allergy. This planner cannot guarantee allergen-free preparation.",
  ];
  if (restrictions.includes("low sodium")) {
    notes.push("Choose no-added-salt ingredients and season with herbs, citrus, garlic, and spices.");
  }
  if (restrictions.includes("low sugar")) {
    notes.push("Choose unsweetened products; fruit contains naturally occurring sugars.");
  }
  if (["weight-loss", "lose"].includes(normalizedGoal)) {
    notes.push("For weight-management goals, use sustainable portions and avoid severe restriction or skipping meals.");
  } else if (["weight-gain", "gain", "muscle-building"].includes(normalizedGoal)) {
    notes.push("For gain or muscle-building goals, include a suitable protein source at meals and adjust portions gradually.");
  }
  if (selectedConditions.includes("diabetes")) {
    notes.push("For diabetes, keep carbohydrate portions consistent and follow your diabetes care team's guidance; this general plan is not a treatment plan.");
  }
  if (
    selectedConditions.includes("hypertension") ||
    selectedConditions.includes("heart disease")
  ) {
    notes.push("For blood-pressure or heart conditions, check food labels and follow your clinician's sodium guidance.");
  }
  if (selectedConditions.includes("kidney disease")) {
    notes.push("Kidney conditions can require individualized limits on nutrients such as potassium, phosphorus, protein, and fluids; get a plan from your renal care team.");
  }
  if (typeof medications === "string" && medications.trim()) {
    notes.push("Medication-food interactions are not assessed by this planner. Check with your pharmacist or clinician before changing your diet.");
  }

  const avoid = [];
  if (restrictions.includes("vegan") || preference === "vegan") {
    avoid.push("Meat, poultry, fish, eggs, and dairy");
  } else if (restrictions.includes("vegetarian") || preference === "vegetarian") {
    avoid.push("Meat, poultry, and fish");
  }
  if (restrictions.includes("gluten free")) avoid.push("Wheat, barley, rye, and foods with unverified gluten cross-contact");
  if (restrictions.includes("dairy free")) avoid.push("Milk and dairy ingredients");
  if (allergyText) avoid.push(`Any food containing: ${allergies.trim()}`);
  if (avoid.length === 0) avoid.push("Limit highly processed foods and sugar-sweetened drinks");

  return {
    weekly,
    notes,
    avoid,
    prefer: ["Vegetables and fruit", "Beans, lentils, or other suitable protein sources", "Whole grains or other fibre-rich staples"],
    workoutPlan: ["Choose regular movement you enjoy", "Include strength and aerobic activity as appropriate for your health and fitness"],
  };
}

module.exports = { buildInHousePlan };
