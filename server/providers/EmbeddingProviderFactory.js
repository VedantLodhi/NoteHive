/**
 * providers/EmbeddingProviderFactory.js
 * Retrieves active embedding provider singleton instance.
 */

const { getProvider } = require("./EmbeddingRegistry");

const getActiveProvider = () => {
  return getProvider("ollama");
};

module.exports = {
  getProvider: getActiveProvider,
};
