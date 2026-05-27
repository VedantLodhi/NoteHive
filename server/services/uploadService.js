const fs = require("fs");
const pdfParse = require("pdf-parse");
const mammoth = require("mammoth");

/**
 * Extracts text from a file based on its mimetype
 * @param {Object} file - The uploaded file object from multer
 * @returns {Promise<{ extractedText: string, pageCount: number }>}
 */
const extractTextFromFile = async (file) => {
  let extractedText = "";
  let pageCount = 0;

  try {
    if (file.mimetype === "application/pdf") {
      const dataBuffer = fs.readFileSync(file.path);
      const data = await pdfParse(dataBuffer);
      extractedText = data.text;
      pageCount = data.numpages || 0;
    } else if (file.mimetype.includes("document") || file.mimetype.includes("docx")) {
      const result = await mammoth.extractRawText({
        path: file.path,
      });
      extractedText = result.value;
      // Word docs don't have a reliable page count from raw extraction
      pageCount = 0; 
    }
  } catch (error) {
    console.error("Text extraction failed:", error);
    throw new Error("Failed to extract text from file");
  }

  return { extractedText, pageCount };
};

module.exports = {
  extractTextFromFile,
};
