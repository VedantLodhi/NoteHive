const mongoose = require("mongoose");

const chunkSchema = new mongoose.Schema(
  {
    documentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Document",
      required: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    chunkText: {
      type: String,
      required: true,
    },
    chunkIndex: {
      type: Number,
      required: true,
    },
    wordCount: {
      type: Number,
      required: true,
    },
    metadata: {
      pageNumber: {
        type: Number,
        default: null, // Keep nullable as requested
      },
      sourceDocument: {
        type: String,
      },
      startWord: {
        type: Number,
        required: true,
      },
      endWord: {
        type: Number,
        required: true,
      },
    },
    embedding: {
      type: [Number],
      default: [],
    },
    embeddingStatus: {
      type: String,
      enum: ["pending", "processing", "completed", "failed"],
      default: "pending",
    },
    embeddingCreatedAt: {
      type: Date,
    },
    embeddingDimension: {
      type: Number,
      default: 0,
    },
    embeddingModel: {
      type: String,
      default: "text-embedding-004",
    },
    embeddingProvider: {
      type: String,
      default: "Ollama",
    },
    embeddingModelVersion: {
      type: String,
      default: "v1",
    },
    embeddingFingerprint: {
      type: String,
      default: "",
    },
  },
  { timestamps: true }
);

// Indexes for RAG performance and fast retrieval
chunkSchema.index({ documentId: 1, chunkIndex: 1 });
chunkSchema.index({ userId: 1 });
chunkSchema.index({ documentId: 1 });
chunkSchema.index({ embeddingStatus: 1 });

module.exports = mongoose.model("Chunk", chunkSchema);
