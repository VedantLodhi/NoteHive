/**
 * providers/ProviderRegistry.js
 * In-memory registry storing configured LLM provider singletons (lazy loaded).
 */

const registry = {};

const registerProvider = (name, providerInstance) => {
  registry[name.toLowerCase()] = providerInstance;
};

const getProvider = (name = "ollama") => {
  const normalized = name.toLowerCase();
  if (!registry[normalized]) {
    if (normalized === "ollama") {
      const OllamaProvider = require("./OllamaProvider");
      registry[normalized] = new OllamaProvider();
    } else if (normalized === "openai" || normalized === "openrouter") {
      const OpenAIProvider = require("./OpenAIProvider");
      registry[normalized] = new OpenAIProvider();
    } else {
      throw new Error(`LLM Provider '${name}' is not registered in the factory registry.`);
    }
  }
  return registry[normalized];
};

module.exports = {
  registerProvider,
  getProvider,
};
