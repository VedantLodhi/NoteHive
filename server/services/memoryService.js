const ChatMessage = require("../models/chatMessageModel");

/**
 * Retrieves recent message exchanges for a sliding window conversation memory.
 * Capped to limit exchanges (e.g. 6 messages represents last 3 user-assistant cycles)
 * to maintain strict prompt length limits and context priorities.
 * 
 * @param {String} sessionId - The session ID
 * @param {Number} limit - Max recent messages to retrieve
 * @returns {Promise<Array>} Chronological list of recent messages
 */
const getRecentHistory = async (sessionId, limit = 6) => {
  if (!sessionId) return [];
  
  const history = await ChatMessage.find({ sessionId })
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();
    
  // Reverse to restore chronological order: [oldest ... newest]
  return history.reverse();
};

/**
 * Formats a chronological message array into a clean memory context string.
 * 
 * @param {Array} history - Message array
 * @returns {String} Compiled dialogue exchange history
 */
const buildMemoryContext = (history) => {
  if (!history || history.length === 0) return "";
  
  return history
    .map((msg) => {
      const speakerName = msg.role === "user" ? "User" : "AI Assistant";
      return `${speakerName}: ${msg.content.trim()}`;
    })
    .join("\n");
};

module.exports = {
  getRecentHistory,
  buildMemoryContext,
};
