const express = require("express");
const mongoose = require("mongoose");
const ChatMessage = require("../models/ChatMessage");
const User = require("../models/User");
const { verifyToken } = require("../middleware/authMiddleware");

const router = express.Router();

const isUserNutritionistPair = (firstRole, secondRole) =>
  (firstRole === "user" && secondRole === "nutrenist") ||
  (firstRole === "nutrenist" && secondRole === "user");

router.get("/conversations", verifyToken, async (req, res) => {
  if (req.user.role !== "nutrenist") {
    return res.status(403).json({ message: "Nutritionist access only" });
  }

  try {
    const messages = await ChatMessage.find({
      $or: [{ senderId: req.user.id }, { recipientId: req.user.id }],
    })
      .sort({ createdAt: -1 })
      .lean();

    const latestByPartner = new Map();
    messages.forEach((message) => {
      const partnerId =
        String(message.senderId) === req.user.id
          ? String(message.recipientId)
          : String(message.senderId);
      if (!latestByPartner.has(partnerId)) {
        latestByPartner.set(partnerId, message);
      }
    });

    const partnerIds = Array.from(latestByPartner.keys());
    const partners = await User.find({ _id: { $in: partnerIds } })
      .select("name")
      .lean();
    const partnersById = new Map(
      partners.map((partner) => [String(partner._id), partner]),
    );

    const conversations = partnerIds
      .map((partnerId) => {
        const partner = partnersById.get(partnerId);
        const lastMessage = latestByPartner.get(partnerId);
        if (!partner) return null;

        return {
          partner: { id: partnerId, name: partner.name },
          lastMessage: {
            text: lastMessage.text,
            senderId: String(lastMessage.senderId),
            createdAt: lastMessage.createdAt,
          },
        };
      })
      .filter(Boolean);

    res.json(conversations);
  } catch (error) {
    console.error("Get chat conversations error:", error);
    res.status(500).json({ message: "Error fetching chat conversations" });
  }
});

router.get("/:partnerId", verifyToken, async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.partnerId)) {
    return res.status(400).json({ message: "Invalid chat participant" });
  }

  try {
    const partner = await User.findById(req.params.partnerId)
      .select("name role")
      .lean();

    if (!partner) {
      return res.status(404).json({ message: "Chat participant not found" });
    }
    if (!isUserNutritionistPair(req.user.role, partner.role)) {
      return res.status(403).json({
        message: "Chat is only available between users and nutritionists",
      });
    }

    const messages = await ChatMessage.find({
      $or: [
        { senderId: req.user.id, recipientId: partner._id },
        { senderId: partner._id, recipientId: req.user.id },
      ],
    })
      .sort({ createdAt: -1, _id: -1 })
      .limit(100)
      .lean();
    messages.reverse();

    res.json({
      partner: { id: String(partner._id), name: partner.name },
      messages: messages.map((message) => ({
        id: String(message._id),
        senderId: String(message.senderId),
        recipientId: String(message.recipientId),
        text: message.text,
        createdAt: message.createdAt,
      })),
    });
  } catch (error) {
    console.error("Get chat history error:", error);
    res.status(500).json({ message: "Error fetching chat history" });
  }
});

module.exports = router;
