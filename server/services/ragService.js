/**
 * services/ragService.js
 * Coordinates NoteHive's RAG pipeline.
 * Retrieves semantic chunks, prompts Gemini, and enforces grounded answers.
 */

const { GoogleGenerativeAI } = require("@google/generative-ai");
const env = require("../config/env");
const searchService = require("./searchService");
const promptService = require("./promptService");

let genAI = null;

/**
 * Initializes and retrieves the Google Generative AI client.
 */
const getGenAI = () => {
  if (!genAI) {
    if (!env.GEMINI_API_KEY) {
      throw new Error("GEMINI_API_KEY is missing in environment variables. Please check your configuration.");
    }
    genAI = new GoogleGenerativeAI(env.GEMINI_API_KEY);
  }
  return genAI;
};

/**
 * Orchestrates the RAG flow to answer a user's question about a specific document.
 * 
 * @param {String} documentId - The document to query
 * @param {String} question - The user's question
 * @returns {Promise<Object>} { answer, sources, similarityScores }
 */
const answerDocumentQuestion = async (documentId, question) => {
  if (!documentId) throw new Error("Document ID is required for RAG flow.");
  if (!question || question.trim() === "") throw new Error("Question query cannot be empty.");

  // 1. Retrieve top semantic chunks using existing search service
  const matchedChunks = await searchService.searchDocument(documentId, question);

  // Fallback signature
  const defaultFallbackAnswer = "The answer could not be found in the uploaded document.";

  // If no chunks were returned (empty document or no matches above threshold)
  if (!matchedChunks || matchedChunks.length === 0) {
    return {
      answer: defaultFallbackAnswer,
      sources: [],
      similarityScores: [],
    };
  }

  // 2. Build the context prompt
  const { systemInstruction, prompt } = promptService.buildContextPrompt(question, matchedChunks);

  try {
    // 3. Call the Gemini Generative API using gemini-3.5-flash (supported by active key)
    const model = getGenAI().getGenerativeModel({
      model: "gemini-3.5-flash",
      systemInstruction: systemInstruction,
      generationConfig: {
        temperature: 0.2, // Low temperature for high precision and zero hallucination
        topP: 0.9,
        maxOutputTokens: 1024,
      },
    });

    const result = await model.generateContent(prompt);
    const response = await result.response;
    let answerText = response.text().trim();

    // 4. Double-Guard: Scrub and normalize fallback response if model indicated lack of info
    const isUnsupported = 
      answerText.toLowerCase().includes("could not be found in the uploaded document") ||
      answerText.toLowerCase().includes("not found in the provided context") ||
      answerText.toLowerCase().includes("the context does not contain") ||
      answerText.toLowerCase().includes("not mentioned in the context") ||
      answerText === "";

    if (isUnsupported) {
      answerText = defaultFallbackAnswer;
    }

    // 5. Structure and return response
    return {
      answer: answerText,
      sources: matchedChunks.map(chunk => ({
        chunkText: chunk.chunkText,
        chunkIndex: chunk.chunkIndex,
        startWord: chunk.startWord,
        endWord: chunk.endWord,
      })),
      similarityScores: matchedChunks.map(chunk => chunk.score),
    };

  } catch (error) {
    console.error("Gemini RAG Generation Error:", error);
    // If Gemini fails, gracefully handle and return
    throw new Error(`RAG generation failed: ${error.message}`);
  }
};

/**
 * Stateful RAG flow with sliding conversational memory.
 * 
 * @param {String} sessionId - Active chat session
 * @param {String} question - User's latest follow-up question
 * @returns {Promise<Object>} { answer, sources, similarityScores }
 */
const answerSessionQuestion = async (sessionId, question) => {
  if (!sessionId) throw new Error("Session ID is required for conversational RAG flow.");
  if (!question || question.trim() === "") throw new Error("Question query cannot be empty.");

  const ChatSession = require("../models/chatSessionModel");
  const memoryService = require("./memoryService");

  // 1. Retrieve the chat session
  const session = await ChatSession.findById(sessionId);
  if (!session) {
    throw new Error("Chat session not found.");
  }
  const documentId = session.documentId;

  // 2. Fetch recent dialogue exchanges sliding memory (last 6 messages / 3 cycles)
  const history = await memoryService.getRecentHistory(sessionId, 6);
  const memoryContext = memoryService.buildMemoryContext(history);

  // Search query enrichment for follow-up questions to ensure precise vector matching
  let searchQuery = question;
  if (history && history.length > 0) {
    const lastUserMsg = [...history].reverse().find(msg => msg.role === "user");
    if (lastUserMsg) {
      searchQuery = `${lastUserMsg.content} ${question}`;
    }
  }

  // 3. Extract semantic chunks using the enriched search query
  const matchedChunks = await searchService.searchDocument(documentId, searchQuery);

  const defaultFallbackAnswer = "The answer could not be found in the uploaded document.";

  // If no document chunks are retrieved
  if (!matchedChunks || matchedChunks.length === 0) {
    // Save user question and the fallback response to keep history sequential
    const conversationService = require("./conversationService");
    await conversationService.saveMessage(sessionId, "user", question);
    await conversationService.saveMessage(sessionId, "assistant", defaultFallbackAnswer);

    return {
      answer: defaultFallbackAnswer,
      sources: [],
      similarityScores: [],
    };
  }

  // 4. Build system instruction and memory prompt
  const { systemInstruction, prompt } = promptService.buildConversationalContextPrompt(question, matchedChunks, memoryContext);

  try {
    // 5. Query the Gemini Generative model
    const model = getGenAI().getGenerativeModel({
      model: "gemini-3.5-flash",
      systemInstruction: systemInstruction,
      generationConfig: {
        temperature: 0.2, // low temperature for precise factual grounding
        topP: 0.9,
        maxOutputTokens: 1024,
      },
    });

    const result = await model.generateContent(prompt);
    const response = await result.response;
    let answerText = response.text().trim();

    // 6. Double-Guard: Scrub and normalize fallback response if model indicated lack of info
    const isUnsupported = 
      answerText.toLowerCase().includes("could not be found in the uploaded document") ||
      answerText.toLowerCase().includes("not found in the provided context") ||
      answerText.toLowerCase().includes("the context does not contain") ||
      answerText.toLowerCase().includes("not mentioned in the context") ||
      answerText === "";

    if (isUnsupported) {
      answerText = defaultFallbackAnswer;
    }

    const sources = matchedChunks.map(chunk => ({
      chunkText: chunk.chunkText,
      chunkIndex: chunk.chunkIndex,
      startWord: chunk.startWord,
      endWord: chunk.endWord,
    }));
    const similarityScores = matchedChunks.map(chunk => chunk.score);

    // 7. Save user question and grounded AI reply inside history DB
    const conversationService = require("./conversationService");
    await conversationService.saveMessage(sessionId, "user", question);
    await conversationService.saveMessage(sessionId, "assistant", answerText, sources, similarityScores);

    // 8. Return results
    return {
      answer: answerText,
      sources,
      similarityScores,
    };

  } catch (error) {
    console.error("Conversational Gemini RAG Error:", error);
    throw new Error(`Conversational RAG generation failed: ${error.message}`);
  }
};

module.exports = {
  answerDocumentQuestion,
  answerSessionQuestion,
};
