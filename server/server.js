const dns = require("dns");

// Helps MongoDB Atlas on some networks
if (typeof dns.setDefaultResultOrder === "function") {
  dns.setDefaultResultOrder("ipv4first");
}

const express = require("express");
const dotenv = require("dotenv");
const cors = require("cors");
const { connectDB } = require("./config/db");
const env = require("./config/env");
const errorMiddleware = require("./middlewares/errorMiddleware");

// dotenv is already configured inside env.js, but keeping dotenv.config() here doesn't hurt.
const app = express();

// ✅ TEMP CORS FIX (allow all origins)
app.use(
  cors({
    origin: true,
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "Origin",
      "X-Requested-With",
      "Accept",
      "Cache-Control",
      "X-Access-Token",
    ],
  })
);

// ✅ Handle preflight
app.options("*", cors());

// Body parser
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

// Serve uploaded files
app.use("/uploads", express.static("uploads"));

// Routes
const authRoutes = require("./routes/authRoutes");
const userRoutes = require("./routes/userRoutes");
const notesRoutes = require("./routes/notesRoutes");
const triviaRoutes = require("./routes/triviaRoutes");
const uploadRoutes = require("./routes/uploadRoutes");
const documentRoutes = require("./routes/documentRoutes");
const chatRoutes = require("./routes/chatRoutes");
const dashboardRoutes = require("./routes/dashboardRoutes");

app.use("/api/auth", authRoutes);
app.use("/api", userRoutes);
app.use("/api", notesRoutes);
app.use("/api", triviaRoutes);
app.use("/api", uploadRoutes);
app.use("/api", documentRoutes);
app.use("/api", chatRoutes);
app.use("/api", dashboardRoutes);

// Root route
app.get("/", (req, res) => {
  res.json({
    message: "🚀 Server is running!",
  });
});

// Error handling
app.use(errorMiddleware);

// Start server
const startServer = async () => {
  try {
    await connectDB();

    console.log("✅ Database connected successfully");

    const PORT = process.env.PORT || 5000;

    app.listen(PORT, () => {
      console.log(`🚀 Server running on port ${PORT}`);
    });

  } catch (error) {
    console.error("Failed to start server:", error);
    process.exit(1);
  }
};

startServer();