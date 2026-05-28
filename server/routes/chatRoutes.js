const express = require("express");
const router = express.Router();
const { authMiddleware } = require("../middlewares/authMiddleware");
const {
  createChatSession,
  getChatSessions,
  getSessionMessages,
  askSessionQuestion,
  streamSessionQuestion,
} = require("../controllers/chatController");

// Protect all chat routes
router.use(authMiddleware);

router.post("/chat/session", createChatSession);
router.get("/chat/sessions", getChatSessions);
router.get("/chat/session/:id/messages", getSessionMessages);
router.post("/chat/session/:id/ask", askSessionQuestion);
router.post("/chat/session/:id/stream", streamSessionQuestion);

module.exports = router;
