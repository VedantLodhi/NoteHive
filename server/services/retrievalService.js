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

const mergeOverlappingText = (textA, textB) => {
  const cleanA = textA.trim();
  const cleanB = textB.trim();
  
  const maxOverlap = Math.min(cleanA.length, cleanB.length);
  for (let len = maxOverlap; len > 0; len--) {
    const suffix = cleanA.slice(-len);
    const prefix = cleanB.slice(0, len);
    if (suffix === prefix) {
      return cleanA + cleanB.slice(len);
    }
  }
  return cleanA + "\n\n" + cleanB;
};

const rankChunks = (queryEmbedding, embeddedChunks, threshold, limit) => {
  const finalThreshold = threshold !== undefined ? threshold : env.RAG_SIM_THRESHOLD;
  const finalLimit = limit !== undefined ? limit : env.RAG_TOP_K;

  if (!queryEmbedding || queryEmbedding.length === 0) return [];

  // 1. Calculate similarity and scores
  const results = embeddedChunks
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

  // 2. Remove duplicate content chunks
  const seenTexts = new Set();
  const uniqueResults = [];
  for (const r of results) {
    const normalized = r.chunkText.trim().toLowerCase();
    if (!seenTexts.has(normalized)) {
      seenTexts.add(normalized);
      uniqueResults.push(r);
    }
  }

  // 3. Pull a candidate pool of twice the final limit
  const candidatePool = uniqueResults.slice(0, finalLimit * 2);

  // 4. Merge overlapping consecutive chunks
  const sortedCandidates = [...candidatePool].sort((a, b) => a.chunkIndex - b.chunkIndex);
  const mergedResults = [];

  for (const item of sortedCandidates) {
    if (mergedResults.length === 0) {
      mergedResults.push({ ...item });
      continue;
    }

    const lastMerged = mergedResults[mergedResults.length - 1];

    if (item.chunkIndex === lastMerged.chunkIndex + 1) {
      lastMerged.chunkText = mergeOverlappingText(lastMerged.chunkText, item.chunkText);
      lastMerged.score = Math.max(lastMerged.score, item.score);
      lastMerged.endWord = item.endWord;
      if (lastMerged.pageNumber !== item.pageNumber && item.pageNumber !== undefined) {
        lastMerged.pageNumber = lastMerged.pageNumber
          ? `${lastMerged.pageNumber}-${item.pageNumber}`
          : item.pageNumber;
      }
      lastMerged.chunkIndex = item.chunkIndex;
    } else {
      mergedResults.push({ ...item });
    }
  }

  // 5. Re-sort by score and respect final limit
  mergedResults.sort((a, b) => b.score - a.score);
  return mergedResults.slice(0, finalLimit);
};

module.exports = {
  calculateSimilarity,
  rankChunks,
};
