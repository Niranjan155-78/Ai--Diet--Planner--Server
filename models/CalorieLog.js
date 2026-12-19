const mongoose = require("mongoose");

const CalorieLogSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  date: { type: Date, required: true },
  meal: { type: String, required: true },
  calories: { type: Number, required: true },
  status: {
    type: String,
    enum: ["ate", "skipped"],
    default: "ate",
  },
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model("CalorieLog", CalorieLogSchema);