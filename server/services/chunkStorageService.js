const Chunk = require("../models/chunkModel");

/**
 * Checks if chunks already exist for a document to prevent duplicates
 * @param {String} documentId - The document ID
 * @returns {Promise<Boolean>}
 */
const hasChunks = async (documentId) => {
  const existingChunk = await Chunk.exists({ documentId });
  return !!existingChunk;
};

/**
 * Bulk inserts chunks into the database efficiently
 * @param {Array} chunks - Array of chunk objects
 * @returns {Promise<Array>} The inserted chunks
 */
const bulkInsertChunks = async (chunks) => {
  if (!chunks || chunks.length === 0) return [];
  return await Chunk.insertMany(chunks);
};

/**
 * Retrieves all chunks for a specific document
 * @param {String} documentId - The document ID
 * @returns {Promise<Array>} List of chunks sorted by index
 */
const getChunksByDocument = async (documentId) => {
  return await Chunk.find({ documentId }).sort({ chunkIndex: 1 });
};

module.exports = {
  hasChunks,
  bulkInsertChunks,
  getChunksByDocument,
};
