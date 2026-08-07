const dns = require("dns");

// Helps MongoDB Atlas on some networks
if (typeof dns.setDefaultResultOrder === "function") {
  dns.setDefaultResultOrder("ipv4first");
}

const dotenv = require("dotenv");
dotenv.config({ override: true });

const express = require("express");
const cors = require("cors");
const { connectDB } = require("./config/db");
const env = require("./config/env");
const errorMiddleware = require("./middlewares/errorMiddleware");

// Self-invoking startup validation block with connection retry loop
(async () => {
  try {
    const ProviderFactory = require("./providers/ProviderFactory");
    const provider = ProviderFactory.getProvider();
    
    if (!provider) {
      throw new Error("Active provider could not be resolved from ProviderFactory.");
    }

    const providerClassName = provider.constructor.name;
    const providerName = provider.getProviderName();

    const isOllama = env.LLM_PROVIDER === "ollama";

    if (isOllama) {
      const primaryModel = env.OLLAMA_PRIMARY_MODEL;
      const embedModel = env.OLLAMA_EMBEDDING_MODEL;

      // Retry loop for verifying Ollama models on startup
      let installedModels = [];
      const maxRetries = 60; // 5 minutes max wait time
      for (let i = 1; i <= maxRetries; i++) {
        try {
          console.log(`[STARTUP] [Try ${i}/${maxRetries}] Checking connection to Ollama at ${env.OLLAMA_BASE_URL}...`);
          const response = await fetch(`${env.OLLAMA_BASE_URL}/api/tags`);
          if (response.ok) {
            const data = await response.json();
            installedModels = (data.models || []).map(m => m.name);
            
            const modelExists = installedModels.some(m => m === primaryModel || m.split(":")[0] === primaryModel || primaryModel.split(":")[0] === m);
            const embedModelExists = installedModels.some(m => m === embedModel || m.split(":")[0] === embedModel || embedModel.split(":")[0] === m);
            
            if (modelExists && embedModelExists) {
              console.log(`[STARTUP] Ollama models verified: "${primaryModel}" and "${embedModel}".`);
              break;
            } else {
              console.warn(`[STARTUP] Models not ready yet. Configured: generation="${primaryModel}", embedding="${embedModel}". Installed: [${installedModels.join(", ") || "None"}].`);
            }
          } else {
            console.warn(`[STARTUP] Ollama tags endpoint returned status: ${response.status}`);
          }
        } catch (err) {
          console.warn(`[STARTUP] Could not reach Ollama: ${err.message}`);
        }
        
        if (i === maxRetries) {
          console.error(`\n[STARTUP] FATAL: Failed to verify Ollama models after ${maxRetries} attempts. Configured models generation="${primaryModel}", embedding="${embedModel}" must be pulled.\n`);
          process.exit(1);
        }
        
        // Wait 5 seconds before retrying
        await new Promise(resolve => setTimeout(resolve, 5000));
      }
    } else {
      console.log(`[STARTUP] Skipping Ollama model verification loop (active provider: ${providerName}).`);
    }

    const EmbeddingProviderFactory = require("./providers/EmbeddingProviderFactory");
    const embeddingProviderInstance = EmbeddingProviderFactory.getProvider();
    if (!embeddingProviderInstance) {
      throw new Error("Active embedding provider could not be resolved.");
    }
    
    if (isOllama) {
      const primaryModel = env.OLLAMA_PRIMARY_MODEL;
      // Warm the primary generation model asynchronously at boot
      console.log(`[STARTUP] Pre-warming primary model "${primaryModel}" via Ollama API...`);
      fetch(`${env.OLLAMA_BASE_URL}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: primaryModel,
          messages: [],
          keep_alive: env.OLLAMA_KEEP_ALIVE
        })
      }).then(res => {
        if (res.ok) console.log(`[STARTUP] Primary model "${primaryModel}" pre-warmed successfully.`);
        else console.warn(`[STARTUP] Pre-warming returned status: ${res.status}`);
      }).catch(err => {
        console.warn(`[STARTUP] Pre-warming failed: ${err.message}`);
      });
    } else {
      console.log(`[STARTUP] Skipping Ollama warmup (active provider: ${providerName}).`);
    }

    const mongoose = require("mongoose");
    if (mongoose.connection.readyState === 0) {
      await connectDB();
    }

    // Initialize re-indexing manager, sync configurations & get stats
    const reindexManager = require("./services/reindexManager");
    await reindexManager.syncWorkspaceConfiguration();
    const stats = await reindexManager.getStatistics();

    let compatibilityStatus = "COMPATIBLE";
    if (stats.outdatedDocuments > 0) {
      if (stats.compatibleDocuments > 0) {
        compatibilityStatus = "PARTIALLY COMPATIBLE";
      } else {
        compatibilityStatus = "INCOMPATIBLE";
        process.env.EMBEDDING_INCOMPATIBLE = "true";
      }
    }

    // Print improved startup diagnostics (development only)
    if (process.env.NODE_ENV !== "production") {
      console.log("\n====================================");
      console.log("AI Gateway Configuration");
      console.log("====================================");
      console.log(`Selected Provider:\n${providerName}\n`);
      console.log(`Selected Model:\n${env.ACTIVE_PRIMARY_MODEL}\n`);
      console.log(`Loaded Provider Class:\n${providerClassName}\n`);
      console.log(`Timeout:\n${env.LLM_TIMEOUT_MS} ms\n`);
      console.log(`Retries:\n${env.LLM_MAX_RETRIES}\n`);
      console.log(`Backoff:\n${env.LLM_BACKOFF_DELAYS.join(",")}\n`);
      console.log(`Similarity Threshold:\n${env.RAG_SIM_THRESHOLD.toFixed(2)}\n`);
      console.log(`Top K:\n${env.RAG_TOP_K}\n`);
      console.log("Configuration Status:\nVALID");
      console.log("====================================\n");

      console.log("====================================");
      console.log("Workspace Configuration");
      console.log("====================================");
      console.log(`Embedding Provider:\n${stats.provider}\n`);
      console.log(`Embedding Model:\n${stats.model}\n`);
      console.log(`Embedding Dimension:\n${stats.dimension}\n`);
      console.log(`Chunk Size:\n${env.CHUNK_SIZE}\n`);
      console.log(`Chunk Overlap:\n${env.CHUNK_OVERLAP}\n`);
      console.log(`Workspace Fingerprint:\n${stats.workspaceFingerprint}\n`);
      console.log(`Indexed Documents:\n${stats.totalDocuments}\n`);
      console.log(`Compatible:\n${stats.compatibleDocuments}\n`);
      console.log(`Needs Re-index:\n${stats.outdatedDocuments}\n`);
      console.log(`Pending Jobs:\n${stats.pendingJobs}\n`);
      console.log(`Running Jobs:\n${stats.runningJobs}\n`);
      console.log(`Completed Jobs:\n${stats.completedJobs}\n`);
      console.log(`Status:\n${compatibilityStatus}\n`);
      console.log("====================================\n");
    }
  } catch (error) {
    console.error("\n----------------------------------------");
    console.error("AI Gateway Startup Validation Failed");
    console.error("----------------------------------------");
    console.error(error.message);
    console.error("----------------------------------------\n");
    process.exit(1);
  }
})();

const app = express();

// ✅ TEMP CORS FIX (allow all origins)
app.use(
  cors({
    origin: true,
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "Origin",
      "X-Requested-With",
      "Accept",
      "Cache-Control",
      "X-Access-Token",
    ],
  })
);

// ✅ Handle preflight
app.options("*", cors());

// Body parser
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

// Serve uploaded files
app.use("/uploads", express.static("uploads"));

// Routes
const authRoutes = require("./routes/authRoutes");
const userRoutes = require("./routes/userRoutes");
const notesRoutes = require("./routes/notesRoutes");
const triviaRoutes = require("./routes/triviaRoutes");
const uploadRoutes = require("./routes/uploadRoutes");
const documentRoutes = require("./routes/documentRoutes");
const chatRoutes = require("./routes/chatRoutes");
const dashboardRoutes = require("./routes/dashboardRoutes");

app.use("/api/auth", authRoutes);
app.use("/api", userRoutes);
app.use("/api", notesRoutes);
app.use("/api", triviaRoutes);
app.use("/api", uploadRoutes);
app.use("/api", documentRoutes);
app.use("/api", chatRoutes);
app.use("/api", dashboardRoutes);

// Health check endpoints
app.get("/health", (req, res) => {
  const mongoose = require("mongoose");
  const dbState = mongoose.connection.readyState;
  const isDbConnected = dbState === 1;

  res.status(isDbConnected ? 200 : 500).json({
    status: isDbConnected ? "healthy" : "unhealthy",
    database: isDbConnected ? "connected" : "disconnected",
    timestamp: new Date()
  });
});

app.get("/api/health", (req, res) => {
  res.redirect("/health");
});

// Root route
app.get("/", (req, res) => {
  res.json({
    message: "🚀 Server is running!",
  });
});

// Error handling
app.use(errorMiddleware);

// Start server
let server;
const startServer = async () => {
  try {
    await connectDB();

    console.log("✅ Database connected successfully");

    const PORT = process.env.PORT || 5000;

    server = app.listen(PORT, () => {
      console.log(`🚀 Server running on port ${PORT}`);
    });

  } catch (error) {
    console.error("Failed to start server:", error);
    process.exit(1);
  }
};

// Graceful shutdown handler
const gracefulShutdown = async (signal) => {
  console.log(`[SHUTDOWN] Received ${signal}. Starting graceful shutdown...`);
  if (server) {
    server.close(() => {
      console.log("[SHUTDOWN] HTTP server closed.");
    });
  }
  try {
    const mongoose = require("mongoose");
    await mongoose.connection.close();
    console.log("[SHUTDOWN] MongoDB connection closed.");
    process.exit(0);
  } catch (err) {
    console.error("[SHUTDOWN] Error during database shutdown:", err);
    process.exit(1);
  }
};

process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => gracefulShutdown("SIGINT"));

startServer();