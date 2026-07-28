const express = require("express");
const router = express.Router();
const { authenticate } = require("../middlewares/authMiddleware");
const Note = require("../models/notesModel");
const Document = require("../models/documentModel");
const ChatSession = require("../models/chatSessionModel");
const Quiz = require("../models/quizModel");

// ✅ Get user-specific dashboard stats
router.get("/dashboard/stats", authenticate, async (req, res) => {
  try {
    const userId = req.user?._id;
    if (!userId) {
      return res.status(401).json({ message: "User not authenticated." });
    }

    const username = req.user?.username;

    // Get user-specific counts
    const notesCount = await Note.countDocuments({ createdBy: userId });
    const docsCount = await Document.countDocuments({ userId: userId });
    const conversationsCount = await ChatSession.countDocuments({ userId: userId });
    const quizzesCount = username ? await Quiz.countDocuments({ username: username }) : 0;

    res.json({
      notes: notesCount,
      documents: docsCount,
      conversations: conversationsCount,
      quizzes: quizzesCount,
    });
  } catch (error) {
    console.error("Error fetching dashboard statistics:", error);
    res.status(500).json({ message: "Failed to fetch dashboard statistics", error: error.message });
  }
});

// ✅ Save quiz completion to Quiz collection (replaces saveLeaderboard)
router.post("/leaderboard/saveLeaderboard", authenticate, async (req, res) => {
  try {
    const userId = req.user?._id;
    if (!userId) {
      return res.status(401).json({ message: "User not authenticated." });
    }

    const { username, topic, difficulty, score } = req.body;

    if (!topic || difficulty === undefined || score === undefined) {
      return res.status(400).json({ message: "Missing required quiz details." });
    }

    const newQuiz = new Quiz({
      userId,
      username: username || req.user.username,
      topic,
      difficulty,
      score,
    });

    await newQuiz.save();
    res.status(201).json({ message: "Quiz score saved successfully!", quiz: newQuiz });
  } catch (error) {
    console.error("Error saving quiz score:", error);
    res.status(500).json({ message: "Failed to save quiz score", error: error.message });
  }
});

// ✅ Fetch quizzes completed by the current user (replaces getLeaderboard)
router.get("/leaderboard/getLeaderboard", authenticate, async (req, res) => {
  try {
    const username = req.user?.username;
    if (!username) {
      return res.status(401).json({ message: "User not authenticated." });
    }

    // Fetch only quizzes completed by this specific user
    const userQuizzes = await Quiz.find({ username }).sort({ createdAt: -1 });

    res.json({
      leaderboard: userQuizzes,
    });
  } catch (error) {
    console.error("Error fetching quizzes leaderboard:", error);
    res.status(500).json({ message: "Failed to fetch quizzes", error: error.message });
  }
});

const Activity = require("../models/activityModel");

// ✅ Get user-specific recent activities (limit 20, newest first)
router.get("/dashboard/activities", authenticate, async (req, res) => {
  try {
    const userId = req.user?._id;
    if (!userId) {
      return res.status(401).json({ message: "User not authenticated." });
    }

    const activities = await Activity.find({ userId })
      .sort({ createdAt: -1 })
      .limit(20);

    res.json({
      success: true,
      activities,
    });
  } catch (error) {
    console.error("Error fetching dashboard activities:", error);
    res.status(500).json({ message: "Failed to fetch activities", error: error.message });
  }
});

// ✅ GET /api/ai/health - deployment health check diagnostics
router.get("/ai/health", async (req, res) => {
  const start = Date.now();
  try {
    const env = require("../config/env");
    const ProviderFactory = require("../providers/ProviderFactory");
    const activeProvider = ProviderFactory.getProvider();
    
    const availableModels = await activeProvider.getAvailableModels();
    const latency = Date.now() - start;
    
    res.json({
      ollamaStatus: "Running",
      generationModel: env.OLLAMA_PRIMARY_MODEL || "gemma3:4b",
      embeddingModel: env.OLLAMA_EMBEDDING_MODEL || "nomic-embed-text",
      installedModels: availableModels,
      connectionStatus: "Connected",
      latency: latency
    });
  } catch (error) {
    const env = require("../config/env");
    res.status(500).json({
      ollamaStatus: "Failed",
      generationModel: env.OLLAMA_PRIMARY_MODEL || "gemma3:4b",
      embeddingModel: env.OLLAMA_EMBEDDING_MODEL || "nomic-embed-text",
      installedModels: [],
      connectionStatus: "Disconnected",
      latency: 0,
      error: error.message
    });
  }
});

module.exports = router;
