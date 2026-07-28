const { performance } = require("perf_hooks");
const Chunk = require("../models/chunkModel");
const embeddingService = require("./embeddingService");
const retrievalService = require("./retrievalService");

/**
 * Orchestrates the search pipeline for a given document and query
 * @param {String} documentId - The document to search within
 * @param {String} query - The user's search query
 * @returns {Promise<Array<Object>>} Top matching chunks
 */
const searchDocument = async (documentId, query) => {
  if (process.env.EMBEDDING_INCOMPATIBLE === "true") {
    console.warn("[SEARCH SERVICE] Blocked semantic search due to incompatible database vector dimensions.");
    const emptyResult = [];
    emptyResult.embedTime = 0;
    return emptyResult;
  }

  // Verify document vector compatibility by checking the chunk fingerprint
  const chunkSample = await Chunk.findOne({ documentId, embeddingStatus: "completed" }).lean();
  if (chunkSample && chunkSample.embeddingFingerprint) {
    const reindexManager = require("./reindexManager");
    const currentConfig = await reindexManager.getWorkspaceEmbeddingInfo();
    if (chunkSample.embeddingFingerprint !== currentConfig.fingerprint) {
      console.warn(`[SEARCH SERVICE] Blocked semantic search for document ${documentId} because its vector fingerprint (${chunkSample.embeddingFingerprint}) is outdated compared to active workspace config (${currentConfig.fingerprint}).`);
      const emptyResult = [];
      emptyResult.embedTime = 0;
      return emptyResult;
    }
  }

  // 1. Generate query embedding
  const embedStart = performance.now();
  const queryEmbeddings = await embeddingService.generateEmbeddings([query]);
  const embedTime = performance.now() - embedStart;

  if (!queryEmbeddings || queryEmbeddings.length === 0) {
    throw new Error("Failed to generate embedding for query");
  }
  const queryEmbedding = queryEmbeddings[0];

  // 2. Fetch completed chunks for this document
  const chunks = await Chunk.find({
    documentId,
    embeddingStatus: "completed",
  }).lean(); // Use lean() for performance since we don't need Mongoose documents

  if (!chunks || chunks.length === 0) {
    const emptyResult = [];
    emptyResult.embedTime = embedTime;
    return emptyResult;
  }

  // 3. Rank chunks
  const topResults = retrievalService.rankChunks(queryEmbedding, chunks);
  topResults.embedTime = embedTime;

  return topResults;
};

module.exports = {
  searchDocument,
};
