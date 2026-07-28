const ChatSession = require("../models/chatSessionModel");
const ChatMessage = require("../models/chatMessageModel");

/**
 * Creates a new conversation chat session.
 * 
 * @param {String} userId - The user ID
 * @param {String} documentId - The document ID
 * @param {String} title - Optional title of the session
 * @returns {Promise<Object>} Created Mongoose ChatSession document
 */
const createSession = async (userId, documentId, title) => {
  return await ChatSession.create({
    userId,
    documentId,
    title: title || "New Conversation",
  });
};

/**
 * Fetches all chat sessions for a specific user and document.
 * 
 * @param {String} userId - The user ID
 * @param {String} documentId - Optional document ID to filter by
 * @returns {Promise<Array>} List of chat sessions
 */
const getSessions = async (userId, documentId = null) => {
  const query = { userId };
  if (documentId) {
    query.documentId = documentId;
  }
  return await ChatSession.find(query).sort({ updatedAt: -1 });
};

/**
 * Fetches complete dialogue turn history for a specific session.
 * 
 * @param {String} sessionId - The session ID
 * @returns {Promise<Array>} List of chronological messages
 */
const getSessionMessages = async (sessionId) => {
  return await ChatMessage.find({ sessionId }).sort({ createdAt: 1 });
};

/**
 * Saves a single dialogue message turn (user question or assistant answer).
 * Also updates the session's lastMessage preview and updatedAt timestamp.
 * 
 * @param {String} sessionId - The session ID
 * @param {String} role - "user" | "assistant"
 * @param {String} content - The message content
 * @param {Array<Object>} sources - Extracted chunks
 * @param {Array<Number>} similarityScores - Matched similarity scores
 * @returns {Promise<Object>} The saved message
 */
const saveMessage = async (sessionId, role, content, sources = [], similarityScores = []) => {
  const message = await ChatMessage.create({
    sessionId,
    role,
    content,
    sources,
    similarityScores,
  });

  // Update parent session last message preview and updatedAt timestamp
  await ChatSession.findByIdAndUpdate(sessionId, {
    lastMessage: content.slice(0, 100),
  });

  if (role === "assistant") {
    try {
      const ChatSessionModel = require("../models/chatSessionModel");
      const session = await ChatSessionModel.findById(sessionId);
      if (session) {
        const { logActivity } = require("../utils/activityLogger");
        await logActivity(
          session.userId,
          "chat_completed",
          "AI Chat Completed",
          `Completed conversational dialogue turn in session "${session.title}".`,
          { sessionId, documentId: session.documentId }
        );
      }
    } catch (err) {
      console.error("Failed to log chat activity in saveMessage:", err);
    }
  }

  return message;
};

module.exports = {
  createSession,
  getSessions,
  getSessionMessages,
  saveMessage,
};
