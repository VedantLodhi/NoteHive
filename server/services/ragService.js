/**
 * services/ragService.js
 * Coordinates NoteHive's RAG pipeline.
 * Retrieves semantic chunks, prompts Gemini/Ollama via providers, and enforces grounded answers.
 */

const { performance } = require("perf_hooks");
const env = require("../config/env");
const searchService = require("./searchService");
const promptService = require("./promptService");
const ProviderFactory = require("../providers/ProviderFactory");

/**
 * Generates a unique Request ID in format: rag_YYYYMMDD_HHMMSS_random
 */
const generateRequestId = () => {
  const now = new Date();
  const yyyymmdd = now.toISOString().slice(0, 10).replace(/-/g, "");
  const hhmmss = now.toTimeString().slice(0, 8).replace(/:/g, "");
  const rand = Math.random().toString(36).substring(2, 8);
  return `rag_${yyyymmdd}_${hhmmss}_${rand}`;
};

/**
 * Helper to identify if the user explicitly requested a general AI response.
 */
const isGeneralRequest = (question) => {
  const lower = question.toLowerCase();
  return lower.includes("general knowledge") || 
         lower.includes("general ai") || 
         lower.includes("general response") || 
         lower.includes("general answer") || 
         lower.includes("outside the document") ||
         lower.includes("general query");
};

/**
 * Helper to format and output structured developer diagnostic logs on success.
 */
const logRagDebug = (info) => {
  if (process.env.NODE_ENV === "production") return;

  console.log("\n====================================");
  console.log("RAG REQUEST");
  console.log("====================================");
  console.log(`Request ID:\n${info.requestId}\n`);
  console.log(`User Query:\n${info.query}\n`);
  
  let totalModelsAttempted = 0;
  const attemptedModelsSet = new Set();

  if (info.attemptsLog && info.attemptsLog.length > 0) {
    info.attemptsLog.forEach((log) => {
      if (log.type === "attempt") {
        attemptedModelsSet.add(log.model);
        console.log(`Current Model:\n${log.model}\n`);
        console.log(`Attempt:\n${log.attempt}\n`);
        console.log(`Retry Count:\n${log.attempt - 1}\n`);
        console.log(`Error Classification:\n${log.errorClassification}\n`);
        console.log(`HTTP Status:\n${log.status}\n`);
        if (log.retryDelay) {
          console.log(`Retry Delay:\n${log.retryDelay} s\n`);
          console.log("Retrying...\n");
        }
      } else if (log.type === "switch") {
        console.log("Switching Model...\n");
        console.log(`Fallback Model:\n${log.fallbackModel}\n`);
      }
    });
  }

  totalModelsAttempted = attemptedModelsSet.size;

  console.log(`Final Model:\n${info.finalModel}\n`);
  console.log(`Total Models Attempted:\n${totalModelsAttempted}\n`);
  console.log(`Retrieved Chunks:\n${info.chunkCount}\n`);
  console.log(`Average Similarity:\n${info.avgScore ? info.avgScore.toFixed(2) : "0.00"}\n`);
  console.log(`Prompt Length:\n${info.promptLength} characters\n`);
  console.log(`Retrieval Time:\n${info.retrievalTime.toFixed(0)} ms\n`);
  console.log(`Embedding Search Time:\n${info.embedTime.toFixed(0)} ms\n`);
  console.log(`LLM Time:\n${(info.llmResponseTime / 1000).toFixed(2)} s\n`);
  console.log(`Total Request Time:\n${(info.totalTime / 1000).toFixed(2)} s\n`);
  
  if (info.usageMetadata) {
    console.log(`Input Tokens:\n${info.usageMetadata.promptTokens || 0}\n`);
    console.log(`Output Tokens:\n${info.usageMetadata.completionTokens || 0}\n`);
    console.log(`Total Tokens:\n${info.usageMetadata.totalTokens || 0}\n`);
  }
  console.log("====================================\n");
};

/**
 * Helper to format and output structured developer diagnostic logs on failure.
 */
const logRagDebugFailure = (info) => {
  if (process.env.NODE_ENV === "production") return;

  console.log("\n====================================");
  console.log("RAG REQUEST FAILURE");
  console.log("====================================");
  console.log(`Request ID:\n${info.requestId}\n`);
  console.log(`User Query:\n${info.query}\n`);
  
  let totalModelsAttempted = 0;
  const attemptedModelsSet = new Set();

  if (info.attemptsLog && info.attemptsLog.length > 0) {
    info.attemptsLog.forEach((log) => {
      if (log.type === "attempt") {
        attemptedModelsSet.add(log.model);
        console.log(`Current Model:\n${log.model}\n`);
        console.log(`Attempt:\n${log.attempt}\n`);
        console.log(`Retry Count:\n${log.attempt - 1}\n`);
        console.log(`Error Classification:\n${log.errorClassification}\n`);
        console.log(`HTTP Status:\n${log.status}\n`);
        if (log.retryDelay) {
          console.log(`Retry Delay:\n${log.retryDelay} s\n`);
          console.log("Retrying...\n");
        }
      } else if (log.type === "switch") {
        console.log("Switching Model...\n");
        console.log(`Fallback Model:\n${log.fallbackModel}\n`);
      }
    });
  }

  totalModelsAttempted = attemptedModelsSet.size;

  console.log(`Status:\nFailed\n`);
  console.log(`Total Models Attempted:\n${totalModelsAttempted}\n`);
  console.log(`Retrieved Chunks:\n${info.chunkCount}\n`);
  console.log(`Average Similarity:\n${info.avgScore ? info.avgScore.toFixed(2) : "0.00"}\n`);
  console.log(`Prompt Length:\n${info.promptLength} characters\n`);
  console.log(`Retrieval Time:\n${info.retrievalTime.toFixed(0)} ms\n`);
  console.log(`Embedding Search Time:\n${info.embedTime.toFixed(0)} ms\n`);
  console.log(`Total Request Time:\n${(info.totalTime / 1000).toFixed(2)} s\n`);
  console.log("====================================\n");
};

/**
 * Resilient content generation wrapper with retries, backoff, timeout, and model fallback.
 */
const resilientGenerateContent = async (systemInstruction, prompt, generationConfig, debugInfo = {}) => {
  const provider = ProviderFactory.getProvider();
  const models = env.ACTIVE_MODELS;
  const maxAttempts = env.LLM_MAX_RETRIES;
  const backoffDelays = env.LLM_BACKOFF_DELAYS;
  const timeoutMs = env.LLM_TIMEOUT_MS;

  let lastError = null;
  const attemptsLog = [];
  const startLLMTime = performance.now();
  let successModel = null;
  let finalResponse = null;

  for (let mIdx = 0; mIdx < models.length; mIdx++) {
    const modelName = models[mIdx];
    if (mIdx > 0) {
      attemptsLog.push({
        type: "switch",
        fallbackModel: modelName
      });
    }

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        // Enforce timeout via Promise.race
        const result = await Promise.race([
          provider.generate(modelName, systemInstruction, prompt, generationConfig, debugInfo.signal),
          new Promise((_, reject) =>
            setTimeout(() => {
              provider.recordTimeout();
              reject(new Error("Timeout"));
            }, timeoutMs)
          )
        ]);

        finalResponse = result;
        successModel = modelName;
        break; // Break attempts loop
      } catch (error) {
        lastError = error;
        const classification = provider.classifyError(error);

        attemptsLog.push({
          type: "attempt",
          model: modelName,
          attempt,
          status: classification.status,
          errorClassification: classification.type,
          retryDelay: classification.isRetryable && attempt < maxAttempts ? (backoffDelays[attempt - 1] / 1000) : null
        });

        console.warn(`Resilient call [${provider.getProviderName()}]: Model ${modelName} attempt ${attempt} failed with status ${classification.status}: ${error.message || error}`);

        if (classification.isRetryable) {
          provider.recordRetry();
        } else {
          provider.recordFailure();
          // Permanent failure (400, 401, 403, 404)
          if (classification.shouldSwitch) {
            // 404 Model Not Found -> Switch immediately to next model
            break; 
          } else {
            // 400, 401, 403 -> Stop gateway immediately
            const totalTime = performance.now() - debugInfo.startTime;
            logRagDebugFailure({
              requestId: debugInfo.requestId,
              query: debugInfo.query,
              chunkCount: debugInfo.chunkCount,
              avgScore: debugInfo.avgScore,
              promptLength: prompt.length,
              retrievalTime: debugInfo.retrievalTime,
              embedTime: debugInfo.embedTime,
              totalTime,
              attemptsLog
            });

            if (classification.type === "AUTHENTICATION") {
              throw new Error("Authentication failed: invalid or unauthorized API credentials. Please check your config.");
            } else if (classification.type === "PERMISSION") {
              throw new Error("Permission denied: user location or API access forbidden.");
            } else {
              throw new Error(`Bad Request: invalid prompt payload or parameters: ${error.message}`);
            }
          }
        }

        if (attempt < maxAttempts) {
          const delay = backoffDelays[attempt - 1] || 2000;
          await new Promise(resolve => setTimeout(resolve, delay));
        }
      }
    }

    if (successModel) {
      break; // Success! Break models loop
    }
  }

  if (successModel && finalResponse) {
    const endLLMTime = performance.now();
    const totalTime = performance.now() - debugInfo.startTime;

    logRagDebug({
      requestId: debugInfo.requestId,
      query: debugInfo.query,
      chunkCount: debugInfo.chunkCount,
      avgScore: debugInfo.avgScore,
      promptLength: prompt.length,
      retrievalTime: debugInfo.retrievalTime,
      embedTime: debugInfo.embedTime,
      llmResponseTime: endLLMTime - startLLMTime,
      totalTime,
      finalModel: successModel,
      attemptsLog,
      usageMetadata: finalResponse.usage
    });

    return finalResponse.text;
  }

  // All models failed
  const totalTime = performance.now() - debugInfo.startTime;
  logRagDebugFailure({
    requestId: debugInfo.requestId,
    query: debugInfo.query,
    chunkCount: debugInfo.chunkCount,
    avgScore: debugInfo.avgScore,
    promptLength: prompt.length,
    retrievalTime: debugInfo.retrievalTime,
    embedTime: debugInfo.embedTime,
    totalTime,
    attemptsLog
  });

  throw lastError || new Error("All models failed.");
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

  const startTime = performance.now();
  const requestId = generateRequestId();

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
  const defaultFallbackAnswer = "I couldn't find enough relevant information in the uploaded documents.";
  let retrievalTime = 0;
  let embedTime = 0;

  if (isSummaryQuery) {
    const retrievalStart = performance.now();
    const Chunk = require("../models/chunkModel");
    const allChunks = await Chunk.find({
      documentId,
      embeddingStatus: "completed",
    })
    .sort({ chunkIndex: 1 })
    .limit(20)
    .lean();

    retrievalTime = performance.now() - retrievalStart;

    console.log("Summary chunk count:", allChunks.length);

    if (!allChunks || allChunks.length === 0) {
      return {
        answer: defaultFallbackAnswer,
        sources: [],
        similarityScores: [],
      };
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
    // 1. Retrieve top semantic chunks using search service (measure retrieval and embedding search times)
    const retrievalStart = performance.now();
    matchedChunks = await searchService.searchDocument(documentId, question);
    retrievalTime = performance.now() - retrievalStart;
    embedTime = matchedChunks.embedTime || 0;

    // If no chunks were returned (empty document or no matches above threshold)
    if (!matchedChunks || matchedChunks.length === 0) {
      if (!isGeneralRequest(question)) {
        return {
          answer: defaultFallbackAnswer,
          sources: [],
          similarityScores: [],
        };
      }
    }

    promptData = promptService.buildContextPrompt(question, matchedChunks);
  }

  // 2. Build the context prompt
  const { systemInstruction, prompt } = promptData;

  try {
    // 3. Call the Generative API using resilient helper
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

    const avgScore = matchedChunks.length > 0
      ? matchedChunks.reduce((acc, c) => acc + c.score, 0) / matchedChunks.length
      : 0;

    const debugInfo = {
      startTime,
      requestId,
      query: question,
      chunkCount: matchedChunks.length,
      avgScore,
      retrievalTime,
      embedTime,
    };

    let answerText = await resilientGenerateContent(systemInstruction, prompt, generationConfig, debugInfo);

    // 4. Double-Guard: Scrub and normalize fallback response if model indicated lack of info
    if (!isGeneralRequest(question)) {
      const isUnsupported = 
        answerText.toLowerCase().includes("could not be found in the uploaded document") ||
        answerText.toLowerCase().includes("not found in the provided context") ||
        answerText.toLowerCase().includes("the context does not contain") ||
        answerText.toLowerCase().includes("not mentioned in the context") ||
        answerText.toLowerCase().includes("couldn't find enough relevant information") ||
        answerText === "";

      if (isUnsupported) {
        answerText = defaultFallbackAnswer;
      }
    }

    // 5. Structure and return response
    return {
      answer: answerText,
      sources: matchedChunks.map(chunk => ({
        chunkText: chunk.chunkText,
        chunkIndex: chunk.chunkIndex,
        startWord: chunk.startWord,
        endWord: chunk.endWord,
        pageNumber: chunk.pageNumber,
      })),
      similarityScores: matchedChunks.map(chunk => chunk.score),
    };

  } catch (error) {
    console.error("LLM Gateway Generation Error:", error);
    if (error.message && (error.message.includes("Authentication failed") || error.message.includes("Permission denied") || error.message.includes("Bad Request"))) {
      throw error;
    }
    throw new Error("The AI model is currently experiencing high demand. Please try again in a few moments.");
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

  const startTime = performance.now();
  const requestId = generateRequestId();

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
  const defaultFallbackAnswer = "I couldn't find enough relevant information in the uploaded documents.";
  let retrievalTime = 0;
  let embedTime = 0;

  if (isSummaryQuery) {
    const retrievalStart = performance.now();
    const Chunk = require("../models/chunkModel");
    const allChunks = await Chunk.find({
      documentId,
      embeddingStatus: "completed",
    })
    .sort({ chunkIndex: 1 })
    .limit(20)
    .lean();

    retrievalTime = performance.now() - retrievalStart;

    console.log("Summary chunk count:", allChunks.length);

    if (!allChunks || allChunks.length === 0) {
      const conversationService = require("./conversationService");
      await conversationService.saveMessage(sessionId, "user", question);
      await conversationService.saveMessage(sessionId, "assistant", defaultFallbackAnswer);

      return {
        answer: defaultFallbackAnswer,
        sources: [],
        similarityScores: [],
      };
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
    // Search query enrichment for follow-up questions to ensure precise vector matching
    let searchQuery = question;
    if (history && history.length > 0) {
      const lastUserMsg = [...history].reverse().find(msg => msg.role === "user");
      if (lastUserMsg) {
        searchQuery = `${lastUserMsg.content} ${question}`;
      }
    }

    // 3. Extract semantic chunks using the enriched search query
    const retrievalStart = performance.now();
    matchedChunks = await searchService.searchDocument(documentId, searchQuery);
    retrievalTime = performance.now() - retrievalStart;
    embedTime = matchedChunks.embedTime || 0;

    // If no document chunks are retrieved
    if (!matchedChunks || matchedChunks.length === 0) {
      if (!isGeneralRequest(question)) {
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
    }

    promptData = promptService.buildConversationalContextPrompt(question, matchedChunks, memoryContext);
  }

  // 4. Build system instruction and memory prompt
  const { systemInstruction, prompt } = promptData;

  try {
    // 5. Query the active model using resilient wrapper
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

    const avgScore = matchedChunks.length > 0
      ? matchedChunks.reduce((acc, c) => acc + c.score, 0) / matchedChunks.length
      : 0;

    const debugInfo = {
      startTime,
      requestId,
      query: question,
      chunkCount: matchedChunks.length,
      avgScore,
      retrievalTime,
      embedTime,
    };

    let answerText = await resilientGenerateContent(systemInstruction, prompt, generationConfig, debugInfo);

    // 6. Double-Guard: Scrub and normalize fallback response if model indicated lack of info
    if (!isGeneralRequest(question)) {
      const isUnsupported = 
        answerText.toLowerCase().includes("could not be found in the uploaded document") ||
        answerText.toLowerCase().includes("not found in the provided context") ||
        answerText.toLowerCase().includes("the context does not contain") ||
        answerText.toLowerCase().includes("not mentioned in the context") ||
        answerText.toLowerCase().includes("couldn't find enough relevant information") ||
        answerText === "";

      if (isUnsupported) {
        answerText = defaultFallbackAnswer;
      }
    }

    const sources = matchedChunks.map(chunk => ({
      chunkText: chunk.chunkText,
      chunkIndex: chunk.chunkIndex,
      startWord: chunk.startWord,
      endWord: chunk.endWord,
      pageNumber: chunk.pageNumber,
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
    console.error("Conversational LLM Gateway Error:", error);
    if (error.message && (error.message.includes("Authentication failed") || error.message.includes("Permission denied") || error.message.includes("Bad Request"))) {
      throw error;
    }
    throw new Error("The AI model is currently experiencing high demand. Please try again in a few moments.");
  }
};

module.exports = {
  answerDocumentQuestion,
  answerSessionQuestion,
};
