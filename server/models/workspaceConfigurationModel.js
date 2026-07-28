const mongoose = require("mongoose");

const workspaceConfigurationSchema = new mongoose.Schema(
  {
    llmProvider: { type: String, required: true },
    embeddingProvider: { type: String, required: true },
    embeddingModel: { type: String, required: true },
    embeddingVersion: { type: String, required: true, default: "v1" },
    embeddingDimension: { type: Number, required: true },
    workspaceFingerprint: { type: String, required: true },
    chunkSize: { type: Number, required: true, default: 500 },
    chunkOverlap: { type: Number, required: true, default: 100 },
    normalizationStrategy: { type: String, required: true, default: "l2" },
    lastIndexedTime: { type: Date, default: null },
    metadata: {
      type: Map,
      of: mongoose.Schema.Types.Mixed,
      default: {}
    }
  },
  { timestamps: true, strict: false }
);

module.exports = mongoose.model("WorkspaceConfiguration", workspaceConfigurationSchema);
