const mongoose = require("mongoose");

const dietHistorySchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },
  input: Object,
  plan: Object,
  adherence: {
    type: [{
      date: { type: String, required: true },
      status: {
        type: String,
        enum: ["followed", "not_followed"],
        required: true,
      },
      updatedAt: { type: Date, default: Date.now },
    }],
    default: [],
  },
}, { timestamps: true });

module.exports =
  mongoose.models.DietHistory ||
  mongoose.model("DietHistory", dietHistorySchema);
