const asyncHandler = require("../utils/asyncHandler");
const conversationService = require("../services/conversationService");
const documentService = require("../services/documentService");
const ragService = require("../services/ragService");
const streamingService = require("../services/streamingService");
const ChatSession = require("../models/chatSessionModel");

/**
 * @desc    Create a new chat session for a document
 * @route   POST /api/chat/session
 * @access  Private
 */
const createChatSession = asyncHandler(async (req, res) => {
  const userId = req.user?._id || req.user?.id;
  if (!userId) {
    res.status(401);
    throw new Error("User not authenticated");
  }

  const { documentId, title } = req.body;
  if (!documentId) {
    res.status(400);
    throw new Error("Please provide a valid documentId");
  }

  // 1. Validate document ownership
  await documentService.getDocumentById(documentId, userId);

  // 2. Create session
  const session = await conversationService.createSession(userId, documentId, title);

  res.status(201).json({
    success: true,
    session,
  });
});

/**
 * @desc    Get all chat sessions for the user (optionally filtered by document)
 * @route   GET /api/chat/sessions
 * @access  Private
 */
const getChatSessions = asyncHandler(async (req, res) => {
  const userId = req.user?._id || req.user?.id;
  if (!userId) {
    res.status(401);
    throw new Error("User not authenticated");
  }

  const { documentId } = req.query;

  // 1. If documentId is provided, validate ownership first
  if (documentId) {
    await documentService.getDocumentById(documentId, userId);
  }

  // 2. Fetch sessions
  const sessions = await conversationService.getSessions(userId, documentId);

  res.json({
    success: true,
    count: sessions.length,
    sessions,
  });
});

/**
 * @desc    Get all historical dialogue messages inside a session
 * @route   GET /api/chat/session/:id/messages
 * @access  Private
 */
const getSessionMessages = asyncHandler(async (req, res) => {
  const userId = req.user?._id || req.user?.id;
  if (!userId) {
    res.status(401);
    throw new Error("User not authenticated");
  }

  const sessionId = req.params.id;

  // 1. Validate session ownership
  const session = await ChatSession.findById(sessionId);
  if (!session || session.userId.toString() !== userId.toString()) {
    res.status(404);
    throw new Error("Chat session not found or access denied");
  }

  // 2. Retrieve messages
  const messages = await conversationService.getSessionMessages(sessionId);

  res.json({
    success: true,
    count: messages.length,
    messages,
  });
});

/**
 * @desc    Ask a follow-up grounded question inside a stateful chat session
 * @route   POST /api/chat/session/:id/ask
 * @access  Private
 */
const askSessionQuestion = asyncHandler(async (req, res) => {
  const userId = req.user?._id || req.user?.id;
  if (!userId) {
    res.status(401);
    throw new Error("User not authenticated");
  }

  const sessionId = req.params.id;
  const { question } = req.body;

  if (!question || typeof question !== "string" || question.trim() === "") {
    res.status(400);
    throw new Error("Please provide a valid question query");
  }

  // 1. Validate session ownership
  const session = await ChatSession.findById(sessionId);
  if (!session || session.userId.toString() !== userId.toString()) {
    res.status(404);
    throw new Error("Chat session not found or access denied");
  }

  try {
    // 2. Execute stateful conversational RAG pipeline
    const result = await ragService.answerSessionQuestion(sessionId, question);

    res.json({
      success: true,
      answer: result.answer,
      sources: result.sources,
      similarityScores: result.similarityScores,
    });
  } catch (error) {
    res.status(500);
    throw new Error("Failed to process conversational query: " + error.message);
  }
});

/**
 * @desc    Stream follow-up grounded AI answer inside a stateful chat session
 * @route   POST /api/chat/session/:id/stream
 * @access  Private
 */
const streamSessionQuestion = asyncHandler(async (req, res) => {
  const userId = req.user?._id || req.user?.id;
  const sessionId = req.params.id;
  const { question } = req.body;

  console.log("[BE-CONTROLLER] Incoming streamSessionQuestion request:", {
    userId,
    sessionId,
    questionLength: question?.length
  });

  if (!userId) {
    console.warn("[BE-CONTROLLER] Stream request rejected: User not authenticated");
    res.status(401);
    throw new Error("User not authenticated");
  }

  if (!question || typeof question !== "string" || question.trim() === "") {
    console.warn("[BE-CONTROLLER] Stream request rejected: Empty or invalid question");
    res.status(400);
    throw new Error("Please provide a valid question query");
  }

  // 1. Validate session ownership
  const session = await ChatSession.findById(sessionId);
  if (!session) {
    console.warn(`[BE-CONTROLLER] Chat session ${sessionId} not found`);
    res.status(404);
    throw new Error("Chat session not found");
  }
  if (session.userId.toString() !== userId.toString()) {
    console.warn(`[BE-CONTROLLER] Chat session access denied for user ${userId}`);
    res.status(404);
    throw new Error("Chat session not found or access denied");
  }

  console.log("[BE-CONTROLLER] Session validated successfully. Initializing SSE connection.");

  // 2. Set SSE Headers
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();

  console.log("[BE-CONTROLLER] SSE headers flushed. Delegating to streamingService.");

  // Create AbortController to handle stop response request
  const abortController = new AbortController();
  req.on("close", () => {
    console.log(`[BE-CONTROLLER] Client closed connection for session ${sessionId}. Triggering abort signal.`);
    abortController.abort();
  });

  // 3. Trigger streaming service with signal
  await streamingService.streamRAGResponse(res, sessionId, question, abortController.signal);
  console.log("[BE-CONTROLLER] streamRAGResponse call finished.");
});

module.exports = {
  createChatSession,
  getChatSessions,
  getSessionMessages,
  askSessionQuestion,
  streamSessionQuestion,
};
