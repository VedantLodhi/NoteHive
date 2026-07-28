/**
 * providers/EmbeddingRegistry.js
 * In-memory registry storing configured LLM embedding provider singletons (lazy loaded).
 */

const registry = {};

const registerProvider = (name, providerInstance) => {
  registry[name.toLowerCase()] = providerInstance;
};

const getProvider = (name = "ollama") => {
  const normalized = name.toLowerCase();
  if (!registry[normalized]) {
    if (normalized === "ollama") {
      const OllamaEmbeddingProvider = require("./OllamaEmbeddingProvider");
      registry[normalized] = new OllamaEmbeddingProvider();
    } else {
      throw new Error(`LLM Embedding Provider '${name}' is not registered in the factory registry.`);
    }
  }
  return registry[normalized];
};

module.exports = {
  registerProvider,
  getProvider,
};
