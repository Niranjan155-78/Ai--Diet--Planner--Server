const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const ChatMessage = require("../models/ChatMessage");
const User = require("../models/User");

const isUserNutritionistPair = (firstRole, secondRole) =>
  (firstRole === "user" && secondRole === "nutrenist") ||
  (firstRole === "nutrenist" && secondRole === "user");

module.exports = (io) => {
  io.use((socket, next) => {
    const token = socket.handshake.auth && socket.handshake.auth.token;
    if (!token) return next(new Error("Authentication required"));

    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      if (!decoded.id || !["user", "nutrenist"].includes(decoded.role)) {
        return next(new Error("Invalid chat credentials"));
      }

      socket.data.user = { id: String(decoded.id), role: decoded.role };
      next();
    } catch (error) {
      next(new Error("Invalid or expired chat token"));
    }
  });

  io.on("connection", (socket) => {
    socket.join(`user:${socket.data.user.id}`);

    socket.on("message:send", async (payload, acknowledge) => {
      const respond = typeof acknowledge === "function" ? acknowledge : () => {};
      const toId = payload && String(payload.toId || "");
      const text = payload && typeof payload.text === "string" ? payload.text.trim() : "";

      if (!mongoose.Types.ObjectId.isValid(toId)) {
        return respond({ error: "Invalid chat participant" });
      }
      if (!text || text.length > 2000) {
        return respond({ error: "Message must be between 1 and 2000 characters" });
      }

      try {
        const [sender, recipient] = await Promise.all([
          User.findById(socket.data.user.id).select("role"),
          User.findById(toId).select("role"),
        ]);

        if (
          !sender ||
          !recipient ||
          !isUserNutritionistPair(sender.role, recipient.role)
        ) {
          return respond({ error: "You cannot message this participant" });
        }

        const savedMessage = await ChatMessage.create({
          senderId: sender._id,
          recipientId: recipient._id,
          text,
        });
        const message = {
          id: String(savedMessage._id),
          senderId: String(savedMessage.senderId),
          recipientId: String(savedMessage.recipientId),
          text: savedMessage.text,
          createdAt: savedMessage.createdAt,
        };

        io.to(`user:${message.senderId}`)
          .to(`user:${message.recipientId}`)
          .emit("message:new", message);
        respond({ message });
      } catch (error) {
        console.error("Send chat message error:", error);
        respond({ error: "Unable to send message" });
      }
    });
  });
};
