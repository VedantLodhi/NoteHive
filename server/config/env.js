require("dotenv").config({ override: true });

const errors = [];

// Helper to validate positive numeric values
const validatePositiveNumeric = (name, val, expectedStr) => {
  if (val === undefined || val === null || String(val).trim() === "") {
    errors.push(`Missing ${name}\nExpected:\n${expectedStr}\nReceived:\nundefined`);
    return null;
  }
  const num = Number(val);
  if (isNaN(num) || num <= 0) {
    errors.push(`Invalid ${name}\nExpected:\n${expectedStr}\nReceived:\n${val}`);
    return null;
  }
  return num;
};

// 1. Resolve and Validate Provider Configuration
const llmProvider = (process.env.LLM_PROVIDER || "ollama").toLowerCase();
if (llmProvider !== "ollama" && llmProvider !== "openrouter" && llmProvider !== "openai") {
  errors.push(`Configuration Error\nInvalid LLM_PROVIDER="${llmProvider}". Must be "ollama", "openrouter", or "openai".`);
}

let primaryModel = "";
let embeddingModel = "";
let ollamaBaseUrl = "";
let ollamaKeepAlive = -1;
let fallbackModels = [];

if (llmProvider === "ollama") {
  ollamaBaseUrl = process.env.OLLAMA_BASE_URL;
  if (!ollamaBaseUrl) {
    errors.push("Configuration Error\nOLLAMA_BASE_URL is not configured.\nPlease configure a valid Ollama base URL inside your .env file.");
  }

  primaryModel = process.env.OLLAMA_PRIMARY_MODEL;
  if (!primaryModel) {
    errors.push("Configuration Error\nOLLAMA_PRIMARY_MODEL is not configured.\nPlease configure a valid Ollama model inside your .env file.");
  }

  embeddingModel = process.env.OLLAMA_EMBEDDING_MODEL;
  if (!embeddingModel) {
    errors.push("Configuration Error\nOLLAMA_EMBEDDING_MODEL is not configured.\nPlease configure a valid Ollama embedding model inside your .env file.");
  }

  const rawKeepAlive = process.env.OLLAMA_KEEP_ALIVE || "-1";
  ollamaKeepAlive = !rawKeepAlive || isNaN(rawKeepAlive) ? rawKeepAlive : Number(rawKeepAlive);

  const rawFallbacks = process.env.OLLAMA_FALLBACK_MODELS;
  fallbackModels = rawFallbacks ? rawFallbacks.split(",").map(m => m.trim()).filter(m => m !== "") : [];
} else {
  // Validate OpenAI or OpenRouter config
  if (llmProvider === "openrouter") {
    if (!process.env.OPENROUTER_API_KEY) {
      errors.push("Configuration Error\nOPENROUTER_API_KEY is not configured.\nPlease configure a valid OpenRouter API key inside your .env file.");
    }
  } else if (llmProvider === "openai") {
    if (!process.env.OPENAI_API_KEY) {
      errors.push("Configuration Error\nOPENAI_API_KEY is not configured.\nPlease configure a valid OpenAI API key inside your .env file.");
    }
  }

  primaryModel = process.env.OPENAI_MODEL;
  if (!primaryModel) {
    errors.push("Configuration Error\nOPENAI_MODEL is not configured.\nPlease configure a valid model name (e.g. openrouter/free) inside your .env file.");
  }

  // Use default embedding model settings for now to prevent crashes in other services
  embeddingModel = "nomic-embed-text";
}

// 2. Validate LLM_TIMEOUT_MS
const timeoutMs = validatePositiveNumeric("LLM_TIMEOUT_MS", process.env.LLM_TIMEOUT_MS, "positive integer");

// 3. Validate LLM_MAX_RETRIES
let maxRetries = null;
const retriesVal = process.env.LLM_MAX_RETRIES;
if (retriesVal === undefined || retriesVal === null || String(retriesVal).trim() === "") {
  errors.push(`Missing LLM_MAX_RETRIES\nExpected:\ninteger >= 1\nReceived:\nundefined`);
} else {
  const num = Number(retriesVal);
  if (isNaN(num) || !Number.isInteger(num) || num < 1) {
    errors.push(`Invalid LLM_MAX_RETRIES\nExpected:\ninteger >= 1\nReceived:\n${retriesVal}`);
  } else {
    maxRetries = num;
  }
}

// 4. Validate LLM_BACKOFF_DELAYS
let backoffDelays = [];
const backoffVal = process.env.LLM_BACKOFF_DELAYS;
if (backoffVal === undefined || backoffVal === null || String(backoffVal).trim() === "") {
  errors.push(`Missing LLM_BACKOFF_DELAYS\nExpected:\ncomma-separated positive integers\nReceived:\nundefined`);
} else {
  const parts = backoffVal.split(",").map(p => p.trim());
  let malformed = false;
  const parsed = [];
  for (const p of parts) {
    const num = Number(p);
    if (p === "" || isNaN(num) || !Number.isInteger(num) || num <= 0) {
      malformed = true;
      break;
    }
    parsed.push(num);
  }
  if (malformed) {
    errors.push(`Invalid LLM_BACKOFF_DELAYS\nExpected:\ncomma-separated positive integers (e.g. 2000,4000,8000)\nReceived:\n${backoffVal}`);
  } else {
    backoffDelays = parsed;
  }
}

// 5. Validate RAG_SIM_THRESHOLD
let similarityThreshold = null;
const thresholdVal = process.env.RAG_SIM_THRESHOLD;
if (thresholdVal === undefined || thresholdVal === null || String(thresholdVal).trim() === "") {
  errors.push(`Missing RAG_SIM_THRESHOLD\nExpected:\nnumeric value between 0.0 and 1.0\nReceived:\nundefined`);
} else {
  const num = Number(thresholdVal);
  if (isNaN(num) || num < 0 || num > 1) {
    errors.push(`Invalid RAG_SIM_THRESHOLD\nExpected:\n0.0 - 1.0\nReceived:\n${thresholdVal}`);
  } else {
    similarityThreshold = num;
  }
}

// 6. Validate RAG_TOP_K
let topK = null;
const topKVal = process.env.RAG_TOP_K;
if (topKVal === undefined || topKVal === null || String(topKVal).trim() === "") {
  errors.push(`Missing RAG_TOP_K\nExpected:\npositive integer > 0\nReceived:\nundefined`);
} else {
  const num = Number(topKVal);
  if (isNaN(num) || !Number.isInteger(num) || num <= 0) {
    errors.push(`Invalid RAG_TOP_K\nExpected:\ninteger > 0\nReceived:\n${topKVal}`);
  } else {
    topK = num;
  }
}

// 7. Validate CHUNK_SIZE & CHUNK_OVERLAP & NORMALIZATION_STRATEGY & TEXT_PREPROCESSING_VERSION
const chunkSize = validatePositiveNumeric("CHUNK_SIZE", process.env.CHUNK_SIZE || "500", "positive integer");
let chunkOverlap = 100;
const overlapVal = process.env.CHUNK_OVERLAP || "100";
const overlapNum = Number(overlapVal);
if (isNaN(overlapNum) || !Number.isInteger(overlapNum) || overlapNum < 0) {
  errors.push(`Invalid CHUNK_OVERLAP\nExpected:\nnon-negative integer >= 0\nReceived:\n${overlapVal}`);
} else {
  chunkOverlap = overlapNum;
}
const normalizationStrategy = (process.env.NORMALIZATION_STRATEGY || "l2").toLowerCase().trim();
const textPreprocessingVersion = (process.env.TEXT_PREPROCESSING_VERSION || "v1").toLowerCase().trim();

// Build unique ACTIVE_MODELS list
let activeModels = [];
if (primaryModel) {
  activeModels = [primaryModel, ...fallbackModels];
  activeModels = Array.from(new Set(activeModels));
}

// If validation fails
if (errors.length > 0) {
  console.error("\n----------------------------------------");
  console.error("Configuration Error");
  console.error("----------------------------------------");
  errors.forEach(err => console.error(err + "\n----------------------------------------"));
  process.exit(1);
}

const env = {
  PORT: process.env.PORT || 5000,
  MONGO_URI: process.env.MONGO_URI,
  CLOUDINARY_CLOUD_NAME: process.env.CLOUDINARY_CLOUD_NAME,
  CLOUDINARY_API_KEY: process.env.CLOUDINARY_API_KEY,
  CLOUDINARY_API_SECRET: process.env.CLOUDINARY_API_SECRET,
  JWT_SECRET: process.env.JWT_SECRET,
  LLM_PROVIDER: llmProvider,
  OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY,
  OPENAI_API_KEY: process.env.OPENAI_API_KEY,
  OPENAI_MODEL: process.env.OPENAI_MODEL,
  // Configurations for Ollama
  OLLAMA_BASE_URL: ollamaBaseUrl,
  OLLAMA_PRIMARY_MODEL: primaryModel,
  OLLAMA_FALLBACK_MODELS: fallbackModels,
  OLLAMA_EMBEDDING_MODEL: embeddingModel,
  OLLAMA_KEEP_ALIVE: ollamaKeepAlive,
  ACTIVE_PRIMARY_MODEL: primaryModel,
  ACTIVE_FALLBACK_MODELS: fallbackModels,
  ACTIVE_MODELS: activeModels,
  LLM_TIMEOUT_MS: timeoutMs,
  LLM_MAX_RETRIES: maxRetries,
  LLM_BACKOFF_DELAYS: backoffDelays,
  RAG_SIM_THRESHOLD: similarityThreshold,
  RAG_TOP_K: topK,
  // Chunking and Preprocessing variables
  CHUNK_SIZE: chunkSize,
  CHUNK_OVERLAP: chunkOverlap,
  NORMALIZATION_STRATEGY: normalizationStrategy,
  TEXT_PREPROCESSING_VERSION: textPreprocessingVersion
};

module.exports = env;
