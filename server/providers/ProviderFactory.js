/**
 * providers/ProviderFactory.js
 * Retrieves singleton provider instances dynamically based on config context.
 */

const { getProvider } = require("./ProviderRegistry");
const env = require("../config/env");

const getActiveProvider = () => {
  const provider = env.LLM_PROVIDER || "ollama";
  return getProvider(provider);
};

module.exports = {
  getProvider: getActiveProvider,
};
