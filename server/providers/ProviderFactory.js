/**
 * providers/ProviderFactory.js
 * Retrieves singleton provider instances dynamically based on config context.
 */

const { getProvider } = require("./ProviderRegistry");

const getActiveProvider = () => {
  return getProvider("ollama");
};

module.exports = {
  getProvider: getActiveProvider,
};
