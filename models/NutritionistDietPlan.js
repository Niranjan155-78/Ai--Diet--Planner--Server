const mongoose = require("mongoose");

const adherenceSchema = new mongoose.Schema(
  {
    date: { type: String, required: true },
    status: {
      type: String,
      enum: ["followed", "not_followed"],
      required: true,
    },
  },
  { _id: false },
);

const nutritionistDietPlanSchema = new mongoose.Schema(
  {
    nutritionist: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    client: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    title: { type: String, default: "Nutritionist Diet Plan" },
    dailyCalories: { type: Number, default: null },
    weekly: { type: Array, default: [] },
    notes: { type: [String], default: [] },
    prefer: { type: [String], default: [] },
    avoid: { type: [String], default: [] },
    adherence: { type: [adherenceSchema], default: [] },
  },
  { timestamps: true },
);

module.exports =
  mongoose.models.NutritionistDietPlan ||
  mongoose.model("NutritionistDietPlan", nutritionistDietPlanSchema);
