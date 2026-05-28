const fs = require("fs");
const pdfParse = require("pdf-parse");
const mammoth = require("mammoth");

/**
 * Custom page renderer for pdf-parse to inject page boundary markers.
 * @param {Object} pageData - Page proxy from pdf.js
 * @returns {Promise<String>} Formatted page text with page number marker prefix
 */
const render_page = (pageData) => {
  let render_options = {
    normalizeWhitespace: false,
    disableCombineTextItems: false
  };

  return pageData.getTextContent(render_options)
    .then(function(textContent) {
      let lastY, text = '';
      for (let item of textContent.items) {
        if (lastY == item.transform[5] || !lastY) {
          text += item.str;
        } else {
          text += '\n' + item.str;
        }
        lastY = item.transform[5];
      }
      // Inject prefix marker before actual text segment
      return `\n[[PAGE_${pageData.pageIndex + 1}]]\n` + text;
    });
};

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
      const options = { pagerender: render_page };
      const data = await pdfParse(dataBuffer, options);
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
