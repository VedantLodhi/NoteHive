const Chunk = require("../models/chunkModel");

/**
 * Fetches chunks that need embeddings for a specific document
 * @param {String} documentId - The document ID
 * @returns {Promise<Array>} Array of chunk objects
 */
const getPendingChunks = async (documentId) => {
  return await Chunk.find({
    documentId,
    embeddingStatus: { $in: ["pending", "failed"] }
  }).sort({ chunkIndex: 1 });
};

/**
 * Updates the embedding status of specific chunks
 * @param {Array<String>} chunkIds - Array of chunk ObjectIds
 * @param {String} status - The new status (e.g. 'processing', 'failed')
 */
const updateChunksStatus = async (chunkIds, status) => {
  if (!chunkIds || chunkIds.length === 0) return;
  
  await Chunk.updateMany(
    { _id: { $in: chunkIds } },
    { $set: { embeddingStatus: status } }
  );
};

/**
 * Saves embeddings to the database using bulkWrite for efficiency
 * @param {Array} chunksWithEmbeddings - Array of objects with _id and embedding array
 * @param {String} modelName - The model used for generation
 */
const saveEmbeddings = async (chunksWithEmbeddings, modelName) => {
  if (!chunksWithEmbeddings || chunksWithEmbeddings.length === 0) return;

  const bulkOps = chunksWithEmbeddings.map((chunk) => ({
    updateOne: {
      filter: { _id: chunk._id },
      update: {
        $set: {
          embedding: chunk.embedding,
          embeddingDimension: chunk.embedding.length,
          embeddingModel: modelName,
          embeddingStatus: "completed",
          embeddingCreatedAt: new Date(),
        }
      }
    }
  }));
  
  await Chunk.bulkWrite(bulkOps);
};

module.exports = {
  getPendingChunks,
  updateChunksStatus,
  saveEmbeddings,
};
