// routes/auth.js
const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const User = require("../models/user");
const {
  createResetToken,
  hashResetToken,
  isSmtpConfigured,
  sendPasswordResetEmail,
} = require("../services/passwordReset");
const LoginLog = require("../models/LoginLog");
const CalorieLog = require("../models/CalorieLog");
const ChatMessage = require("../models/ChatMessage");
const ContactRequest = require("../models/ContactRequest");
const DietHistory = require("../models/DietHistory");
const DietPlanHealth = require("../models/DietPlanHealth");
const Feedback = require("../models/Feedback");
const NutritionistDietPlan = require("../models/NutritionistDietPlan");
const NutritionistRating = require("../models/NutritionistRating");
const { verifyToken } = require("../middleware/authMiddleware");

const router = express.Router();

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const validatePassword = (password) => (
  typeof password === "string" &&
  password.length >= 8 &&
  /[A-Z]/.test(password) &&
  /[a-z]/.test(password) &&
  /\d/.test(password)
);

const matchesAdminSecret = (providedSecret) => {
  const expectedSecret = process.env.ADMIN_SECRET;
  if (!expectedSecret || typeof providedSecret !== "string") return false;

  const providedBuffer = Buffer.from(providedSecret);
  const expectedBuffer = Buffer.from(expectedSecret);
  return (
    providedBuffer.length === expectedBuffer.length &&
    crypto.timingSafeEqual(providedBuffer, expectedBuffer)
  );
};

// REGISTER
router.post("/register", async (req, res) => {
  try {
    const { name, email, password, role } = req.body;
    if (!name || !email || !password)
      return res.status(400).json({ message: "All fields required" });

    const normalizedName = String(name).trim();
    const normalizedEmail = String(email).trim().toLowerCase();
    if (normalizedName.length < 2) {
      return res.status(400).json({ message: "Name must be at least 2 characters" });
    }
    if (!emailPattern.test(normalizedEmail)) {
      return res.status(400).json({ message: "Enter a valid email address" });
    }
    if (!validatePassword(password)) {
      return res.status(400).json({
        message: "Password must be 8+ characters and include uppercase, lowercase, and a number"
      });
    }

    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) return res.status(400).json({ message: "Email already used" });

    const validPublicRoles = ["user", "nutrenist"];
    let userRole = "user";

    if (validPublicRoles.includes(role)) {
      userRole = role;
    }

    if (role === "admin") {
      const adminSecret = req.headers["x-admin-secret"] || req.body.adminSecret;
      if (!matchesAdminSecret(adminSecret)) {
        return res.status(403).json({ message: "Admin registration requires a secure server secret" });
      }
      userRole = "admin";
    }

    const hashed = await bcrypt.hash(password, 10);
    const user = await User.create({ name: normalizedName, email: normalizedEmail, password: hashed, role: userRole });

    // include role so that protected middleware can verify
    const token = jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, { expiresIn: "7d" });

    res.json({ token, userId: user._id, name: user.name, role: user.role });
  } catch (err) {
    console.error("Register error:", err);
    res.status(500).json({ message: "Server error" });
  }
});

// COMPLETE NUTRITIONIST PROFILE
router.post("/complete-nutritionist-profile", async (req, res) => {
  try {
    const { userId, degree, specialization, phone, contactPreference } = req.body;
    if (!userId || !degree || !phone) {
      return res.status(400).json({ message: "All fields required" });
    }

    const user = await User.findById(userId);
    if (!user || user.role !== "nutrenist") {
      return res.status(404).json({ message: "Nutritionist not found" });
    }

    user.degree = degree;
    user.specialization = specialization || null;
    user.phone = phone;
    user.contactPreference = contactPreference || ['chat'];
    user.isProfileComplete = true;

    await user.save();

    res.json({ message: "Profile completed successfully", user });
  } catch (err) {
    console.error("Profile completion error:", err);
    res.status(500).json({ message: "Server error" });
  }
});

// LOGIN
router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: "Email and password are required" });
    }
    const user = await User.findOne({ email: String(email).trim().toLowerCase() });
    if (!user) return res.status(401).json({ message: "Invalid credentials" });

    if (user.role === 'admin') {
      return res.status(403).json({ message: "Admin users must sign in via the hidden admin login page" });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(401).json({ message: "Invalid credentials" });

    const token = jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRE || "1d" });

    // Log login
    await LoginLog.create({
      userId: user._id,
      action: 'login',
      ip: req.ip,
      userAgent: req.get('User-Agent')
    });

    res.json({
      token,
      user: { _id: user._id, name: user.name, email: user.email, role: user.role }
    });
  } catch (error) {
    console.error("Login error:", error);
    res.status(500).json({ message: "Login failed" });
  }
});

router.post("/forgot-password", async (req, res) => {
  const genericMessage =
    "If an account with that email exists, a password reset link will be sent.";

  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    if (!emailPattern.test(email)) {
      return res.status(400).json({ message: "Enter a valid email address." });
    }
    if (!isSmtpConfigured()) {
      return res.status(503).json({
        message: "Password reset email is not configured. Please contact support.",
      });
    }

    const user = await User.findOne({ email }).select("_id email");
    if (user) {
      const token = createResetToken();
      const tokenHash = hashResetToken(token);
      const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

      await User.updateOne(
        { _id: user._id },
        {
          $set: {
            passwordResetTokenHash: tokenHash,
            passwordResetExpiresAt: expiresAt,
          },
        },
      );

      try {
        await sendPasswordResetEmail(user.email, token);
      } catch (error) {
        await User.updateOne(
          { _id: user._id, passwordResetTokenHash: tokenHash },
          {
            $unset: {
              passwordResetTokenHash: 1,
              passwordResetExpiresAt: 1,
            },
          },
        );
        console.error("Password reset email delivery failed:", error.message);
      }
    }

    res.json({ message: genericMessage });
  } catch (error) {
    console.error("Password reset request failed:", error.message);
    res.status(500).json({
      message: "Unable to process the password reset request. Please try again.",
    });
  }
});

router.post("/reset-password", async (req, res) => {
  try {
    const { token, password } = req.body;
    if (typeof token !== "string" || !/^[a-f0-9]{64}$/i.test(token)) {
      return res.status(400).json({ message: "This password reset link is invalid or expired." });
    }
    if (!validatePassword(password)) {
      return res.status(400).json({
        message: "Password must be 8+ characters and include uppercase, lowercase, and a number.",
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.findOneAndUpdate(
      {
        passwordResetTokenHash: hashResetToken(token),
        passwordResetExpiresAt: { $gt: new Date() },
      },
      {
        $set: { password: passwordHash },
        $unset: {
          passwordResetTokenHash: 1,
          passwordResetExpiresAt: 1,
        },
      },
    );

    if (!user) {
      return res.status(400).json({ message: "This password reset link is invalid or expired." });
    }

    res.json({ message: "Password reset successfully. You can now sign in." });
  } catch (error) {
    console.error("Password reset failed:", error.message);
    res.status(500).json({ message: "Unable to reset the password. Please try again." });
  }
});

// ADMIN LOGIN - hidden admin authentication endpoint
router.post("/admin-login", async (req, res) => {
  try {
    const { email, password, adminSecret } = req.body;
    if (!matchesAdminSecret(adminSecret)) {
      return res.status(401).json({ message: "Invalid admin credentials" });
    }

    const user = await User.findOne({ email });
    if (!user || user.role !== 'admin') {
      return res.status(401).json({ message: "Invalid admin credentials" });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(401).json({ message: "Invalid admin credentials" });

    const token = jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRE || "1d" });

    await LoginLog.create({
      userId: user._id,
      action: 'login',
      ip: req.ip,
      userAgent: req.get('User-Agent')
    });

    res.json({
      token,
      user: { _id: user._id, name: user.name, email: user.email, role: user.role }
    });
  } catch (error) {
    console.error("Admin login error:", error);
    res.status(500).json({ message: "Admin login failed" });
  }
});

router.post("/presence/heartbeat", verifyToken, async (req, res) => {
  try {
    const user = await User.findByIdAndUpdate(
      req.user.id,
      { lastActiveAt: new Date() },
      { new: false }
    ).select("_id");

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    res.json({ message: "Presence recorded" });
  } catch (error) {
    console.error("Presence heartbeat error:", error);
    res.status(500).json({ message: "Unable to record presence" });
  }
});

router.get("/current-weight", verifyToken, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select(
      "currentWeightKg currentWeightUpdatedAt weightHistory",
    );
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const weightHistory = user.weightHistory.map((entry) => ({
      weightKg: entry.weightKg,
      loggedAt: entry.loggedAt,
    }));
    if (weightHistory.length === 0 && user.currentWeightKg != null) {
      weightHistory.push({
        weightKg: user.currentWeightKg,
      loggedAt: user.currentWeightUpdatedAt || user.updatedAt,
      });
    }

    res.json({
      currentWeightKg: user.currentWeightKg,
      currentWeightUpdatedAt: user.currentWeightUpdatedAt,
      weightHistory: weightHistory.slice(-30),
    });
  } catch (error) {
    console.error("Get current weight error:", error);
    res.status(500).json({ message: "Unable to load current weight" });
  }
});

router.put("/current-weight", verifyToken, async (req, res) => {
  try {
    const currentWeightKg = Number(req.body?.currentWeightKg);
    if (!Number.isFinite(currentWeightKg) || currentWeightKg < 20 || currentWeightKg > 300) {
      return res.status(400).json({
        message: "Current weight must be between 20 and 300 kg.",
      });
    }

    const updatedAt = new Date();
    const weightEntry = { weightKg: currentWeightKg, loggedAt: updatedAt };
    const user = await User.findByIdAndUpdate(
      req.user.id,
      {
        $set: { currentWeightKg, currentWeightUpdatedAt: updatedAt },
        $push: {
          weightHistory: {
            $each: [weightEntry],
            $slice: -100,
          },
        },
      },
      { new: true, runValidators: true },
    ).select("currentWeightKg currentWeightUpdatedAt weightHistory");
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    res.json({
      message: "Current weight updated",
      currentWeightKg: user.currentWeightKg,
      currentWeightUpdatedAt: user.currentWeightUpdatedAt,
      weightHistory: user.weightHistory.slice(-30).map((entry) => ({
        weightKg: entry.weightKg,
        loggedAt: entry.loggedAt,
      })),
    });
  } catch (error) {
    console.error("Update current weight error:", error);
    res.status(500).json({ message: "Unable to update current weight" });
  }
});

router.get("/profile", verifyToken, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select(
      "name email role avatarData",
    );
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }
    res.json({
      name: user.name,
      email: user.email,
      role: user.role,
      avatarData: user.avatarData,
    });
  } catch (error) {
    console.error("Get profile error:", error);
    res.status(500).json({ message: "Unable to load your profile" });
  }
});

router.put("/profile/avatar", verifyToken, async (req, res) => {
  try {
    const { avatarData } = req.body || {};
    if (
      avatarData !== null &&
      (typeof avatarData !== "string" ||
        avatarData.length > 1400000 ||
        !/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(
          avatarData,
        ))
    ) {
      return res.status(400).json({
        message: "Choose a PNG, JPEG, or WebP image smaller than 1 MB.",
      });
    }

    const user = await User.findByIdAndUpdate(
      req.user.id,
      { avatarData },
      { new: true, runValidators: true },
    ).select("name email role avatarData");
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }
    res.json({
      message: avatarData ? "Profile photo updated." : "Profile photo removed.",
      name: user.name,
      email: user.email,
      role: user.role,
      avatarData: user.avatarData,
    });
  } catch (error) {
    console.error("Update profile photo error:", error);
    res.status(500).json({ message: "Unable to update your profile photo" });
  }
});

router.get("/data-export", verifyToken, async (req, res) => {
  try {
    const userId = req.user.id;
    const [account, dietPlans, calorieLogs, healthAssessments, assignedPlans, messages, contactRequests, feedback, ratings] =
      await Promise.all([
        User.findById(userId)
          .select("name email role createdAt currentWeightKg currentWeightUpdatedAt weightHistory")
          .lean(),
        DietHistory.find({ user: userId }).sort({ createdAt: -1 }).lean(),
        CalorieLog.find({ userId }).sort({ date: -1 }).lean(),
        DietPlanHealth.find({ userId }).sort({ createdAt: -1 }).lean(),
        NutritionistDietPlan.find({ client: userId }).sort({ updatedAt: -1 }).lean(),
        ChatMessage.find({
          $or: [{ senderId: userId }, { recipientId: userId }],
        }).sort({ createdAt: -1 }).lean(),
        ContactRequest.find({ userId }).sort({ timestamp: -1 }).lean(),
        Feedback.find({ userId }).sort({ timestamp: -1 }).lean(),
        NutritionistRating.find({ userId }).sort({ timestamp: -1 }).lean(),
      ]);

    if (!account) {
      return res.status(404).json({ message: "User not found" });
    }

    res.set("Cache-Control", "private, no-store");
    const { weightHistory = [], ...accountProfile } = account;
    res.json({
      exportedAt: new Date().toISOString(),
      account: accountProfile,
      weightHistory,
      dietPlans,
      calorieLogs,
      healthAssessments,
      assignedPlans,
      messages,
      contactRequests,
      feedback,
      ratings,
    });
  } catch (error) {
    console.error("Export personal data error:", error);
    res.status(500).json({ message: "Unable to export your data" });
  }
});

// LOGOUT
router.post("/logout", async (req, res) => {
  try {
    // Assuming token is sent in header or body, but since logout is client-side, maybe just log if userId provided
    const token = req.header('Authorization')?.replace('Bearer ', '');
    if (token) {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      await LoginLog.create({
        userId: decoded.id,
        action: 'logout',
        ip: req.ip,
        userAgent: req.get('User-Agent')
      });
    }
    res.json({ message: "Logged out successfully" });
  } catch (error) {
    console.error("Logout error:", error);
    res.status(500).json({ message: "Logout failed" });
  }
});

module.exports = router;
