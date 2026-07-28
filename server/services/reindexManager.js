const { computeEmbeddingFingerprint } = require("../utils/fingerprint");
const env = require("../config/env");
const Document = require("../models/documentModel");
const Chunk = require("../models/chunkModel");
const WorkspaceConfiguration = require("../models/workspaceConfigurationModel");
const ReindexJob = require("../models/reindexJobModel");
const EmbeddingProviderFactory = require("../providers/EmbeddingProviderFactory");

/**
 * Computes fingerprint for the current active configuration.
 */
const getCurrentConfig = async () => {
  const providerInstance = EmbeddingProviderFactory.getProvider();
  const modelInfo = await providerInstance.getModelInfo();
  
  const config = {
    embeddingProvider: modelInfo.provider,
    embeddingModelId: modelInfo.model,
    embeddingModelVersion: "v1",
    embeddingDimension: modelInfo.embeddingDimension,
    chunkSize: env.CHUNK_SIZE,
    chunkOverlap: env.CHUNK_OVERLAP,
    normalizationStrategy: env.NORMALIZATION_STRATEGY,
    textPreprocessingVersion: env.TEXT_PREPROCESSING_VERSION
  };

  const fingerprint = computeEmbeddingFingerprint(config);

  return {
    ...config,
    fingerprint
  };
};

/**
 * Scan workspace documents and classify their compatibility.
 */
const scanWorkspace = async () => {
  const current = await getCurrentConfig();
  const documents = await Document.find({}).lean();
  
  const outdatedDocumentIds = [];
  let compatibleCount = 0;

  for (const doc of documents) {
    const chunk = await Chunk.findOne({ documentId: doc._id, embeddingStatus: "completed" }).lean();
    if (chunk) {
      if (chunk.embeddingFingerprint === current.fingerprint) {
        compatibleCount += 1;
      } else {
        outdatedDocumentIds.push(doc._id);
      }
    } else {
      outdatedDocumentIds.push(doc._id);
    }
  }

  return {
    currentConfig: current,
    outdatedDocumentIds,
    compatibleCount,
    outdatedCount: outdatedDocumentIds.length,
    totalCount: documents.length
  };
};

/**
 * Return list of outdated Document documents.
 */
const getOutdatedDocuments = async () => {
  const scan = await scanWorkspace();
  return await Document.find({ _id: { $in: scan.outdatedDocumentIds } });
};

/**
 * Persists configuration changes to WorkspaceConfiguration collection.
 */
const syncWorkspaceConfiguration = async () => {
  const current = await getCurrentConfig();
  let configDoc = await WorkspaceConfiguration.findOne({});
  if (!configDoc) {
    configDoc = new WorkspaceConfiguration({
      llmProvider: env.LLM_PROVIDER,
      embeddingProvider: current.embeddingProvider,
      embeddingModel: current.embeddingModelId,
      embeddingVersion: current.embeddingModelVersion,
      embeddingDimension: current.embeddingDimension,
      workspaceFingerprint: current.fingerprint,
      chunkSize: current.chunkSize,
      chunkOverlap: current.chunkOverlap,
      normalizationStrategy: current.normalizationStrategy,
      lastIndexedTime: new Date()
    });
  } else {
    configDoc.llmProvider = env.LLM_PROVIDER;
    configDoc.embeddingProvider = current.embeddingProvider;
    configDoc.embeddingModel = current.embeddingModelId;
    configDoc.embeddingVersion = current.embeddingModelVersion;
    configDoc.embeddingDimension = current.embeddingDimension;
    configDoc.workspaceFingerprint = current.fingerprint;
    configDoc.chunkSize = current.chunkSize;
    configDoc.chunkOverlap = current.chunkOverlap;
    configDoc.normalizationStrategy = current.normalizationStrategy;
    configDoc.lastIndexedTime = new Date();
  }
  await configDoc.save();
  return configDoc;
};

/**
 * Queues a re-index job for a set of documents (either single or all outdated).
 */
const queueReindex = async (documentIds = []) => {
  const docsToReindex = Array.isArray(documentIds) ? documentIds : [documentIds];
  if (docsToReindex.length === 0) {
    const scan = await scanWorkspace();
    docsToReindex.push(...scan.outdatedDocumentIds);
  }

  if (docsToReindex.length === 0) return null;

  const jobId = `reindex_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
  const job = new ReindexJob({
    jobId,
    status: "pending",
    documentIds: docsToReindex,
    processedDocuments: 0,
    totalDocuments: docsToReindex.length,
    startedAt: null,
    completedAt: null
  });
  await job.save();

  runReindexJobInBackground(jobId).catch(console.error);

  return job;
};

/**
 * Runs the re-indexing job sequentially and updates the persistent Mongo DB status.
 */
const runReindexJobInBackground = async (jobId) => {
  const job = await ReindexJob.findOne({ jobId });
  if (!job || job.status !== "pending") return;

  job.status = "running";
  job.startedAt = new Date();
  await job.save();

  try {
    for (const docId of job.documentIds) {
      await reindexDocument(docId);
      job.processedDocuments += 1;
      await job.save();
    }
    job.status = "completed";
    job.completedAt = new Date();
    await job.save();

    await syncWorkspaceConfiguration();
  } catch (error) {
    job.status = "failed";
    job.completedAt = new Date();
    job.failureReason = error.message || String(error);
    await job.save();
  }
};

/**
 * Re-indexes a single document by clear out old chunks and running generation pipeline.
 */
const reindexDocument = async (documentId) => {
  const chunkService = require("./chunkService");
  const chunkStorageService = require("./chunkStorageService");
  const embeddingService = require("./embeddingService");
  const embeddingStorageService = require("./embeddingStorageService");

  const doc = await Document.findById(documentId);
  if (!doc) throw new Error(`Document ${documentId} not found`);

  doc.status = "processing";
  doc.processingStage = "chunking";
  await doc.save();

  await Chunk.deleteMany({ documentId });

  const chunks = chunkService.generateChunks(
    doc.extractedText,
    documentId,
    doc.userId,
    doc.originalFileName
  );
  if (chunks.length > 0) {
    await chunkStorageService.bulkInsertChunks(chunks);

    doc.processingStage = "embedding";
    await doc.save();

    const pendingChunks = await embeddingStorageService.getPendingChunks(documentId);
    const chunkTexts = pendingChunks.map(c => c.chunkText);

    const activeEmbeddingProvider = EmbeddingProviderFactory.getProvider();
    const modelInfo = await activeEmbeddingProvider.getModelInfo();
    const modelName = modelInfo.model;
    const providerName = modelInfo.provider;

    const embeddingsArray = await embeddingService.generateEmbeddings(chunkTexts, modelName);

    const chunksWithEmbeddings = pendingChunks.map((chunk, index) => ({
      _id: chunk._id,
      embedding: embeddingsArray[index],
    }));

    await embeddingStorageService.saveEmbeddings(chunksWithEmbeddings, modelName, providerName);
  }

  doc.status = "processed";
  doc.processingStage = "embedded";
  doc.chunkCount = chunks.length;
  await doc.save();
};

/**
 * Return re-indexing statistics.
 */
const getStatistics = async () => {
  const scan = await scanWorkspace();
  const pendingJobsCount = await ReindexJob.countDocuments({ status: "pending" });
  const runningJobsCount = await ReindexJob.countDocuments({ status: "running" });
  const completedJobsCount = await ReindexJob.countDocuments({ status: "completed" });
  const failedJobsCount = await ReindexJob.countDocuments({ status: "failed" });

  return {
    provider: scan.currentConfig.embeddingProvider,
    model: scan.currentConfig.embeddingModelId,
    version: scan.currentConfig.embeddingModelVersion,
    dimension: scan.currentConfig.embeddingDimension,
    workspaceFingerprint: scan.currentConfig.fingerprint,
    totalDocuments: scan.totalCount,
    compatibleDocuments: scan.compatibleCount,
    outdatedDocuments: scan.outdatedCount,
    pendingJobs: pendingJobsCount,
    runningJobs: runningJobsCount,
    completedJobs: completedJobsCount,
    failedJobs: failedJobsCount
  };
};

const getWorkspaceEmbeddingInfo = async () => {
  return await getCurrentConfig();
};

const scanEmbeddingCompatibility = async () => {
  return await scanWorkspace();
};

const listOutdatedDocuments = async () => {
  return await getOutdatedDocuments();
};

const reindexWorkspace = async () => {
  const scan = await scanWorkspace();
  return await queueReindex(scan.outdatedDocumentIds);
};

module.exports = {
  scanWorkspace,
  getOutdatedDocuments,
  syncWorkspaceConfiguration,
  queueReindex,
  getStatistics,
  reindexDocument,
  getWorkspaceEmbeddingInfo,
  scanEmbeddingCompatibility,
  listOutdatedDocuments,
  reindexWorkspace
};
