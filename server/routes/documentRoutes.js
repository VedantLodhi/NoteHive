const express = require("express");
const router = express.Router();
const upload = require("../middlewares/upload");
const { authMiddleware } = require("../middlewares/authMiddleware");

const {
  uploadDocument,
  getDocuments,
  getDocument,
  generateDocumentChunks,
  getDocumentChunks,
  generateDocumentEmbeddings,
  searchDocumentChunks,
} = require("../controllers/documentController");

// Use verifyToken middleware to protect routes
router.use(authMiddleware);

router.post("/upload", upload.single("file"), uploadDocument);
router.get("/documents", getDocuments);
router.get("/documents/:id", getDocument);
router.post("/documents/:id/chunk", generateDocumentChunks);
router.get("/documents/:id/chunks", getDocumentChunks);
router.post("/documents/:id/embed", generateDocumentEmbeddings);
router.post("/documents/:id/search", searchDocumentChunks);

module.exports = router;
