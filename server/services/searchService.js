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
  // 1. Generate query embedding
  const queryEmbeddings = await embeddingService.generateEmbeddings([query]);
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
    return [];
  }

  // 3. Rank chunks
  const topResults = retrievalService.rankChunks(queryEmbedding, chunks);

  return topResults;
};

module.exports = {
  searchDocument,
};
