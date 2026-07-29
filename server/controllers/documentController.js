const asyncHandler = require("../utils/asyncHandler");
const { extractTextFromFile } = require("../services/uploadService");
const documentService = require("../services/documentService");
const chunkService = require("../services/chunkService");
const chunkStorageService = require("../services/chunkStorageService");
const embeddingService = require("../services/embeddingService");
const embeddingStorageService = require("../services/embeddingStorageService");
const searchService = require("../services/searchService");
const ragService = require("../services/ragService");
const Document = require("../models/documentModel");

/**
 * @desc    Upload document, extract text, and save metadata
 * @route   POST /api/upload
 * @access  Private
 */
const uploadDocument = asyncHandler(async (req, res) => {
  if (!req.file) {
    res.status(400);
    throw new Error("No file uploaded");
  }

  // Ensure userId is available (assumes auth middleware sets req.user)
  const userId =
    req.user?._id ||
    req.user?.id ||
    req.body.userId ||
    req.query.userId;
  if (!userId) {
    res.status(401);
    throw new Error("User not authenticated or userId not provided");
  }

  // 1. Extract text and metadata with parsing latency tracking
  const parsingStart = performance.now();
  const { extractedText, pageCount } = await extractTextFromFile(req.file);
  const parsingTime = performance.now() - parsingStart;

  const fileUrl = `${req.protocol}://${req.get("host")}/uploads/${req.file.filename}`;

  // 2. Prepare document data (initial state is processing/parsing)
  const docData = {
    title: req.file.originalname,
    originalFileName: req.file.originalname,
    fileUrl,
    fileType: req.file.mimetype,
    extractedText,
    pageCount,
    userId,
    status: "processing",
    processingStage: "parsing",
  };

  // 3. Save initial metadata to database
  const savedDocument = await documentService.createDocument(docData);

  // 4. Trigger background automated ingestion pipeline
  (async () => {
    const documentId = savedDocument._id;
    try {
      console.log(`[INGESTION] Automatically starting chunking for document ${documentId}`);
      savedDocument.processingStage = "chunking";
      await savedDocument.save();

      const chunkingStart = performance.now();
      const chunks = chunkService.generateChunks(
        extractedText,
        documentId,
        userId,
        savedDocument.originalFileName
      );
      await chunkStorageService.bulkInsertChunks(chunks);
      const chunkingTime = performance.now() - chunkingStart;

      savedDocument.chunkCount = chunks.length;
      savedDocument.processingStage = "embedding";
      await savedDocument.save();

      console.log(`[INGESTION] Automatically starting embedding for document ${documentId}`);
      const embeddingStart = performance.now();
      const pendingChunks = await embeddingStorageService.getPendingChunks(documentId);
      const chunkIds = pendingChunks.map(c => c._id);
      await embeddingStorageService.updateChunksStatus(chunkIds, "processing");

      const chunkTexts = pendingChunks.map(c => c.chunkText);
      const EmbeddingProviderFactory = require("../providers/EmbeddingProviderFactory");
      const activeEmbeddingProvider = EmbeddingProviderFactory.getProvider();
      const modelInfo = await activeEmbeddingProvider.getModelInfo();
      const modelName = modelInfo.model;
      const providerName = modelInfo.provider;

      const embeddingsArray = await embeddingService.generateEmbeddings(chunkTexts, modelName);

      const chunksWithEmbeddings = pendingChunks.map((chunk, index) => ({
        _id: chunk._id,
        embedding: embeddingsArray[index],
      }));
      const embeddingTime = performance.now() - embeddingStart;

      savedDocument.processingStage = "indexing";
      await savedDocument.save();

      console.log(`[INGESTION] Automatically starting indexing for document ${documentId}`);
      const indexingStart = performance.now();
      await embeddingStorageService.saveEmbeddings(chunksWithEmbeddings, modelName, providerName);
      const indexingTime = performance.now() - indexingStart;

      savedDocument.status = "processed";
      savedDocument.processingStage = "embedded";
      await savedDocument.save();

      console.log(`[INGESTION] Automated ingestion successfully completed for document ${documentId}`);
      const { logActivity } = require("../utils/activityLogger");
      await logActivity(
        userId,
        "knowledge_source_added",
        "Knowledge Source Added",
        `Successfully uploaded, parsed, chunked and vectorized ${savedDocument.originalFileName || savedDocument.title}`,
        { documentId }
      );

      // Print structured latency logs for ingestion
      console.log("\n====================================");
      console.log("AUTOMATED INGESTION LATENCY REPORT");
      console.log("====================================");
      console.log(`Document ID: ${documentId}`);
      console.log(`File Name: ${savedDocument.originalFileName}`);
      console.log(`Chunks Created: ${chunks.length}`);
      console.log(`Parsing Time: ${parsingTime.toFixed(2)} ms`);
      console.log(`Chunking Time: ${chunkingTime.toFixed(2)} ms`);
      console.log(`Embedding Time: ${embeddingTime.toFixed(2)} ms`);
      console.log(`Indexing Time: ${indexingTime.toFixed(2)} ms`);
      console.log(`Total Ingestion Time: ${(parsingTime + chunkingTime + embeddingTime + indexingTime).toFixed(2)} ms`);
      console.log("====================================\n");

    } catch (err) {
      console.error(`[AUTOMATED-INGESTION-ERROR] Failed for document ${documentId}:`, err);
      savedDocument.status = "failed";
      savedDocument.processingStage = "failed";
      savedDocument.errorMessage = err.message;
      await savedDocument.save();

      try {
        const pendingChunks = await embeddingStorageService.getPendingChunks(documentId);
        const chunkIds = pendingChunks.map(c => c._id);
        if (chunkIds.length > 0) {
          await embeddingStorageService.updateChunksStatus(chunkIds, "failed");
        }
      } catch (cleanupErr) {
        console.error(`[AUTOMATED-INGESTION-ERROR] Failed to clean up chunks on failure:`, cleanupErr);
      }
    }
  })();

  res.status(201).json({
    success: true,
    document: savedDocument,
  });
});

/**
 * @desc    Get all documents for a user
 * @route   GET /api/documents
 * @access  Private
 */
const getDocuments = asyncHandler(async (req, res) => {
  const userId =
    req.user?._id ||
    req.user?.id ||
    req.body.userId ||
    req.query.userId;
  if (!userId) {
    res.status(401);
    throw new Error("User not authenticated or userId not provided");
  }

  const documents = await documentService.getDocumentsByUser(userId);

  res.json({
    success: true,
    count: documents.length,
    documents,
  });
});

/**
 * @desc    Get single document by ID
 * @route   GET /api/documents/:id
 * @access  Private
 */
const getDocument = asyncHandler(async (req, res) => {
  const userId =
    req.user?._id ||
    req.user?.id ||
    req.body.userId ||
    req.query.userId;
  if (!userId) {
    res.status(401);
    throw new Error("User not authenticated or userId not provided");
  }

  const document = await documentService.getDocumentById(req.params.id, userId);

  res.json({
    success: true,
    document,
  });
});

/**
 * @desc    Generate chunks for a document
 * @route   POST /api/documents/:id/chunk
 * @access  Private
 */
const generateDocumentChunks = asyncHandler(async (req, res) => {
  const userId =
    req.user?._id ||
    req.user?.id ||
    req.body.userId ||
    req.query.userId;
  if (!userId) {
    res.status(401);
    throw new Error("User not authenticated");
  }

  const documentId = req.params.id;

  // 1. Fetch document and validate ownership
  const document = await documentService.getDocumentById(documentId, userId);

  // 2. Check for existing chunks
  const chunksExist = await chunkStorageService.hasChunks(documentId);
  if (chunksExist) {
    res.status(400);
    throw new Error("Chunks already exist for this document");
  }

  try {
    // 3. Update status to processing
    document.status = "processing";
    document.processingStage = "chunking";
    await document.save();

    // 4. Generate chunks
    const chunks = chunkService.generateChunks(
      document.extractedText,
      documentId,
      userId,
      document.originalFileName
    );

    // 5. Save chunks
    await chunkStorageService.bulkInsertChunks(chunks);

    // 6. Update document with success
    document.status = "processed";
    document.processingStage = "chunked";
    document.chunkCount = chunks.length;
    await document.save();

    res.json({
      success: true,
      message: "Chunks generated successfully",
      chunkCount: chunks.length,
    });
  } catch (error) {
    // Revert status on failure
    document.status = "failed";
    document.processingStage = "failed";
    document.errorMessage = error.message;
    await document.save();

    res.status(500);
    throw new Error("Failed to generate chunks: " + error.message);
  }
});

/**
 * @desc    Get all chunks for a document
 * @route   GET /api/documents/:id/chunks
 * @access  Private
 */
const getDocumentChunks = asyncHandler(async (req, res) => {
  const userId =
    req.user?._id ||
    req.user?.id ||
    req.body.userId ||
    req.query.userId;
  if (!userId) {
    res.status(401);
    throw new Error("User not authenticated");
  }

  const documentId = req.params.id;

  // Validate ownership first
  await documentService.getDocumentById(documentId, userId);

  const chunks = await chunkStorageService.getChunksByDocument(documentId);

  res.json({
    success: true,
    count: chunks.length,
    chunks,
  });
});

/**
 * @desc    Generate embeddings for document chunks
 * @route   POST /api/documents/:id/embed
 * @access  Private
 */
const generateDocumentEmbeddings = asyncHandler(async (req, res) => {
  const userId =
    req.user?._id ||
    req.user?.id ||
    req.body.userId ||
    req.query.userId;
  if (!userId) {
    res.status(401);
    throw new Error("User not authenticated");
  }

  const documentId = req.params.id;

  // 1. Fetch document and validate ownership
  const document = await documentService.getDocumentById(documentId, userId);

  // 2. Fetch chunks that need embedding
  const pendingChunks = await embeddingStorageService.getPendingChunks(documentId);
  
  if (pendingChunks.length === 0) {
    return res.json({
      success: true,
      message: "No pending chunks to embed for this document.",
      processedCount: 0,
    });
  }

  try {
    // 3. Update document status
    document.status = "processing";
    document.processingStage = "embedding";
    await document.save();

    // 4. Update chunks status to processing
    const chunkIds = pendingChunks.map(c => c._id);
    await embeddingStorageService.updateChunksStatus(chunkIds, "processing");

    // 5. Generate embeddings in batches via active provider
    const chunkTexts = pendingChunks.map(c => c.chunkText);
    const EmbeddingProviderFactory = require("../providers/EmbeddingProviderFactory");
    const activeEmbeddingProvider = EmbeddingProviderFactory.getProvider();
    const modelInfo = await activeEmbeddingProvider.getModelInfo();
    const modelName = modelInfo.model;
    const providerName = modelInfo.provider;

    const embeddingsArray = await embeddingService.generateEmbeddings(chunkTexts, modelName);

    // Prepare chunks for saving
    const chunksWithEmbeddings = pendingChunks.map((chunk, index) => ({
      _id: chunk._id,
      embedding: embeddingsArray[index],
    }));

    // 6. Save vectors
    await embeddingStorageService.saveEmbeddings(chunksWithEmbeddings, modelName, providerName);

    // 7. Update document status
    document.status = "processed";
    document.processingStage = "embedded";
    await document.save();

    // Log the unified event "Knowledge Source Added"
    const { logActivity } = require("../utils/activityLogger");
    await logActivity(
      userId,
      "knowledge_source_added",
      "Knowledge Source Added",
      `Successfully uploaded, parsed, chunked and vectorized ${document.originalFileName || document.title}`,
      { documentId }
    );

    res.json({
      success: true,
      message: "Embeddings generated successfully",
      processedCount: pendingChunks.length,
    });
  } catch (error) {
    // 8. Revert status on failure
    document.status = "failed";
    document.processingStage = "failed";
    document.errorMessage = error.message;
    await document.save();

    const chunkIds = pendingChunks.map(c => c._id);
    await embeddingStorageService.updateChunksStatus(chunkIds, "failed");

    res.status(500);
    throw new Error("Failed to generate embeddings: " + error.message);
  }
});

/**
 * @desc    Search document chunks using semantic retrieval
 * @route   POST /api/documents/:id/search
 * @access  Private
 */
const searchDocumentChunks = asyncHandler(async (req, res) => {
  const userId =
    req.user?._id ||
    req.user?.id ||
    req.body.userId ||
    req.query.userId;
  if (!userId) {
    res.status(401);
    throw new Error("User not authenticated");
  }

  const documentId = req.params.id;
  const { query } = req.body;

  if (!query || typeof query !== "string" || query.trim() === "") {
    res.status(400);
    throw new Error("Please provide a valid search query");
  }

  // 1. Fetch document and validate ownership
  await documentService.getDocumentById(documentId, userId);

  try {
    // 2. Perform search via searchService
    const results = await searchService.searchDocument(documentId, query);

    res.json({
      success: true,
      count: results.length,
      results,
    });
  } catch (error) {
    res.status(500);
    throw new Error("Failed to search document: " + error.message);
  }
});

/**
 * @desc    Ask a question about a document and get a grounded AI response
 * @route   POST /api/documents/:id/ask
 * @access  Private
 */
const askDocumentQuestion = asyncHandler(async (req, res) => {
  const userId =
    req.user?._id ||
    req.user?.id ||
    req.body.userId ||
    req.query.userId;
  if (!userId) {
    res.status(401);
    throw new Error("User not authenticated");
  }

  const documentId = req.params.id;
  const { question } = req.body;

  if (!question || typeof question !== "string" || question.trim() === "") {
    res.status(400);
    throw new Error("Please provide a valid question query");
  }

  // 1. Fetch document and validate ownership
  await documentService.getDocumentById(documentId, userId);

  try {
    // 2. Perform RAG flow via ragService
    const result = await ragService.answerDocumentQuestion(documentId, question);

    // Log stateless chat completed
    const { logActivity } = require("../utils/activityLogger");
    await logActivity(
      userId,
      "chat_completed",
      "AI Chat Completed",
      `Completed grounded question answer for document "${document.title}".`,
      { documentId }
    );

    res.json({
      success: true,
      answer: result.answer,
      sources: result.sources,
      similarityScores: result.similarityScores,
    });
  } catch (error) {
    res.status(500);
    throw new Error("Failed to generate grounded AI answer: " + error.message);
  }
});

/**
 * @desc    Delete document, associated chunks, sessions, and files
 * @route   DELETE /api/documents/:id
 * @access  Private
 */
const deleteDocument = asyncHandler(async (req, res) => {
  const userId =
    req.user?._id ||
    req.user?.id ||
    req.body.userId ||
    req.query.userId;
  if (!userId) {
    res.status(401);
    throw new Error("User not authenticated");
  }

  const documentId = req.params.id;

  // 1. Fetch document and validate ownership
  const document = await documentService.getDocumentById(documentId, userId);

  try {
    // 2. Remove uploaded file from local filesystem safely
    const path = require("path");
    const fs = require("fs");
    
    // Find binary filename from fileUrl
    const filename = document.fileUrl.split("/uploads/")[1];
    if (filename) {
      const filepath = path.join(__dirname, "..", "uploads", filename);
      if (fs.existsSync(filepath)) {
        fs.unlinkSync(filepath);
      }
    }

    // 3. Delete associated chunks
    const Chunk = require("../models/chunkModel");
    await Chunk.deleteMany({ documentId });

    // 4. Delete associated chat sessions and chat messages
    const ChatSession = require("../models/chatSessionModel");
    const ChatMessage = require("../models/chatMessageModel");
    
    const sessions = await ChatSession.find({ documentId });
    const sessionIds = sessions.map(s => s._id);
    
    await ChatMessage.deleteMany({ sessionId: { $in: sessionIds } });
    await ChatSession.deleteMany({ documentId });

    // 5. Delete document itself
    await document.deleteOne();

    res.json({
      success: true,
      message: "Document and all associated data deleted successfully.",
    });
  } catch (error) {
    res.status(500);
    throw new Error("Failed to delete document: " + error.message);
  }
});

module.exports = {
  uploadDocument,
  getDocuments,
  getDocument,
  generateDocumentChunks,
  getDocumentChunks,
  generateDocumentEmbeddings,
  searchDocumentChunks,
  askDocumentQuestion,
  deleteDocument,
};
