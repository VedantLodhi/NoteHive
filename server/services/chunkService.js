/**
 * Generates text chunks with specified word limit and overlap
 * @param {String} extractedText - The full text to chunk
 * @param {String} documentId - ID of the source document
 * @param {String} userId - ID of the user who owns the document
 * @param {String} sourceDocument - Name of the source document
 * @param {Number} chunkSize - Number of words per chunk
 * @param {Number} overlap - Number of overlapping words between chunks
 * @returns {Array} Array of chunk objects ready for DB insertion
 */
const env = require("../config/env");

const generateChunks = (
  extractedText,
  documentId,
  userId,
  sourceDocument,
  chunkSize = env.CHUNK_SIZE || 500,
  overlap = env.CHUNK_OVERLAP || 100
) => {
  if (!extractedText || typeof extractedText !== "string") {
    return [];
  }

  // Parse text by spliting page boundary markers
  const parts = extractedText.split(/\[\[PAGE_(\d+)\]\]/);
  const annotatedWords = [];

  if (parts.length <= 1) {
    // Fallback if no page markers were injected (e.g. Word document or custom upload)
    const words = extractedText.trim().split(/\s+/);
    if (words.length > 0 && words[0] !== "") {
      words.forEach(w => annotatedWords.push({ word: w, page: 1 }));
    }
  } else {
    // Process text page-by-page
    for (let idx = 1; idx < parts.length; idx += 2) {
      const pageNum = parseInt(parts[idx], 10);
      const pageText = parts[idx + 1] || "";
      const pageWords = pageText.trim().split(/\s+/).filter(w => w !== "");
      pageWords.forEach(w => annotatedWords.push({ word: w, page: pageNum }));
    }
  }

  if (annotatedWords.length === 0) {
    return [];
  }

  const chunks = [];
  const step = chunkSize - overlap;
  let chunkIndex = 0;

  for (let i = 0; i < annotatedWords.length; i += step) {
    const chunkWordsObj = annotatedWords.slice(i, i + chunkSize);
    const chunkWords = chunkWordsObj.map(wo => wo.word);
    
    // Assign precised starting page number of the chunk
    const pageNumber = chunkWordsObj[0]?.page || 1;
    
    const startWord = i + 1;
    const endWord = Math.min(i + chunkSize, annotatedWords.length);

    chunks.push({
      documentId,
      userId,
      chunkText: chunkWords.join(" "),
      chunkIndex: chunkIndex++,
      wordCount: chunkWords.length,
      metadata: {
        pageNumber,
        sourceDocument,
        startWord,
        endWord,
      },
    });

    // If we've reached the end of the text, stop creating chunks
    if (endWord >= annotatedWords.length) {
      break;
    }
  }

  return chunks;
};

module.exports = {
  generateChunks,
};
