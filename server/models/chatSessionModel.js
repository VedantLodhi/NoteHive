const mongoose = require("mongoose");

const chatSessionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    documentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Document",
      required: true,
    },
    title: {
      type: String,
      required: true,
      default: "New Conversation",
    },
    lastMessage: {
      type: String,
      default: "",
    },
  },
  { timestamps: true }
);

// Optimize performance when looking up sessions by user and document
chatSessionSchema.index({ userId: 1, documentId: 1 });
chatSessionSchema.index({ documentId: 1 });

module.exports = mongoose.model("ChatSession", chatSessionSchema);
