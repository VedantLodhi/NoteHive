const crypto = require("crypto");

/**
 * Computes a deterministic SHA-256 fingerprint representing the complete embedding pipeline.
 */
const computeEmbeddingFingerprint = (config) => {
  const provider = (config.embeddingProvider || "ollama").toLowerCase().trim();
  const modelId = (config.embeddingModelId || config.embeddingModel || config.model || "").toLowerCase().trim();
  const modelVersion = (config.embeddingModelVersion || "v1").toLowerCase().trim();
  const dimension = Number(config.embeddingDimension || 768);
  const chunkSize = Number(config.chunkSize || 500);
  const chunkOverlap = Number(config.chunkOverlap || 100);
  const normalizationStrategy = (config.normalizationStrategy || "l2").toLowerCase().trim();
  const textPreprocessingVersion = (config.textPreprocessingVersion || "v1").toLowerCase().trim();
  
  const rawString = `${provider}:${modelId}:${modelVersion}:${dimension}:${chunkSize}:${chunkOverlap}:${normalizationStrategy}:${textPreprocessingVersion}`;
  
  return crypto.createHash("sha256").update(rawString).digest("hex");
};

module.exports = {
  computeEmbeddingFingerprint
};
