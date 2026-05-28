const mongoose = require("mongoose");

const chatMessageSchema = new mongoose.Schema(
  {
    sessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ChatSession",
      required: true,
    },
    role: {
      type: String,
      enum: ["user", "assistant"],
      required: true,
    },
    content: {
      type: String,
      required: true,
    },
    sources: [
      {
        chunkText: {
          type: String,
          required: true,
        },
        chunkIndex: {
          type: Number,
          required: true,
        },
        startWord: {
          type: Number,
        },
        endWord: {
          type: Number,
        },
      },
    ],
    similarityScores: {
      type: [Number],
      default: [],
    },
  },
  { timestamps: true }
);

// Indexes for fast history retrievals
chatMessageSchema.index({ sessionId: 1, createdAt: 1 });

module.exports = mongoose.model("ChatMessage", chatMessageSchema);
