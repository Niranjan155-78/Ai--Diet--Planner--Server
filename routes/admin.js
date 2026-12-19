// routes/admin.js
const express = require("express");
const mongoose = require("mongoose");
const LoginLog = require("../models/LoginLog");
const User = require("../models/User");
const Feedback = require("../models/Feedback");
const DietHistory = require("../models/DietHistory");
const ContactRequest = require("../models/ContactRequest");
const CalorieLog = require("../models/CalorieLog");
const DietPlanHealth = require("../models/DietPlanHealth");
const ChatMessage = require("../models/ChatMessage");
const NutritionistRating = require("../models/NutritionistRating");
const { verifyToken, verifyAdmin } = require("../middleware/authMiddleware");

const router = express.Router();

const loginPeriods = {
  day: 24 * 60 * 60 * 1000,
  week: 7 * 24 * 60 * 60 * 1000,
  month: 30 * 24 * 60 * 60 * 1000
};

// GET ADMIN DASHBOARD SUMMARY - Admin only
router.get("/dashboard-summary", verifyToken, verifyAdmin, async (req, res) => {
  try {
    const period = req.query.period || "week";
    if (!Object.prototype.hasOwnProperty.call(loginPeriods, period)) {
      return res.status(400).json({ message: "Invalid login period" });
    }

    const now = new Date();
    const onlineSince = new Date(now.getTime() - 90 * 1000);
    const loginSince = new Date(now.getTime() - loginPeriods[period]);
    const [totalUsers, totalNutrenists, totalAdmins, onlineUsers, onlineNutrenists, loginCounts] = await Promise.all([
      User.countDocuments({ role: "user" }),
      User.countDocuments({ role: "nutrenist" }),
      User.countDocuments({ role: "admin" }),
      User.countDocuments({ role: "user", lastActiveAt: { $gte: onlineSince } }),
      User.countDocuments({ role: "nutrenist", lastActiveAt: { $gte: onlineSince } }),
      LoginLog.aggregate([
        { $match: { action: "login", timestamp: { $gte: loginSince } } },
        {
          $lookup: {
            from: User.collection.name,
            localField: "userId",
            foreignField: "_id",
            as: "user"
          }
        },
        { $unwind: "$user" },
        { $match: { "user.role": { $in: ["user", "nutrenist"] } } },
        { $group: { _id: "$user.role", count: { $sum: 1 } } }
      ])
    ]);

    const loginsByRole = loginCounts.reduce((counts, entry) => {
      if (entry._id === "user") counts.totalUsers = entry.count;
      if (entry._id === "nutrenist") counts.totalNutrenists = entry.count;
      return counts;
    }, { totalUsers: 0, totalNutrenists: 0 });

    res.json({
      totalUsers,
      totalNutrenists,
      totalAdmins,
      onlineUsers,
      onlineNutrenists,
      loginPeriod: period,
      loginsByRole
    });
  } catch (error) {
    console.error("Error fetching admin dashboard summary:", error);
    res.status(500).json({ message: "Server error" });
  }
});

// GET RECENT LOGIN ACTIVITY - Admin only
router.get("/login-logs", verifyToken, verifyAdmin, async (req, res) => {
  try {
    const { period = "week", role = "all" } = req.query;
    if (!["day", "week", "month", "all"].includes(period)) {
      return res.status(400).json({ message: "Invalid login period" });
    }
    if (!["all", "user", "nutrenist", "admin"].includes(role)) {
      return res.status(400).json({ message: "Invalid user role" });
    }

    const query = {};
    if (period !== "all") {
      query.timestamp = { $gte: new Date(Date.now() - loginPeriods[period]) };
    }
    if (role !== "all") {
      const users = await User.find({ role }).select("_id");
      query.userId = { $in: users.map((user) => user._id) };
    }

    const logs = await LoginLog.find(query)
      .select("userId action timestamp")
      .populate("userId", "name email role")
      .sort({ timestamp: -1 })
      .limit(100);
    res.json(logs);
  } catch (error) {
    console.error("Error fetching login logs:", error);
    res.status(500).json({ message: "Server error" });
  }
});

// GET USER COUNTS - Admin only
router.get("/user-counts", verifyToken, verifyAdmin, async (req, res) => {
  try {
    const totalUsers = await User.countDocuments({ role: 'user' });
    const totalNutrenists = await User.countDocuments({ role: 'nutrenist' });
    const totalAdmins = await User.countDocuments({ role: 'admin' });
    res.json({ totalUsers, totalNutrenists, totalAdmins });
  } catch (error) {
    console.error("Error fetching user counts:", error);
    res.status(500).json({ message: "Server error" });
  }
});

// GET NUTRITIONIST SUMMARY - Admin only
router.get("/nutritionists", verifyToken, verifyAdmin, async (req, res) => {
  try {
    const nutritionists = await User.find({ role: 'nutrenist' }, 'name email createdAt');

    const summary = await Promise.all(
      nutritionists.map(async (nut) => {
        const feedbacks = await Feedback.find({ nutritionistId: nut._id }).populate('userId', 'name email').sort({ timestamp: -1 });
        const avgRating = feedbacks.length > 0 ? feedbacks.reduce((sum, f) => sum + f.rating, 0) / feedbacks.length : 0;
        const uniquePatients = [...new Map(feedbacks.map((f) => [f.userId._id.toString(), f.userId])).values()];

        return {
          id: nut._id,
          name: nut.name,
          email: nut.email,
          createdAt: nut.createdAt,
          averageRating: Number(avgRating.toFixed(1)),
          totalFeedbacks: feedbacks.length,
          patientCount: uniquePatients.length,
          recentFeedback: feedbacks.slice(0, 3).map((f) => ({
            id: f._id,
            clientName: f.userId?.name,
            clientEmail: f.userId?.email,
            rating: f.rating,
            comment: f.comment,
            timestamp: f.timestamp
          }))
        };
      })
    );

    res.json(summary);
  } catch (error) {
    console.error("Error fetching nutritionist summary:", error);
    res.status(500).json({ message: "Server error" });
  }
});

// GET PATIENT DIRECTORY - Admin only
router.get("/patients", verifyToken, verifyAdmin, async (req, res) => {
  try {
    const patients = await User.find({ role: 'user' }, 'name email createdAt');
    const dietUserIds = await DietHistory.distinct('user');
    const patientDirectory = patients.map((patient) => ({
      id: patient._id,
      name: patient.name,
      email: patient.email,
      joinedAt: patient.createdAt,
      hasDietPlan: dietUserIds.some((id) => id.toString() === patient._id.toString())
    }));
    res.json(patientDirectory);
  } catch (error) {
    console.error("Error fetching patient directory:", error);
    res.status(500).json({ message: "Server error" });
  }
});

router.delete("/users/:id", verifyToken, verifyAdmin, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: "Invalid account ID" });
  }

  try {
    const account = await User.findById(req.params.id).select("_id role");
    if (!account) {
      return res.status(404).json({ message: "Account not found" });
    }
    if (!["user", "nutrenist"].includes(account.role)) {
      return res.status(403).json({ message: "Only patient and nutritionist accounts can be deleted" });
    }

    const accountId = account._id;
    await Promise.all([
      CalorieLog.deleteMany({ userId: accountId }),
      DietPlanHealth.deleteMany({ userId: accountId }),
      DietHistory.deleteMany({ user: accountId }),
      ContactRequest.deleteMany({
        $or: [{ userId: accountId }, { nutritionistId: accountId }]
      }),
      Feedback.deleteMany({
        $or: [{ userId: accountId }, { nutritionistId: accountId }]
      }),
      NutritionistRating.deleteMany({
        $or: [{ userId: accountId }, { nutritionistId: accountId }]
      }),
      LoginLog.deleteMany({ userId: accountId }),
      ChatMessage.deleteMany({
        $or: [{ senderId: accountId }, { recipientId: accountId }]
      })
    ]);

    const result = await User.deleteOne({ _id: accountId, role: account.role });
    if (result.deletedCount !== 1) {
      return res.status(409).json({ message: "Account changed during deletion; please retry" });
    }

    res.json({ message: "Account and related data deleted" });
  } catch (error) {
    console.error("Admin account deletion error:", error);
    res.status(500).json({ message: "Unable to delete account and related data" });
  }
});

// GET NUTRITIONIST PROFILE - Admin only
router.get("/nutritionists/:id", verifyToken, verifyAdmin, async (req, res) => {
  try {
    const nutritionist = await User.findById(req.params.id, 'name email createdAt role');
    if (!nutritionist || nutritionist.role !== 'nutrenist') {
      return res.status(404).json({ message: 'Nutritionist not found' });
    }

    const feedbacks = await Feedback.find({ nutritionistId: nutritionist._id })
      .populate('userId', 'name email')
      .sort({ timestamp: -1 });

    const contacts = await ContactRequest.find({ nutritionistId: nutritionist._id })
      .populate('userId', 'name email');

    const patientMap = new Map();
    contacts.forEach((contact) => {
      if (contact.userId) {
        const id = contact.userId._id.toString();
        patientMap.set(id, {
          id: contact.userId._id,
          name: contact.userId.name,
          email: contact.userId.email,
          contactStatus: contact.status,
          requestedAt: contact.timestamp,
          feedbackCount: 0
        });
      }
    });

    feedbacks.forEach((feedback) => {
      if (feedback.userId) {
        const id = feedback.userId._id.toString();
        if (patientMap.has(id)) {
          patientMap.get(id).feedbackCount += 1;
        } else {
          patientMap.set(id, {
            id: feedback.userId._id,
            name: feedback.userId.name,
            email: feedback.userId.email,
            contactStatus: 'feedback',
            requestedAt: null,
            feedbackCount: 1
          });
        }
      }
    });

    const patients = await Promise.all(
      Array.from(patientMap.values()).map(async (patient) => {
        const plans = await DietHistory.find({ user: patient.id })
          .sort({ createdAt: -1 })
          .limit(3);

        return {
          ...patient,
          planCount: plans.length,
          latestPlanAt: plans[0]?.createdAt || null,
          recentPlans: plans.map((entry) => ({
            id: entry._id,
            createdAt: entry.createdAt,
            dailyCalories: entry.plan.dailyCalories,
            notes: entry.plan.notes || [],
            avoid: entry.plan.avoid || [],
            prefer: entry.plan.prefer || [],
            weekly: entry.plan.weekly || []
          }))
        };
      })
    );

    const averageRating = feedbacks.length > 0
      ? feedbacks.reduce((sum, item) => sum + item.rating, 0) / feedbacks.length
      : 0;

    res.json({
      nutritionist: {
        id: nutritionist._id,
        name: nutritionist.name,
        email: nutritionist.email,
        joinedAt: nutritionist.createdAt,
        averageRating: Number(averageRating.toFixed(1)),
        totalFeedbacks: feedbacks.length,
        totalContacts: contacts.length,
        totalPatients: patients.length
      },
      feedbacks: feedbacks.slice(0, 5).map((feedback) => ({
        id: feedback._id,
        clientName: feedback.userId?.name,
        clientEmail: feedback.userId?.email,
        rating: feedback.rating,
        comment: feedback.comment,
        timestamp: feedback.timestamp
      })),
      patients
    });
  } catch (error) {
    console.error("Error fetching nutritionist profile:", error);
    res.status(500).json({ message: "Server error" });
  }
});

// GET ALL NUTRITIONIST FEEDBACK - Admin only
router.get("/feedback", verifyToken, verifyAdmin, async (req, res) => {
  try {
    const feedbacks = await Feedback.find()
      .populate('userId', 'name email')
      .populate('nutritionistId', 'name email')
      .sort({ timestamp: -1 });

    res.json(feedbacks);
  } catch (error) {
    console.error("Error fetching admin feedback:", error);
    res.status(500).json({ message: "Server error" });
  }
});

// GET ALL AVAILABLE NUTRITIONISTS (for users to contact)
router.get("/nutritionists-available", async (req, res) => {
  try {
    const nutritionists = await User.find(
      { role: 'nutrenist', isProfileComplete: true }, 
      'name degree specialization phone contactPreference availability createdAt'
    ).lean();

    // Get ratings for each nutritionist
    const NutritionistRating = require("../models/NutritionistRating");
    const nutritionistsWithRatings = await Promise.all(
      nutritionists.map(async (nut) => {
        const ratings = await NutritionistRating.find({ nutritionistId: nut._id });
        const averageRating = ratings.length > 0 
          ? (ratings.reduce((sum, r) => sum + r.rating, 0) / ratings.length).toFixed(1) 
          : 0;
        
        return {
          id: nut._id,
          name: nut.name,
          degree: nut.degree,
          specialization: nut.specialization,
          phone: nut.phone,
          contactPreference: nut.contactPreference,
          availability: nut.availability || { status: "available", nextAvailableAt: null },
          averageRating: Number(averageRating),
          totalRatings: ratings.length,
          joinedAt: nut.createdAt
        };
      })
    );

    res.json(nutritionistsWithRatings);
  } catch (error) {
    console.error("Error fetching available nutritionists:", error);
    res.status(500).json({ message: "Server error" });
  }
});

// SUBMIT NUTRITIONIST RATING
router.post("/submit-nutritionist-rating", verifyToken, async (req, res) => {
  try {
    const { nutritionistId, rating, comment } = req.body;
    const userId = req.user.id;

    if (!nutritionistId || !rating || rating < 1 || rating > 5) {
      return res.status(400).json({ message: "Invalid rating data" });
    }

    const NutritionistRating = require("../models/NutritionistRating");
    
    // Check if rating already exists
    let existingRating = await NutritionistRating.findOne({ userId, nutritionistId });
    
    if (existingRating) {
      existingRating.rating = rating;
      existingRating.comment = comment || '';
      existingRating.timestamp = new Date();
      await existingRating.save();
      return res.json({ message: "Rating updated successfully", rating: existingRating });
    }

    const newRating = await NutritionistRating.create({
      userId,
      nutritionistId,
      rating,
      comment: comment || ''
    });

    res.json({ message: "Rating submitted successfully", rating: newRating });
  } catch (error) {
    console.error("Error submitting rating:", error);
    res.status(500).json({ message: "Server error" });
  }
});

// CONTACT A NUTRITIONIST
router.post("/contact-nutritionist", verifyToken, async (req, res) => {
  try {
    const { nutritionistId, message, contactMethod, scheduledAt } = req.body;
    const userId = req.user.id;

    if (!nutritionistId || !message) {
      return res.status(400).json({ message: "Nutritionist and message are required" });
    }
    if (message.length > 1000) {
      return res.status(400).json({ message: "Message must be 1000 characters or fewer" });
    }
    if (contactMethod && !["chat", "message", "call"].includes(contactMethod)) {
      return res.status(400).json({ message: "Invalid contact method" });
    }
    if (scheduledAt) {
      const appointmentDate = new Date(scheduledAt);
      if (Number.isNaN(appointmentDate.getTime()) || appointmentDate <= new Date()) {
        return res.status(400).json({ message: "Choose a valid future appointment time" });
      }
    }

    const nutritionist = await User.findById(nutritionistId);
    if (!nutritionist || nutritionist.role !== 'nutrenist') {
      return res.status(404).json({ message: "Nutritionist not found" });
    }

    const contactRequest = await ContactRequest.create({
      userId,
      nutritionistId,
      message: message.trim(),
      scheduledAt: scheduledAt ? new Date(scheduledAt) : null,
      status: 'pending'
    });

    const patient = await User.findById(userId).select("name");
    req.app.get("io")
      .to(`user:${nutritionistId}`)
      .emit("contact:request", {
        id: String(contactRequest._id),
        patientId: String(userId),
        patientName: patient?.name || "A patient",
        message: contactRequest.message,
        scheduledAt: contactRequest.scheduledAt,
        timestamp: contactRequest.timestamp
      });

    res.json({ message: "Contact request sent successfully", request: contactRequest });
  } catch (error) {
    console.error("Error sending contact request:", error);
    res.status(500).json({ message: "Server error" });
  }
});

module.exports = router;