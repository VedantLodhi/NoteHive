const cosineSimilarity = require("compute-cosine-similarity");
const env = require("../config/env");

/**
 * Calculates cosine similarity between two vectors
 * @param {Array<Number>} vecA - First vector
 * @param {Array<Number>} vecB - Second vector
 * @returns {Number} Similarity score between -1 and 1
 */
const calculateSimilarity = (vecA, vecB) => {
  if (!vecA || !vecB || vecA.length === 0 || vecB.length === 0) return 0;
  if (vecA.length !== vecB.length) return 0;
  return cosineSimilarity(vecA, vecB);
};

/**
 * Ranks chunks based on cosine similarity with the query embedding
 * @param {Array<Number>} queryEmbedding - The embedding of the search query
 * @param {Array<Object>} embeddedChunks - The chunks retrieved from the database
 * @param {Number} threshold - Minimum similarity score to be included
 * @param {Number} limit - Maximum number of results to return
 * @returns {Array<Object>} Sorted array of top matching chunks with metadata
 */

const rankChunks = (queryEmbedding, embeddedChunks, threshold, limit) => {
  const finalThreshold = threshold !== undefined ? threshold : env.RAG_SIM_THRESHOLD;
  const finalLimit = limit !== undefined ? limit : env.RAG_TOP_K;

  if (!queryEmbedding || queryEmbedding.length === 0) return [];

  console.log(
    "Similarity scores:",
    embeddedChunks.map(chunk => ({
      score: calculateSimilarity(queryEmbedding, chunk.embedding),
      preview: chunk.chunkText?.slice(0, 60)
    }))
  );

  const rankedChunks = embeddedChunks
    .filter(chunk => chunk.embedding && chunk.embedding.length > 0)
    .map(chunk => {
      const score = calculateSimilarity(queryEmbedding, chunk.embedding);

      return {
        chunkText: chunk.chunkText,
        score,
        chunkIndex: chunk.chunkIndex,
        startWord: chunk.metadata?.startWord,
        endWord: chunk.metadata?.endWord,
        pageNumber: chunk.metadata?.pageNumber,
      };
    })
    .filter(result => result.score >= finalThreshold)
    .sort((a, b) => b.score - a.score);

  return rankedChunks.slice(0, finalLimit);
};

module.exports = {
  calculateSimilarity,
  rankChunks,
};
