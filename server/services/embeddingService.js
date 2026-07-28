/**
 * services/embeddingService.js
 * Decoupled passthrough wrapper delegating vector queries to the active EmbeddingProvider.
 */

const EmbeddingProviderFactory = require("../providers/EmbeddingProviderFactory");

/**
 * Generates embeddings for an array of texts.
 * 
 * @param {Array<String>} texts - Array of chunk texts
 * @param {String} [modelName] - Optional model identifier (ignored, determined by active provider)
 * @returns {Promise<Array<Array<Number>>>} Array of embedding vectors
 */
const generateEmbeddings = async (texts, modelName) => {
  if (!texts || texts.length === 0) return [];
  const provider = EmbeddingProviderFactory.getProvider();
  return await provider.embed(texts);
};

module.exports = {
  generateEmbeddings,
};
