const mongoose = require("mongoose");

const chatMessageSchema = new mongoose.Schema(
  {
    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    recipientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    text: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },
  },
  { timestamps: true },
);

chatMessageSchema.index({ senderId: 1, recipientId: 1, createdAt: 1 });
chatMessageSchema.index({ recipientId: 1, senderId: 1, createdAt: 1 });

module.exports = mongoose.model("ChatMessage", chatMessageSchema);
