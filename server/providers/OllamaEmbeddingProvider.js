const EmbeddingProvider = require("./EmbeddingProvider");
const env = require("../config/env");

class OllamaEmbeddingProvider extends EmbeddingProvider {
  constructor() {
    super();
    this.baseUrl = env.OLLAMA_BASE_URL || "http://localhost:11434";
    this.modelName = process.env.OLLAMA_EMBEDDING_MODEL || "nomic-embed-text";
  }

  getProviderName() {
    return "Ollama";
  }

  async getModelInfo() {
    try {
      const sample = await this.embed(["Verify dimension"]);
      if (sample && sample[0]) {
        return {
          provider: this.getProviderName(),
          model: this.modelName,
          embeddingDimension: sample[0].length
        };
      }
    } catch (err) {
      // ignore
    }

    let dim = 768;
    const lower = this.modelName.toLowerCase();
    if (lower.includes("minilm")) dim = 384;
    else if (lower.includes("bge-large")) dim = 1024;
    else if (lower.includes("mxbai")) dim = 1024;
    else if (lower.includes("gemma")) dim = 2048;

    return {
      provider: this.getProviderName(),
      model: this.modelName,
      embeddingDimension: dim
    };
  }

  async embed(texts) {
    if (!texts || texts.length === 0) return [];
    try {
      const response = await fetch(`${this.baseUrl}/api/embed`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: this.modelName,
          input: texts
        })
      });

      if (response.ok) {
        const data = await response.json();
        if (data.embeddings && data.embeddings.length > 0) {
          return data.embeddings;
        }
      }
    } catch (err) {
      // ignore
    }

    const embeddings = [];
    for (const text of texts) {
      const response = await fetch(`${this.baseUrl}/api/embeddings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: this.modelName,
          prompt: text
        })
      });

      if (!response.ok) {
        throw new Error(`Ollama embedding call error ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();
      if (!data.embedding) {
        throw new Error("Ollama embedding call returned empty vector.");
      }
      embeddings.push(data.embedding);
    }

    return embeddings;
  }
}

module.exports = OllamaEmbeddingProvider;
