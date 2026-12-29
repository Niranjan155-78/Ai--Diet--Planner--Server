const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    passwordResetTokenHash: { type: String, default: null, select: false },
    passwordResetExpiresAt: { type: Date, default: null, select: false },
    avatarData: { type: String, default: null, maxlength: 1400000 },
    role: {
      type: String,
      enum: ["user", "nutrenist", "admin"],
      default: "user"
    },
    // Nutritionist-specific fields
    degree: { type: String, default: null }, // For nutritionists
    specialization: { type: String, default: null }, // For nutritionists
    phone: { type: String, default: null },
    currentWeightKg: { type: Number, min: 20, max: 300, default: null },
    currentWeightUpdatedAt: { type: Date, default: null },
    weightHistory: {
      type: [{
        weightKg: { type: Number, min: 20, max: 300, required: true },
        loggedAt: { type: Date, required: true },
      }],
      default: [],
    },
    contactPreference: { type: [String], enum: ['chat', 'message', 'call'], default: ['chat'] }, // For nutritionists
    isProfileComplete: { type: Boolean, default: false }, // Track if nutritionist profile is complete
    availability: {
      status: { type: String, enum: ["available", "busy", "offline"], default: "available" },
      nextAvailableAt: { type: Date, default: null }
    },
    lastActiveAt: { type: Date, default: null }
  },
  { timestamps: true }
);

module.exports = mongoose.models.User || mongoose.model("User", userSchema);
