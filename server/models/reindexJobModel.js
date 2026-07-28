const mongoose = require("mongoose");

const reindexJobSchema = new mongoose.Schema(
  {
    jobId: { type: String, required: true, unique: true },
    status: { 
      type: String, 
      enum: ["pending", "running", "completed", "failed"], 
      default: "pending" 
    },
    documentIds: { type: [mongoose.Schema.Types.ObjectId], ref: "Document", default: [] },
    processedDocuments: { type: Number, default: 0 },
    totalDocuments: { type: Number, default: 0 },
    failureReason: { type: String, default: null },
    startedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model("ReindexJob", reindexJobSchema);
