/**
 * providers/EmbeddingProvider.js
 * Abstract base class defining the contract for embedding provider plugins.
 */
class EmbeddingProvider {
  /**
   * Generates embedding vectors for a list of texts.
   * @param {Array<String>} texts - Texts to embed
   * @returns {Promise<Array<Array<Number>>>} Vector embeddings list (e.g. 768 dimensions)
   */
  async embed(texts) {
    throw new Error("embed() must be implemented by subclass.");
  }

  /**
   * Returns metadata info for the active model.
   * @returns {Promise<Object>} { provider, model, embeddingDimension }
   */
  async getModelInfo() {
    throw new Error("getModelInfo() must be implemented by subclass.");
  }

  /**
   * Returns provider name.
   */
  getProviderName() {
    throw new Error("getProviderName() must be implemented by subclass.");
  }
}

module.exports = EmbeddingProvider;
