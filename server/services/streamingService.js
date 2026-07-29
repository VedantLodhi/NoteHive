/**
 * services/streamingService.js
 * Implements real-time token streaming using Server-Sent Events (SSE).
 * Coordinates RAG context retrieval, Ollama streaming APIs, and final DB persistence.
 */

const { performance } = require("perf_hooks");
const env = require("../config/env");
const searchService = require("./searchService");
const promptService = require("./promptService");
const ChatSession = require("../models/chatSessionModel");
const memoryService = require("./memoryService");
const conversationService = require("./conversationService");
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
 * Resilient stream content generation wrapper with retries, backoff, timeout, and model fallback.
 */
const resilientGenerateContentStream = async (systemInstruction, prompt, generationConfig, debugInfo = {}) => {
  const provider = ProviderFactory.getProvider();
  const models = env.ACTIVE_MODELS;
  const maxAttempts = env.LLM_MAX_RETRIES;
  const backoffDelays = env.LLM_BACKOFF_DELAYS;
  const timeoutMs = env.LLM_TIMEOUT_MS;

  let lastError = null;
  const attemptsLog = [];
  const startLLMTime = performance.now();
  let successModel = null;
  let finalResult = null;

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
          provider.generateStream(modelName, systemInstruction, prompt, generationConfig, debugInfo.signal),
          new Promise((_, reject) =>
            setTimeout(() => {
              provider.recordTimeout();
              reject(new Error("Timeout"));
            }, timeoutMs)
          )
        ]);

        finalResult = result;
        successModel = modelName;
        break; // Break the attempts loop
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

        console.warn(`Resilient stream [${provider.getProviderName()}]: Model ${modelName} attempt ${attempt} failed with status ${classification.status}: ${error.message || error}`);

        if (classification.isRetryable) {
          provider.recordRetry();
        } else {
          provider.recordFailure();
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

  if (successModel && finalResult) {
    return {
      result: finalResult,
      finalModel: successModel,
      attemptsLog,
      startLLMTime
    };
  }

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
 * Orchestrates a stateful conversational RAG flow and streams the response
 * incrementally to the client using Server-Sent Events (SSE).
 * 
 * @param {Object} res - Express response object
 * @param {String} sessionId - Active chat session ID
 * @param {String} question - User's latest follow-up question
 */
const streamRAGResponse = async (res, sessionId, question, signal) => {
  if (!sessionId) throw new Error("Session ID is required for streaming RAG flow.");
  if (!question || question.trim() === "") throw new Error("Question query cannot be empty.");

  const startTime = performance.now();
  const requestReceivedDate = new Date();
  const pad = (n, m = 2) => String(n).padStart(m, "0");
  const formattedReceivedTime = `${pad(requestReceivedDate.getHours())}:${pad(requestReceivedDate.getMinutes())}:${pad(requestReceivedDate.getSeconds())}.${pad(requestReceivedDate.getMilliseconds(), 3)}`;

  const requestId = generateRequestId();

  console.log(`[BE-STREAM-SERVICE] Starting streamRAGResponse for request ${requestId}, session: ${sessionId}`);

  // 1. Fetch chat session & conversation memory (measure load time)
  const conversationLoadStart = performance.now();
  const session = await ChatSession.findById(sessionId);
  if (!session) {
    console.error(`[BE-STREAM-SERVICE] Chat session not found: ${sessionId}`);
    throw new Error("Chat session not found.");
  }
  const documentId = session.documentId;
  console.log(`[BE-STREAM-SERVICE] Found session. Document ID is: ${documentId}`);

  // 2. Fetch sliding memory (last 6 messages / 3 cycles)
  const history = await memoryService.getRecentHistory(sessionId, 6);
  const memoryContext = memoryService.buildMemoryContext(history);
  const conversationLoadTime = performance.now() - conversationLoadStart;
  console.log(`[BE-STREAM-SERVICE] History retrieval returned ${history?.length || 0} messages.`);

  const lowerQuestion = question.toLowerCase();
  const isSummaryQuery =
    lowerQuestion.includes("summary") ||
    lowerQuestion.includes("summarize") ||
    lowerQuestion.includes("overview") ||
    lowerQuestion.includes("main topics") ||
    lowerQuestion.includes("key points") ||
    lowerQuestion.includes("explain this pdf") ||
    lowerQuestion.includes("what is this document about");

  console.log(`[BE-STREAM-SERVICE] Summary mode resolved: ${isSummaryQuery}`);

  let matchedChunks = [];
  let promptData;
  const defaultFallbackAnswer = "I couldn't find enough relevant information in the uploaded documents.";
  let retrievalTime = 0;
  let embedTime = 0;
  let vectorSearchTime = 0;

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
    vectorSearchTime = retrievalTime;
    embedTime = 0;

    console.log(`[BE-STREAM-SERVICE] Summary retrieval returned ${allChunks?.length || 0} chunks in ${retrievalTime}ms`);

    if (!allChunks || allChunks.length === 0) {
      console.warn("[BE-STREAM-SERVICE] Summary chunks are empty. Writing fallback response.");
      await conversationService.saveMessage(sessionId, "user", question);
      await conversationService.saveMessage(sessionId, "assistant", defaultFallbackAnswer);

      res.write(`data: ${JSON.stringify({ type: "metadata", sources: [], similarityScores: [] })}\n\n`);
      res.write(`data: ${JSON.stringify({ type: "token", text: defaultFallbackAnswer })}\n\n`);
      res.write("data: [DONE]\n\n");
      res.end();
      return;
    }

    const promptConstructionStart = performance.now();
    const fullContext = allChunks.map(c => c.chunkText).join("\n\n");
    promptData = promptService.buildSummaryPrompt(question, fullContext);
    const promptConstructionLatency = performance.now() - promptConstructionStart;

    matchedChunks = allChunks.map(chunk => ({
      chunkText: chunk.chunkText,
      chunkIndex: chunk.chunkIndex,
      score: 1.0,
      startWord: chunk.metadata?.startWord,
      endWord: chunk.metadata?.endWord,
      pageNumber: chunk.metadata?.pageNumber,
    }));
    matchedChunks.promptConstructionLatency = promptConstructionLatency;
  } else {
    // Search query enrichment for follow-up pronoun resolution
    let searchQuery = question;
    if (history && history.length > 0) {
      const lastUserMsg = [...history].reverse().find(msg => msg.role === "user");
      if (lastUserMsg) {
        searchQuery = `${lastUserMsg.content} ${question}`;
      }
    }
    console.log(`[BE-STREAM-SERVICE] Enriched search query is: "${searchQuery}"`);

    // 3. Extract semantic chunks (measure retrieval and embedding search times)
    const retrievalStart = performance.now();
    matchedChunks = await searchService.searchDocument(documentId, searchQuery);
    retrievalTime = performance.now() - retrievalStart;
    embedTime = matchedChunks.embedTime || 0;
    vectorSearchTime = Math.max(0, retrievalTime - embedTime);

    console.log(`[BE-STREAM-SERVICE] Search document returned ${matchedChunks?.length || 0} matched chunks (retrieval time: ${retrievalTime}ms, embed time: ${embedTime}ms)`);

    if (!matchedChunks || matchedChunks.length === 0) {
      if (!isGeneralRequest(question)) {
        console.warn("[BE-STREAM-SERVICE] No chunks matched above threshold. Sending fallback response.");
        await conversationService.saveMessage(sessionId, "user", question);
        await conversationService.saveMessage(sessionId, "assistant", defaultFallbackAnswer);

        res.write(`data: ${JSON.stringify({ type: "metadata", sources: [], similarityScores: [] })}\n\n`);
        res.write(`data: ${JSON.stringify({ type: "token", text: defaultFallbackAnswer })}\n\n`);
        res.write("data: [DONE]\n\n");
        res.end();
        return;
      }
    }

    const promptConstructionStart = performance.now();
    promptData = promptService.buildConversationalContextPrompt(question, matchedChunks, memoryContext);
    const promptConstructionLatency = performance.now() - promptConstructionStart;
    matchedChunks.promptConstructionLatency = promptConstructionLatency;
  }

  // 4. Build system instructions and conversational prompt
  const { systemInstruction, prompt } = promptData;
  const promptConstructionLatency = matchedChunks.promptConstructionLatency || 0;
  const promptSizeTokens = Math.ceil(((prompt?.length || 0) + (systemInstruction?.length || 0)) / 4.1);

  const sources = matchedChunks.map(chunk => ({
    chunkText: chunk.chunkText,
    chunkIndex: chunk.chunkIndex,
    startWord: chunk.startWord,
    endWord: chunk.endWord,
    pageNumber: chunk.pageNumber,
  }));
  const similarityScores = matchedChunks.map(chunk => chunk.score);

  console.log(`[BE-STREAM-SERVICE] Emitting initial metadata with ${sources.length} sources and scores.`);

  // 5. Emit initial metadata payload (sources and scores) so frontend can render references immediately
  res.write(`data: ${JSON.stringify({ type: "metadata", sources, similarityScores })}\n\n`);

  try {
    // 6. Initialize model and start generator stream using resilient helper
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

    console.log("[BE-STREAM-SERVICE] Submitting streaming config to resilientGenerateContentStream:", generationConfig);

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
      signal // Pass AbortSignal to resilient handler
    };

    console.log("[BE-STREAM-SERVICE] Calling resilientGenerateContentStream...");
    console.log("[BE-STREAM-SERVICE] Ollama Request: Sent");
    const { result, finalModel, attemptsLog, startLLMTime } = await resilientGenerateContentStream(systemInstruction, prompt, generationConfig, debugInfo);
    
    console.log(`[BE-STREAM-SERVICE] Resilient generator responded with model ${finalModel}. Beginning token stream consume.`);
    let fullAnswer = "";
    let firstTokenTime = null;
    let outputTokensCount = 0;

    try {
      // 7. Loop through stream tokens and write to SSE
      for await (const chunkText of result.stream) {
        if (firstTokenTime === null) {
          firstTokenTime = performance.now();
        }
        fullAnswer += chunkText;
        outputTokensCount++;
        console.log(`[BE-STREAM-SERVICE] SSE TOKEN: "${chunkText}"`);
        res.write(`data: ${JSON.stringify({ type: "token", text: chunkText })}\n\n`);
      }
    } catch (err) {
      if (err.name === "AbortError" || (signal && signal.aborted)) {
        console.log("[BE-STREAM-SERVICE] Stream generation aborted by client connection close. Preserving partial response.");
      } else {
        throw err;
      }
    }

    console.log(`[BE-STREAM-SERVICE] Completed stream consumption. Received answer length: ${fullAnswer.length}`);

    // 8. Double-Guard: Scrub and normalize fallback response if model indicated lack of info
    if (!isGeneralRequest(question) && !(signal && signal.aborted)) {
      const isUnsupported = 
        fullAnswer.toLowerCase().includes("could not be found in the uploaded document") ||
        fullAnswer.toLowerCase().includes("not found in the provided context") ||
        fullAnswer.toLowerCase().includes("the context does not contain") ||
        fullAnswer.toLowerCase().includes("not mentioned in the context") ||
        fullAnswer.toLowerCase().includes("couldn't find enough relevant information") ||
        fullAnswer === "";

      if (isUnsupported) {
        console.warn("[BE-STREAM-SERVICE] Answer indicates lack of context. Normalizing to default fallback answer.");
        fullAnswer = defaultFallbackAnswer;
      }
    }

    // 9. Persist consolidated dialogue turns to database (even if partial)
    console.log("[BE-STREAM-SERVICE] Persisting user message & assistant reply to DB...");
    await conversationService.saveMessage(sessionId, "user", question);
    await conversationService.saveMessage(sessionId, "assistant", fullAnswer, sources, similarityScores);
    console.log("[BE-STREAM-SERVICE] Messages persisted successfully.");

    // 10. Finalize stream
    if (res.writable && !res.writableEnded) {
      console.log("[BE-STREAM-SERVICE] Writing [DONE] token and closing stream.");
      res.write("data: [DONE]\n\n");
      res.end();
    }

    // 11. High Precision Latency Dashboard Logging
    const endLLMTime = performance.now();
    const firstTokenLatency = firstTokenTime ? (firstTokenTime - startTime) / 1000 : (endLLMTime - startTime) / 1000;
    const streamingDuration = firstTokenTime ? (endLLMTime - firstTokenTime) / 1000 : 0;
    const totalResponseTime = (endLLMTime - startTime) / 1000;
    const usageMetadata = result.getUsage ? result.getUsage() : null;

    console.log("\n==================================================");
    console.log("RAG LATENCY REPORT");
    console.log("==================================================");
    console.log(`Request Received:      ${formattedReceivedTime}`);
    console.log(`Conversation Load:     ${conversationLoadTime.toFixed(0)} ms`);
    console.log(`Vector Search:         ${vectorSearchTime.toFixed(0)} ms`);
    console.log(`Retrieved Chunks:      ${matchedChunks.length}`);
    console.log(`Prompt Construction:   ${promptConstructionLatency.toFixed(0)} ms`);
    console.log(`Prompt Size:           ${promptSizeTokens} tokens`);
    console.log("Ollama Request:        Sent");
    console.log(`First Token:           ${firstTokenLatency.toFixed(2)} sec`);
    console.log(`Streaming:             ${streamingDuration.toFixed(2)} sec`);
    console.log(`Output Tokens:         ${outputTokensCount}`);
    console.log(`Total Response:        ${totalResponseTime.toFixed(2)} sec`);
    console.log("==================================================\n");

    logRagDebug({
      requestId,
      query: question,
      chunkCount: matchedChunks.length,
      avgScore,
      promptLength: prompt.length,
      retrievalTime,
      embedTime,
      llmResponseTime: endLLMTime - startLLMTime,
      totalTime: endLLMTime - startTime,
      finalModel,
      attemptsLog,
      usageMetadata
    });

  } catch (error) {
    console.error("========================================\n[BE-STREAM-SERVICE] CONVERSATIONAL RAG ERROR OCCURRED");
    console.error("Original Exception:", error);
    console.error("Stack Trace:", error.stack);
    console.error("========================================");
    
    let friendlyMessage = error.message || String(error);

    const errStr = friendlyMessage.toLowerCase();
    if (errStr.includes("timeout") || errStr.includes("etimedout")) {
      friendlyMessage = "The connection to the local AI model timed out. This often happens if the model is loading for the first time. Please try again in a few moments.";
    } else if (
      errStr.includes("404") ||
      errStr.includes("not found") ||
      errStr.includes("not_found") ||
      errStr.includes("does not exist")
    ) {
      friendlyMessage = "The configured AI model was not found on the local Ollama server. Please run 'ollama pull <model_name>' to install it.";
    } else if (
      errStr.includes("econnrefused") ||
      errStr.includes("connect econnrefused") ||
      errStr.includes("fetch failed")
    ) {
      friendlyMessage = "Failed to connect to the local Ollama server. Please verify that the Ollama service is running on your machine.";
    }

    if (res.writable && !res.writableEnded) {
      res.write(`data: ${JSON.stringify({ type: "error", message: friendlyMessage })}\n\n`);
      res.end();
    }
  }
};

module.exports = {
  streamRAGResponse,
};
