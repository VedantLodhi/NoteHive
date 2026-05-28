/**
 * services/streamingService.js
 * Implements real-time token streaming using Server-Sent Events (SSE).
 * Coordinates RAG context retrieval, Gemini streaming API, and final DB persistence.
 */

const { GoogleGenerativeAI } = require("@google/generative-ai");
const env = require("../config/env");
const searchService = require("./searchService");
const promptService = require("./promptService");
const ChatSession = require("../models/chatSessionModel");
const memoryService = require("./memoryService");
const conversationService = require("./conversationService");

let genAI = null;

const getGenAI = () => {
  if (!genAI) {
    if (!env.GEMINI_API_KEY) {
      throw new Error("GEMINI_API_KEY is missing in environment variables.");
    }
    genAI = new GoogleGenerativeAI(env.GEMINI_API_KEY);
  }
  return genAI;
};

/**
 * Orchestrates a stateful conversational RAG flow and streams the response
 * incrementally to the client using Server-Sent Events (SSE).
 * 
 * @param {Object} res - Express response object
 * @param {String} sessionId - Active chat session ID
 * @param {String} question - User's latest follow-up question
 */
const streamRAGResponse = async (res, sessionId, question) => {
  if (!sessionId) throw new Error("Session ID is required for streaming RAG flow.");
  if (!question || question.trim() === "") throw new Error("Question query cannot be empty.");

  // 1. Fetch chat session
  const session = await ChatSession.findById(sessionId);
  if (!session) {
    throw new Error("Chat session not found.");
  }
  const documentId = session.documentId;

  // 2. Fetch sliding memory (last 6 messages / 3 cycles)
  const history = await memoryService.getRecentHistory(sessionId, 6);
  const memoryContext = memoryService.buildMemoryContext(history);

  const lowerQuestion = question.toLowerCase();
  const isSummaryQuery =
    lowerQuestion.includes("summary") ||
    lowerQuestion.includes("summarize") ||
    lowerQuestion.includes("overview") ||
    lowerQuestion.includes("main topics") ||
    lowerQuestion.includes("key points") ||
    lowerQuestion.includes("explain this pdf") ||
    lowerQuestion.includes("what is this document about");

  console.log("Summary mode activated:", isSummaryQuery);

  let matchedChunks = [];
  let promptData;
  const defaultFallbackAnswer = "The answer could not be found in the uploaded document.";

  if (isSummaryQuery) {
    const Chunk = require("../models/chunkModel");
    const allChunks = await Chunk.find({
      documentId,
      embeddingStatus: "completed",
    })
    .sort({ chunkIndex: 1 })
    .limit(20)
    .lean();

    console.log("Summary chunk count:", allChunks.length);

    if (!allChunks || allChunks.length === 0) {
      await conversationService.saveMessage(sessionId, "user", question);
      await conversationService.saveMessage(sessionId, "assistant", defaultFallbackAnswer);

      res.write(`data: ${JSON.stringify({ type: "metadata", sources: [], similarityScores: [] })}\n\n`);
      res.write(`data: ${JSON.stringify({ type: "token", text: defaultFallbackAnswer })}\n\n`);
      res.write("data: [DONE]\n\n");
      res.end();
      return;
    }

    const fullContext = allChunks.map(c => c.chunkText).join("\n\n");
    promptData = promptService.buildSummaryPrompt(question, fullContext);
    matchedChunks = allChunks.map(chunk => ({
      chunkText: chunk.chunkText,
      chunkIndex: chunk.chunkIndex,
      score: 1.0,
      startWord: chunk.metadata?.startWord,
      endWord: chunk.metadata?.endWord,
      pageNumber: chunk.metadata?.pageNumber,
    }));
  } else {
    // Search query enrichment for follow-up pronoun resolution
    let searchQuery = question;
    if (history && history.length > 0) {
      const lastUserMsg = [...history].reverse().find(msg => msg.role === "user");
      if (lastUserMsg) {
        searchQuery = `${lastUserMsg.content} ${question}`;
      }
    }

    // 3. Extract semantic chunks
    matchedChunks = await searchService.searchDocument(documentId, searchQuery);

    if (!matchedChunks || matchedChunks.length === 0) {
      await conversationService.saveMessage(sessionId, "user", question);
      await conversationService.saveMessage(sessionId, "assistant", defaultFallbackAnswer);

      res.write(`data: ${JSON.stringify({ type: "metadata", sources: [], similarityScores: [] })}\n\n`);
      res.write(`data: ${JSON.stringify({ type: "token", text: defaultFallbackAnswer })}\n\n`);
      res.write("data: [DONE]\n\n");
      res.end();
      return;
    }

    promptData = promptService.buildConversationalContextPrompt(question, matchedChunks, memoryContext);
  }

  // 4. Build system instructions and conversational prompt
  const { systemInstruction, prompt } = promptData;

  const sources = matchedChunks.map(chunk => ({
    chunkText: chunk.chunkText,
    chunkIndex: chunk.chunkIndex,
    startWord: chunk.startWord,
    endWord: chunk.endWord,
    pageNumber: chunk.pageNumber,
  }));
  const similarityScores = matchedChunks.map(chunk => chunk.score);

  // 5. Emit initial metadata payload (sources and scores) so frontend can render references immediately
  res.write(`data: ${JSON.stringify({ type: "metadata", sources, similarityScores })}\n\n`);

  try {
    // 6. Initialize Gemini model and start generator stream
    const generationConfig = isSummaryQuery
      ? {
          temperature: 0.2,
          topP: 0.9,
          maxOutputTokens: 2000,
        }
      : {
          temperature: 0.2,
          topP: 0.9,
          maxOutputTokens: 800,
        };

    console.log("Using generation config:", generationConfig);

    const model = getGenAI().getGenerativeModel({
      model: "gemini-3.5-flash",
      systemInstruction: systemInstruction,
      generationConfig: generationConfig,
    });

    const result = await model.generateContentStream(prompt);
    
    let fullAnswer = "";

    // 7. Loop through stream tokens and write to SSE
    for await (const chunk of result.stream) {
      const chunkText = chunk.text();
      fullAnswer += chunkText;
      
      res.write(`data: ${JSON.stringify({ type: "token", text: chunkText })}\n\n`);
    }

    // 8. Double-Guard: Scrub and normalize fallback response if model indicated lack of info
    const isUnsupported = 
      fullAnswer.toLowerCase().includes("could not be found in the uploaded document") ||
      fullAnswer.toLowerCase().includes("not found in the provided context") ||
      fullAnswer.toLowerCase().includes("the context does not contain") ||
      fullAnswer.toLowerCase().includes("not mentioned in the context") ||
      fullAnswer === "";

    if (isUnsupported) {
      fullAnswer = defaultFallbackAnswer;
    }

    // 9. Persist consolidated dialogue turns to database
    await conversationService.saveMessage(sessionId, "user", question);
    await conversationService.saveMessage(sessionId, "assistant", fullAnswer, sources, similarityScores);

    // 10. Finalize stream
    res.write("data: [DONE]\n\n");
    res.end();

  } catch (error) {
    console.error("Conversational Streaming RAG Error:", error);
    res.write(`data: ${JSON.stringify({ type: "error", message: error.message })}\n\n`);
    res.end();
  }
};

module.exports = {
  streamRAGResponse,
};
