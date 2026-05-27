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
const generateChunks = (
  extractedText,
  documentId,
  userId,
  sourceDocument,
  chunkSize = 500,
  overlap = 100
) => {
  if (!extractedText || typeof extractedText !== "string") {
    return [];
  }

  // Split text by whitespace to get words (preserves punctuation attached to words)
  const words = extractedText.trim().split(/\s+/);
  if (words.length === 0 || words[0] === "") {
    return [];
  }

  const chunks = [];
  const step = chunkSize - overlap;
  let chunkIndex = 0;

  for (let i = 0; i < words.length; i += step) {
    const chunkWords = words.slice(i, i + chunkSize);
    
    // Calculate start and end word indices (1-indexed)
    const startWord = i + 1;
    const endWord = Math.min(i + chunkSize, words.length);

    chunks.push({
      documentId,
      userId,
      chunkText: chunkWords.join(" "),
      chunkIndex: chunkIndex++,
      wordCount: chunkWords.length,
      metadata: {
        pageNumber: null, // As requested, keep nullable
        sourceDocument,
        startWord,
        endWord,
      },
    });

    // If we've reached the end of the text, stop creating chunks
    if (endWord >= words.length) {
      break;
    }
  }

  return chunks;
};

module.exports = {
  generateChunks,
};
