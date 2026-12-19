const express = require("express");
const User = require("../models/user");
const LoginLog = require("../models/LoginLog");
const DietHistory = require("../models/DietHistory");
const CalorieLog = require("../models/CalorieLog");
const Feedback = require("../models/Feedback");
const ContactRequest = require("../models/ContactRequest");
const ChatMessage = require("../models/ChatMessage");
const NutritionistDietPlan = require("../models/NutritionistDietPlan");
const {
  buildCalorieProgressReports,
  getSevenDayProgressRange,
} = require("../services/calorieProgress");
const router = express.Router();

// IMPORT JWT MIDDLEWARE
// use middleware folder path
const { verifyToken, nutrenistOnly } = require("../middleware/authMiddleware");

router.put("/availability", verifyToken, nutrenistOnly, async (req, res) => {
  try {
    const { status, nextAvailableAt } = req.body;
    if (!["available", "busy", "offline"].includes(status)) {
      return res.status(400).json({ message: "Invalid availability status" });
    }

    let nextDate = null;
    if (nextAvailableAt) {
      const parsedDate = new Date(nextAvailableAt);
      if (Number.isNaN(parsedDate.getTime())) {
        return res.status(400).json({ message: "Invalid next availability time" });
      }
      nextDate = parsedDate;
    }

    const nutritionist = await User.findByIdAndUpdate(
      req.user.id,
      { $set: { availability: { status, nextAvailableAt: nextDate } } },
      { new: true }
    ).select("availability");
    if (!nutritionist) return res.status(404).json({ message: "Nutritionist not found" });

    res.json({ availability: nutritionist.availability });
  } catch (error) {
    console.error("Update nutritionist availability error:", error);
    res.status(500).json({ message: "Unable to update availability" });
  }
});

// ✅ NUTRENIST PROTECTED ROUTE
router.get("/users", verifyToken, nutrenistOnly, async (req, res) => {
  try {
    const users = await User.find({}, 'name email role'); // exclude password
    // Check which users have diet plans
    const userIds = users.map(u => u._id);
    const dietUsers = await DietHistory.distinct('user', { user: { $in: userIds } });
    const dietUserSet = new Set(dietUsers.map(id => id.toString()));
    const usersWithDietStatus = users.map(user => ({
      ...user.toObject(),
      hasDietPlan: dietUserSet.has(user._id.toString())
    }));
    res.json(usersWithDietStatus);
  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
});

// Update user role
router.put("/users/:id/role", verifyToken, nutrenistOnly, async (req, res) => {
  try {
    const { role } = req.body;
    if (!['user', 'nutrenist'].includes(role)) {
      return res.status(400).json({ message: "Invalid role" });
    }
    const user = await User.findByIdAndUpdate(req.params.id, { role }, { new: true });
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }
    res.json({ message: "Role updated", user: { name: user.name, email: user.email, role: user.role } });
  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
});

// Get login activity logs
router.get("/login-logs", verifyToken, nutrenistOnly, async (req, res) => {
  try {
    const logs = await LoginLog.find().populate('userId', 'name email').sort({ timestamp: -1 });
    res.json(logs);
  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
});

// Get users who have diet plans (diet followers)
router.get("/diet-followers", verifyToken, nutrenistOnly, async (req, res) => {
  try {
    const nutritionistId = req.user.id;
    const [contacts, messages] = await Promise.all([
      ContactRequest.find({ nutritionistId })
        .select("userId timestamp message scheduledAt status")
        .lean(),
      ChatMessage.find({
        $or: [{ senderId: nutritionistId }, { recipientId: nutritionistId }],
      }).select("senderId recipientId createdAt").lean(),
    ]);

    const patientContactDates = new Map();
    const pendingRequestsByPatient = new Map();
    const addPatient = (patientId, contactDate) => {
      if (!patientId) return;
      const id = String(patientId);
      const date = contactDate ? new Date(contactDate) : null;
      const latestDate = patientContactDates.get(id);
      if (date && (!latestDate || date > latestDate)) {
        patientContactDates.set(id, date);
      } else if (!patientContactDates.has(id)) {
        patientContactDates.set(id, null);
      }
    };

    contacts.forEach((contact) => {
      addPatient(contact.userId, contact.timestamp);
      if (contact.status === "pending") {
        const patientId = String(contact.userId);
        const requests = pendingRequestsByPatient.get(patientId) || [];
        requests.push({
          id: String(contact._id),
          message: contact.message,
          scheduledAt: contact.scheduledAt,
          timestamp: contact.timestamp,
        });
        pendingRequestsByPatient.set(patientId, requests);
      }
    });
    messages.forEach((message) => {
      const patientId =
        String(message.senderId) === String(nutritionistId)
          ? message.recipientId
          : message.senderId;
      addPatient(patientId, message.createdAt);
    });
    if (patientContactDates.size === 0) return res.json([]);

    const patients = await User.find({
      _id: { $in: Array.from(patientContactDates.keys()) },
      role: "user",
    })
      .select("name email")
      .lean();
    const patientIds = patients.map((patient) => patient._id);
    const { startDate, endDate } = getSevenDayProgressRange();
    const [dietHistory, calorieLogs, nutritionistPlans] = patientIds.length
      ? await Promise.all([
          DietHistory.find({ user: { $in: patientIds } })
            .select("user input plan adherence createdAt")
            .sort({ createdAt: -1 })
            .lean(),
          CalorieLog.find({
            userId: { $in: patientIds },
            createdAt: { $gte: startDate, $lt: endDate },
          })
            .select("userId meal calories status createdAt date")
            .sort({ createdAt: -1 })
            .lean(),
          NutritionistDietPlan.find({
            client: { $in: patientIds },
            nutritionist: nutritionistId,
          })
            .sort({ createdAt: -1 })
            .lean(),
        ])
      : [[], [], []];
    const latestPlanByPatient = new Map();
    dietHistory.forEach((entry) => {
      const patientId = String(entry.user);
      if (!latestPlanByPatient.has(patientId)) {
        latestPlanByPatient.set(patientId, entry);
      }
    });
    const calorieProgressByPatient = buildCalorieProgressReports(
      calorieLogs,
      patientIds,
    );
    const planByPatient = new Map();
    nutritionistPlans.forEach((plan) => {
      const patientId = String(plan.client);
      if (!planByPatient.has(patientId)) {
        planByPatient.set(patientId, plan);
      }
    });

    res.json(
      patients
        .map((patient) => {
          const patientId = String(patient._id);
          const latestPlan = latestPlanByPatient.get(patientId);
          return {
            ...patient,
            hasDietPlan: Boolean(latestPlan),
            lastContactAt: patientContactDates.get(patientId) || null,
            contactRequests: pendingRequestsByPatient.get(patientId) || [],
            calorieProgress: calorieProgressByPatient.get(patientId) || null,
            nutritionistPlan: planByPatient.get(patientId) || null,
            latestPlan: latestPlan
              ? {
                  dailyCalories: latestPlan.plan?.dailyCalories ?? null,
                  goal: latestPlan.input?.goal || null,
                  createdAt: latestPlan.createdAt,
            adherence: Array.isArray(latestPlan.adherence)
              ? latestPlan.adherence
              : [],
                  macros: latestPlan.plan?.macros || {},
                  weekly: latestPlan.plan?.weekly || [],
                  notes: latestPlan.plan?.notes || [],
                  avoid: latestPlan.plan?.avoid || [],
                  prefer: latestPlan.plan?.prefer || [],
                  workoutPlan: latestPlan.plan?.workoutPlan || [],
                  patientProfile: {
                    age: latestPlan.input?.age || null,
                    weight: latestPlan.input?.weight || null,
                    height: latestPlan.input?.height || null,
                    gender: latestPlan.input?.gender || null,
                    activity: latestPlan.input?.activity || null,
                    conditions: [
                      ...(Array.isArray(latestPlan.input?.conditions)
                        ? latestPlan.input.conditions
                        : []),
                      latestPlan.input?.otherCondition,
                    ].filter(Boolean),
                  },
                }
              : null,
          };
        })
        .sort((first, second) => {
          const firstDate = first.lastContactAt
            ? new Date(first.lastContactAt).getTime()
            : 0;
          const secondDate = second.lastContactAt
            ? new Date(second.lastContactAt).getTime()
            : 0;
          return secondDate - firstDate;
        }),
    );
  } catch (error) {
    console.error("Get nutritionist patients error:", error);
    res.status(500).json({ message: "Server error" });
  }
});

// Create or replace the nutritionist-assigned plan for a patient.
router.put(
  "/patients/:patientId/diet-plan",
  verifyToken,
  nutrenistOnly,
  async (req, res) => {
    try {
      const patient = await User.findOne({
        _id: req.params.patientId,
        role: "user",
      }).select("_id");
      if (!patient) {
        return res.status(404).json({ message: "Patient not found." });
      }

      const contact = await ContactRequest.findOne({
        nutritionistId: req.user.id,
        userId: patient._id,
      });
      if (!contact) {
        return res.status(403).json({
          message: "This patient is not in your client list.",
        });
      }

      const { title, dailyCalories, weekly, notes, prefer, avoid } = req.body;
      const plan = await NutritionistDietPlan.findOneAndUpdate(
        { nutritionist: req.user.id, client: patient._id },
        {
          $set: {
            title: typeof title === "string" && title.trim()
              ? title.trim()
              : "Nutritionist Diet Plan",
            dailyCalories:
              dailyCalories === null || dailyCalories === ""
                ? null
                : Number(dailyCalories),
            weekly: Array.isArray(weekly) ? weekly : [],
            notes: Array.isArray(notes)
              ? notes.map((item) => String(item).trim()).filter(Boolean)
              : [],
            prefer: Array.isArray(prefer)
              ? prefer.map((item) => String(item).trim()).filter(Boolean)
              : [],
            avoid: Array.isArray(avoid)
              ? avoid.map((item) => String(item).trim()).filter(Boolean)
              : [],
          },
        },
        { new: true, upsert: true, runValidators: true },
      );

      res.json({
        message: "Diet plan assigned to patient.",
        plan,
      });
    } catch (error) {
      console.error("Save nutritionist diet plan error:", error);
      res.status(500).json({ message: "Unable to save the diet plan." });
    }
  },
);

// Get feedback for all nutritionists (for admins)
router.get("/feedback", verifyToken, nutrenistOnly, async (req, res) => {
  try {
    const feedbacks = await Feedback.find({ nutritionistId: req.user.id })
      .populate('userId', 'name')
      .sort({ timestamp: -1 });
    res.json(feedbacks);
  } catch (error) {
    console.error("Get nutritionist feedback error:", error);
    res.status(500).json({ message: "Server error" });
  }
});

// Get submitted feedback ratings for the signed-in nutritionist
router.get("/ratings", verifyToken, nutrenistOnly, async (req, res) => {
  try {
    const ratings = await Feedback.find({ nutritionistId: req.user.id })
      .populate("userId", "name")
      .sort({ timestamp: -1 });
    res.json(ratings);
  } catch (error) {
    console.error("Get nutritionist ratings error:", error);
    res.status(500).json({ message: "Server error" });
  }
});

// Get list of nutritionists (public for clients to give feedback)
router.get("/nutritionists", async (req, res) => {
  try {
    const nutritionists = await User.find({ role: 'nutrenist' }, 'name email');
    res.json(nutritionists);
  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
});

module.exports = router;
