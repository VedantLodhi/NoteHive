const { GoogleGenerativeAI } = require("@google/generative-ai");
const env = require("../config/env");

let genAI = null;

const getGenAI = () => {
  if (!genAI) {
    if (!env.GEMINI_API_KEY) {
      throw new Error("GEMINI_API_KEY is missing in environment variables");
    }
    genAI = new GoogleGenerativeAI(env.GEMINI_API_KEY);
  }
  return genAI;
};

/**
 * Generates embeddings for an array of texts.
 * Uses Promise.all with chunking to avoid rate limits on large arrays.
 * 
 * @param {Array<String>} texts - Array of chunk texts
 * @param {String} modelName - The embedding model to use
 * @returns {Promise<Array<Array<Number>>>} Array of embedding vectors
 */
const generateEmbeddings = async (texts, modelName = "text-embedding-004") => {
  if (!texts || texts.length === 0) return [];

  // Map legacy/deprecated modelName to the active supported model to ensure the API succeeds
  let actualModel = modelName;
  let options = {};

  if (modelName === "text-embedding-004") {
    actualModel = "gemini-embedding-001";
    options = {
      outputDimensionality: 768
    };
  }

  const model = getGenAI().getGenerativeModel({ model: actualModel });
  
  const embeddings = [];
  
  // Process in small batches to avoid hitting rate limits too quickly
  const BATCH_SIZE = 5; // Conservative batch size
  for (let i = 0; i < texts.length; i += BATCH_SIZE) {
    const batch = texts.slice(i, i + BATCH_SIZE);
    
    const batchResults = await Promise.all(
      batch.map(async (text) => {
        let result;
        if (actualModel === "gemini-embedding-001") {
          result = await model.embedContent({
            content: { parts: [{ text }] },
            ...options
          });
        } else {
          result = await model.embedContent(text);
        }
        return result.embedding.values;
      })
    );
    
    embeddings.push(...batchResults);
  }
  
  return embeddings;
};

module.exports = {
  generateEmbeddings,
};
