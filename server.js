// server.js
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });
const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const rateLimit = require("express-rate-limit");
const http = require("http");
const { Server } = require("socket.io");
const attachCallSignaling = require("./callSignaling");
const attachMessageChat = require("./socket/messageSocket");

// Routes
const authRoutes = require("./routes/auth");
const dietRoutes = require("./routes/diet");      
const calorieRoutes = require("./routes/calories");
const reportRoutes = require("./routes/report");  
const chatRoutes = require("./routes/chat");
// changed admin to nutrienist
const nutrenistRoutes = require("./routes/nutrenist");
const adminRoutes = require("./routes/admin");
const feedbackRoutes = require("./routes/feedback");
const messageRoutes = require("./routes/messages");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: process.env.CLIENT_URL || true,
    methods: ["GET", "POST"],
  },
});
app.set("io", io);
attachCallSignaling(io);
attachMessageChat(io);

// Middlewares
const clientUrl = process.env.CLIENT_URL;
app.use(cors(clientUrl ? { origin: clientUrl, credentials: true } : undefined));
app.use("/api/auth/profile/avatar", express.json({ limit: "2mb" }));
app.use(express.json()); // parse JSON request bodies

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many authentication attempts. Please try again later." }
});
app.use("/api/auth/login", authLimiter);
app.use("/api/auth/register", authLimiter);
app.use("/api/auth/admin-login", authLimiter);
app.use("/api/auth/forgot-password", authLimiter);
app.use("/api/auth/reset-password", authLimiter);

// Default route
app.get("/", (req, res) => {
  res.send("✅ AI Diet Planner API is running!");
});

// API Routes
app.use("/api/auth", authRoutes);
app.use("/api/diet", dietRoutes);
app.use("/api/calories", calorieRoutes); // enable calorie tracking endpoints
app.use("/api/report", reportRoutes); // optional
app.use("/api/chat", chatRoutes);
app.use("/api/nutrenist", nutrenistRoutes); // renamed endpoint
app.use("/api/admin", adminRoutes);
app.use("/api/feedback", feedbackRoutes);
app.use("/api/messages", messageRoutes);

// MongoDB Connection
mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log("✅ MongoDB connected"))
  .catch((err) => console.error("❌ MongoDB connection error:", err));

// Start server
const PORT = process.env.PORT || 5000;
server.listen(PORT, () => console.log(`✅ Server running on port ${PORT}`));
