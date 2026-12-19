// server/routes/diet.js
const express = require("express");
const crypto = require("crypto");
const router = express.Router();
const User = require("../models/user");
const DietHistory = require("../models/DietHistory");
const NutritionistDietPlan = require("../models/NutritionistDietPlan");
const { verifyToken, userOnly } = require("../middleware/authMiddleware");
const { buildInHousePlan } = require("../services/inHouseDietPlanner");

/* =========================
   GENERATE PERSONALIZED DIET PLAN
========================= */
router.post("/plan", verifyToken, userOnly, async (req, res) => {
  try {
    // ✅ Get user ID from JWT, not from request body
    const userId = req.user.id;

    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ message: "User not found" });

    const {
      age,
      weight,
      height,
      gender,
      activity,
      goal,
      conditions,
      otherCondition,
      medications,
      dietaryRestrictions,
      dietPreference,
      allergies,
    } = req.body;

    if (!age || !weight || !height || !gender)
      return res.status(400).json({ message: "Missing required fields" });

    // 🧠 Calculate BMR using Mifflin-St Jeor equations
    const weightKg = Number(weight);
    const heightCm = Number(height);
    const ageYears = Number(age);
    if (
      !Number.isFinite(weightKg) || weightKg < 20 || weightKg > 300 ||
      !Number.isFinite(heightCm) || heightCm < 100 || heightCm > 250 ||
      !Number.isFinite(ageYears) || ageYears < 1 || ageYears > 120 ||
      !["male", "female", "other"].includes(gender)
    ) {
      return res.status(400).json({ message: "Please provide valid age, weight, height, and gender values" });
    }
    let bmr;
    if (gender === "male") {
      bmr = 10 * weightKg + 6.25 * heightCm - 5 * ageYears + 5;
    } else {
      bmr = 10 * weightKg + 6.25 * heightCm - 5 * ageYears - 161;
    }

    // activity factor
    const activityFactor =
      activity === "sedentary" ? 1.2 :
      activity === "light" ? 1.375 :
      activity === "moderate" ? 1.55 :
      activity === "active" ? 1.725 :
      activity === "veryActive" ? 1.9 : 1.2;

    let dailyCalories = Math.round(bmr * activityFactor);
    const planGoal =
      goal === "weight-loss" || goal === "lose" ? "lose" :
      goal === "weight-gain" || goal === "gain" ? "gain" :
      goal === "muscle-building" ? "muscle" :
      "maintain";

    if (planGoal === "lose") dailyCalories -= 500;
    else if (planGoal === "gain") dailyCalories += 500;
    else if (planGoal === "muscle") dailyCalories += 250;

    // simple macronutrient breakdown (percentages)
    const macros = {
      protein: Math.round(dailyCalories * 0.25 / 4), // grams
      carbs: Math.round(dailyCalories * 0.50 / 4),
      fat: Math.round(dailyCalories * 0.25 / 9),
    };

    let inHousePlan;
    try {
      inHousePlan = buildInHousePlan({
        dietaryRestrictions,
        dietPreference,
        allergies,
        goal,
        conditions,
        medications,
        seed: crypto.randomUUID(),
      });
    } catch (plannerErr) {
      if (["NO_COMPATIBLE_MEALS", "UNSUPPORTED_RESTRICTION", "UNSUPPORTED_PREFERENCE", "INVALID_ALLERGY_INPUT"].includes(plannerErr.code)) {
        return res.status(422).json({ message: plannerErr.message });
      }
      throw plannerErr;
    }

    const { weekly, notes, avoid, prefer, workoutPlan } = inHousePlan;

    const hasReportedCondition =
      (Array.isArray(conditions) && conditions.some((condition) =>
        typeof condition === "string" && condition.toLowerCase() !== "none"
      )) ||
      (typeof otherCondition === "string" && otherCondition.trim());
    if (hasReportedCondition) {
      notes.push("This general meal plan does not account for condition-specific medical needs; review it with your clinician or dietitian.");
    }

    if (typeof otherCondition === "string" && otherCondition.trim() && !notes.some(n => n.includes(otherCondition))) {
      notes.push(`Consider condition: ${otherCondition}`);
    }

    notes.push("Nutrition and portion estimates are approximate, not medical advice. Confirm dietary changes with a qualified clinician if you have a health condition.");

    const plan = {
      generationSource: "in-house",
      dailyCalories,
      macros,
      weekly,
      notes,
      avoid: avoid.length > 0 ? avoid : ["Processed foods", "Sugary drinks", "Fried foods"],
      prefer: prefer.length > 0 ? prefer : ["Whole grains", "Lean proteins", "Fresh vegetables"],
      workoutPlan: workoutPlan.length > 0 ? workoutPlan : ["30 min cardio", "Strength training 3x/week"],
    };

    // Save plan to history
    await DietHistory.create({
      user: userId,
      input: req.body,
      plan
    });

    res.json(plan);

  } catch (err) {
    console.error("Generate diet plan error:", err);
    res.status(500).json({ message: "Failed to generate diet plan" });
  }
});

/* =========================
   GET DIET HISTORY / LAST PLAN
========================= */
// return the full history of plans (array) or a simple message when none
router.get("/history", verifyToken, userOnly, async (req, res) => {
  try {
    const history = await DietHistory.find({ user: req.user.id })
      .sort({ createdAt: -1 });

    if (!history || history.length === 0) {
      return res.json({ message: "No diet plans found" });
    }

    // return array of records (each contains { user, input, plan, createdAt })
    res.json(history);
  } catch (err) {
    console.error("Get diet history error:", err);
    res.status(500).json({ message: "Error fetching diet history" });
  }
});

// convenience endpoint used by frontend to get only the most recent plan
router.get("/last", verifyToken, userOnly, async (req, res) => {
  try {
    const entry = await DietHistory.findOne({ user: req.user.id })
      .sort({ createdAt: -1 });

    if (!entry) return res.json({ message: "No diet plan found" });

    res.json(entry.plan);
  } catch (err) {
    console.error("Get last plan error:", err);
    res.status(500).json({ message: "Error fetching last plan" });
  }
});

// Record whether the client followed this saved plan on a specific date.
router.put("/history/:planId/adherence", verifyToken, userOnly, async (req, res) => {
  try {
    const { date, status } = req.body;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || "")) {
      return res.status(400).json({ message: "Date must use YYYY-MM-DD format." });
    }
    if (!["followed", "not_followed"].includes(status)) {
      return res.status(400).json({ message: "Invalid adherence status." });
    }
    if (!require("mongoose").isValidObjectId(req.params.planId)) {
      return res.status(400).json({ message: "Invalid diet plan." });
    }

    const entry = await DietHistory.findOne({
      _id: req.params.planId,
      user: req.user.id,
    });
    if (!entry) {
      return res.status(404).json({ message: "Diet plan not found." });
    }

    if (!Array.isArray(entry.adherence)) {
      entry.adherence = [];
    }
    const existingIndex = entry.adherence.findIndex(
      (record) => String(record.date) === date,
    );
    const record = { date, status, updatedAt: new Date() };
    if (existingIndex >= 0) {
      entry.adherence[existingIndex] = record;
    } else {
      entry.adherence.push(record);
    }
    entry.adherence.sort((a, b) => b.date.localeCompare(a.date));
    entry.markModified("adherence");
    await entry.save();

    res.json({
      message: "Diet plan adherence saved.",
      adherence: entry.adherence,
    });
  } catch (err) {
    console.error("Update diet adherence error:", err);
    res.status(500).json({ message: "Failed to save diet plan adherence." });
  }
});

router.get("/nutritionist-plans", verifyToken, userOnly, async (req, res) => {
  try {
    const plans = await NutritionistDietPlan.find({ client: req.user.id })
      .populate("nutritionist", "name")
      .sort({ updatedAt: -1 })
      .lean();
    res.json(plans);
  } catch (err) {
    console.error("Get nutritionist diet plans error:", err);
    res.status(500).json({ message: "Unable to load nutritionist diet plans." });
  }
});

router.put(
  "/nutritionist-plans/:planId/adherence",
  verifyToken,
  userOnly,
  async (req, res) => {
    try {
      const { date, status } = req.body;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date || "")) {
        return res.status(400).json({
          message: "Date must use YYYY-MM-DD format.",
        });
      }
      if (!["followed", "not_followed"].includes(status)) {
        return res.status(400).json({
          message: "Invalid adherence status.",
        });
      }

      const plan = await NutritionistDietPlan.findOne({
        _id: req.params.planId,
        client: req.user.id,
      });
      if (!plan) {
        return res.status(404).json({
          message: "Nutritionist diet plan not found.",
        });
      }

      const existingIndex = plan.adherence.findIndex(
        (record) => record.date === date,
      );
      const record = { date, status };
      if (existingIndex >= 0) {
        plan.adherence[existingIndex] = record;
      } else {
        plan.adherence.push(record);
      }
      plan.adherence.sort((a, b) => b.date.localeCompare(a.date));
      plan.markModified("adherence");
      await plan.save();

      res.json({
        message: "Nutritionist diet plan adherence saved.",
        adherence: plan.adherence,
      });
    } catch (err) {
      console.error("Save nutritionist diet plan adherence error:", err);
      res.status(500).json({
        message: "Unable to save nutritionist diet plan adherence.",
      });
    }
  },
);

module.exports = router;
