const express = require("express");
const { generateTrivia } = require("../controllers/triviaController.js");
const { authenticate } = require("../middlewares/authMiddleware");

const router = express.Router();

router.post("/generateTrivia", authenticate, generateTrivia); // Accepts user preferences

module.exports = router;
