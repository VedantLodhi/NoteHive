const cosineSimilarity = require("compute-cosine-similarity");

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
const rankChunks = (queryEmbedding, embeddedChunks, threshold = 0.65, limit = 5) => {
  if (!queryEmbedding || queryEmbedding.length === 0) return [];

  const rankedChunks = embeddedChunks
    .filter(chunk => chunk.embedding && chunk.embedding.length > 0) // Skip empty embeddings
    .map(chunk => {
      const score = calculateSimilarity(queryEmbedding, chunk.embedding);
      return {
        chunkText: chunk.chunkText,
        score: score,
        chunkIndex: chunk.chunkIndex,
        startWord: chunk.metadata?.startWord,
        endWord: chunk.metadata?.endWord,
      };
    })
    .filter(result => result.score >= threshold) // Apply minimum threshold
    .sort((a, b) => b.score - a.score); // Sort descending (highest first)

  return rankedChunks.slice(0, limit); // Return top results
};

module.exports = {
  calculateSimilarity,
  rankChunks,
};
