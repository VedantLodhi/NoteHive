import React, { useState, useEffect, useRef, useMemo } from "react";
import { Navigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  FaBrain,
  FaCheckCircle,
  FaExclamationCircle,
  FaUser,
  FaAlignLeft,
  FaSlidersH,
  FaBookOpen,
  FaBookmark,
  FaQuoteLeft,
  FaComments,
  FaPlus,
  FaChevronRight,
  FaRegCommentDots,
  FaPaperPlane,
  FaRegQuestionCircle,
  FaExchangeAlt
} from "react-icons/fa";
import UploadCard from "../components/ai/UploadCard";
import DocumentCard from "../components/ai/DocumentCard";
import API from "../api";
import {
  getDocuments,
  generateChunks,
  generateEmbeddings,
  createChatSession,
  getChatSessions,
  getSessionMessages,
  streamSessionQuestion,
  deleteDocument
} from "../services/aiWorkspaceService";

/**
 * High-fidelity, lightweight Regex Markdown Renderer.
 * Translates headings, bullet lists, inline code, code blocks, bold text,
 * and citation targets dynamically while nesting clickable React citation anchors with hover preview tooltips.
 */
const MarkdownRenderer = ({ content, onSourceClick, readingMode, readingSize, sources }) => {
  if (!content) return null;

  // Split by code blocks first
  const parts = content.split(/(```[\s\S]*?```)/g);

  // Dynamic text size & height class based on HUD settings
  let textSizeClass = "text-[14px] leading-relaxed";
  if (readingMode) {
    if (readingSize === "small") textSizeClass = "text-[15px] leading-relaxed";
    else if (readingSize === "medium") textSizeClass = "text-[17px] leading-loose";
    else if (readingSize === "large") textSizeClass = "text-[19px] leading-loose";
  } else {
    if (readingSize === "small") textSizeClass = "text-[13px] leading-relaxed";
    else if (readingSize === "medium") textSizeClass = "text-[14px] leading-relaxed";
    else if (readingSize === "large") textSizeClass = "text-[16px] leading-relaxed";
  }

  return (
    <div className={`space-y-4 text-nh-text select-text font-medium ${textSizeClass}`}>
      {parts.map((part, index) => {
        // Render pre-formatted code block
        if (part.startsWith("```")) {
          const lines = part.split("\n");
          const lang = lines[0].slice(3).trim() || "code";
          const code = lines.slice(1, -1).join("\n");
          return (
            <div key={index} className="my-5 rounded-nh overflow-hidden border border-nh-border/50 bg-[#151210] shadow-2xl relative group/code select-text">
              <div className="bg-[#201c18] px-5 py-2.5 text-[11px] font-bold uppercase tracking-wider text-nh-accent border-b border-nh-border/40 flex justify-between items-center select-none">
                <span>{lang}</span>
                <button
                  type="button"
                  onClick={() => navigator.clipboard.writeText(code)}
                  className="hover:text-nh-text hover:bg-nh-surface-2/20 transition-all duration-200 text-[10px] font-bold uppercase flex items-center gap-1 cursor-pointer bg-nh-surface-2/10 px-2.5 py-1 rounded border border-nh-border/25 text-nh-accent"
                  title="Copy to clipboard"
                >
                  Copy
                </button>
              </div>
              <pre className="p-5 text-[12px] font-mono text-[#ecd9c2] overflow-x-auto whitespace-pre leading-relaxed select-all">
                <code>{code}</code>
              </pre>
            </div>
          );
        }

        // Render standard paragraph markdown (headings, bold, lists, citations)
        const paragraphs = part.split("\n\n");
        return paragraphs.map((p, pIdx) => {
          const trimmedP = p.trim();
          if (!trimmedP) return null;

          // Headers
          if (trimmedP.startsWith("###")) {
            return (
              <h4 key={`${index}-${pIdx}`} className="font-display text-base font-semibold text-nh-text mt-5 mb-2.5 flex items-center gap-1.5 select-text">
                {parseInlineFormatting(trimmedP.slice(3).trim(), onSourceClick, sources)}
              </h4>
            );
          }
          if (trimmedP.startsWith("##")) {
            return (
              <h3 key={`${index}-${pIdx}`} className="font-display text-lg font-bold text-nh-text mt-6 mb-3 flex items-center gap-1.5 select-text">
                {parseInlineFormatting(trimmedP.slice(2).trim(), onSourceClick, sources)}
              </h3>
            );
          }

          // Bullet List splits
          if (trimmedP.startsWith("- ") || trimmedP.startsWith("* ")) {
            const listItems = trimmedP.split(/\n[-*]\s+/);
            return (
              <ul key={`${index}-${pIdx}`} className="list-disc pl-6 space-y-2 my-4 select-text">
                {listItems.map((li, liIdx) => (
                  <li key={liIdx} className="text-nh-text leading-relaxed font-medium">
                    {parseInlineFormatting(li.replace(/^[-*]\s+/, ""), onSourceClick, sources)}
                  </li>
                ))}
              </ul>
            );
          }

          // Normal Paragraphs
          return (
            <p key={`${index}-${pIdx}`} className="text-nh-text leading-relaxed font-medium select-text my-2">
              {parseInlineFormatting(trimmedP, onSourceClick, sources)}
            </p>
          );
        });
      })}
    </div>
  );
};

/**
 * Regex-based helper to inject React anchors inside text segments dynamically with citation tooltips.
 */
const parseInlineFormatting = (text, onSourceClick, sources = []) => {
  if (!text) return "";

  let parts = [text];

  // Regex split bold, inline code, and [Source X] targets
  const boldRegex = /(\*\*.*?\*\*)/g;
  parts = parts.flatMap(part => typeof part === "string" ? part.split(boldRegex) : [part]);

  const codeRegex = /(`[^`]+`)/g;
  parts = parts.flatMap(part => typeof part === "string" ? part.split(codeRegex) : [part]);

  const sourceRegex = /(\[Source\s+\d+\])/g;
  parts = parts.flatMap(part => typeof part === "string" ? part.split(sourceRegex) : [part]);

  return parts.map((part, idx) => {
    if (typeof part !== "string") return part;

    // Bold tags
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={idx} className="font-bold text-nh-primary-deep">{part.slice(2, -2)}</strong>;
    }
    // Inline code tags
    if (part.startsWith("`") && part.endsWith("`")) {
      return <code key={idx} className="px-1.5 py-0.5 font-mono text-[11px] bg-nh-surface-2 text-nh-primary-deep rounded border border-nh-border/30">{part.slice(1, -1)}</code>;
    }
    // Clicking anchors triggers interactive triggers with HTML tooltips
    if (part.startsWith("[Source") && part.endsWith("]")) {
      const match = part.match(/\d+/);
      const sourceNum = match ? parseInt(match[0], 10) : 1;
      const sourceObj = sources && sources[sourceNum - 1];
      const previewText = sourceObj ? sourceObj.chunkText : "";
      const truncatedPreview = previewText.length > 130 ? previewText.slice(0, 130) + "..." : previewText;

      return (
        <span key={idx} className="inline-block relative group/citation align-middle mx-0.5 select-none z-35">
          <button
            type="button"
            onClick={() => onSourceClick && onSourceClick(sourceNum - 1)}
            className="inline-flex items-center justify-center px-1.5 py-0.5 text-[9px] font-bold text-nh-primary bg-nh-accent-soft border border-nh-accent/30 rounded hover:bg-nh-accent/25 transition-colors focus:outline-none cursor-pointer shadow-sm"
            title={`Scroll to Source Citation ${sourceNum}`}
          >
            Source {sourceNum}
          </button>
          {previewText && (
            <span className="pointer-events-none opacity-0 group-hover/citation:opacity-100 transition-all duration-300 absolute bottom-full left-1/2 -translate-x-1/2 mb-2.5 w-72 p-3.5 rounded-nh bg-nh-surface border border-nh-accent/40 shadow-xl text-[10.5px] text-nh-text leading-relaxed font-medium whitespace-normal select-text backdrop-blur-md">
              <span className="block font-bold text-nh-accent mb-1 border-b border-nh-border/40 pb-1 flex items-center justify-between">
                <span>Citation Context</span>
                <span className="text-[9px] bg-nh-accent-soft px-1.5 py-0.5 rounded border border-nh-accent/20">Page {sourceObj.pageNumber || 1}</span>
              </span>
              <span className="block font-normal text-nh-text">{truncatedPreview}</span>
              <span className="absolute top-full left-1/2 -translate-x-1/2 border-[7px] border-transparent border-t-nh-surface" />
            </span>
          )}
        </span>
      );
    }
    return part;
  });
};

const AIWorkspace = () => {
  const token = localStorage.getItem("token");

  const [documents, setDocuments] = useState([]);
  const [selectedDoc, setSelectedDoc] = useState(null);

  // RAG sessions and history
  const [chatSessions, setChatSessions] = useState([]);
  const [activeSession, setActiveSession] = useState(null);
  const [messages, setMessages] = useState([]);
  const [newSessionTitle, setNewSessionTitle] = useState("");
  const [query, setQuery] = useState("");
  const [highlightedSource, setHighlightedSource] = useState(null);

  // Reading HUD parameters persisted in localStorage
  const [readingMode, setReadingMode] = useState(
    localStorage.getItem("nh-reading-mode") === "true"
  );
  const [readingSize, setReadingSize] = useState(
    localStorage.getItem("nh-reading-size") || "medium"
  );
  const [density, setDensity] = useState(
    localStorage.getItem("nh-density") || "comfortable"
  );

  // Column Presets and Focus Mode
  const [layoutMode, setLayoutMode] = useState(
    localStorage.getItem("nh-workspace-layout") || "balanced"
  );
  const [focusMode, setFocusMode] = useState(false);

  // Phase 3 Premium Enhancements States
  const [zenMode, setZenMode] = useState(false);
  const [activeTab, setActiveTab] = useState("chat"); // "chat" | "graph"
  const [docChunks, setDocChunks] = useState([]);
  const [loadingGraph, setLoadingGraph] = useState(false);
  const [selectedGraphCategory, setSelectedGraphCategory] = useState(null);
  const [selectedGraphChunk, setSelectedGraphChunk] = useState(null);

  // Synchronize Zen Mode toggles on document body
  useEffect(() => {
    document.body.classList.toggle("nh-zen-mode", zenMode);
    return () => {
      document.body.classList.remove("nh-zen-mode");
    };
  }, [zenMode]);

  // Global window Escape event to exit Zen mode
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape" && zenMode) {
        setZenMode(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [zenMode]);

  // Synchronize configurations
  useEffect(() => {
    localStorage.setItem("nh-reading-mode", readingMode);
  }, [readingMode]);

  useEffect(() => {
    localStorage.setItem("nh-reading-size", readingSize);
  }, [readingSize]);

  useEffect(() => {
    localStorage.setItem("nh-density", density);
  }, [density]);

  useEffect(() => {
    localStorage.setItem("nh-workspace-layout", layoutMode);
  }, [layoutMode]);

  // Streaming specific variables
  const [streamingText, setStreamingText] = useState("");
  const [streamingSources, setStreamingSources] = useState([]);
  // eslint-disable-next-line no-unused-vars
  const [streamingScores, setStreamingScores] = useState([]);
  const [isStreaming, setIsStreaming] = useState(false);

  // Deletion Modal state
  const [deleteModalDocId, setDeleteModalDocId] = useState(null);

  // PDF Viewer & Citation Jump state
  const [pdfViewOpen, setPdfViewOpen] = useState(false);
  const [activePdfPage, setActivePdfPage] = useState(1);
  const [activeChunkText, setActiveChunkText] = useState("");
  const [activeChunkIndex, setActiveChunkIndex] = useState(null);

  const [loading, setLoading] = useState(true);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [searching, setSearching] = useState(false);
  const [chunkingId, setChunkingId] = useState(null);
  const [embeddingId, setEmbeddingId] = useState(null);
  const [toast, setToast] = useState({ type: "", message: "" });

  const [thinkingStep, setThinkingStep] = useState(0);

  const messagesEndRef = useRef(null);
  const abortControllerRef = useRef(null);
  const activeRequestVersionRef = useRef(0);
  const queryInputRef = useRef(null);

  // Pulse sequence timer for active search grounding
  useEffect(() => {
    let interval;
    if (searching) {
      setThinkingStep(1);
      interval = setInterval(() => {
        setThinkingStep((prev) => {
          if (prev < 4) return prev + 1;
          return prev;
        });
      }, 1200);
    } else {
      setThinkingStep(0);
    }
    return () => clearInterval(interval);
  }, [searching]);

  // Scroll to bottom on dialogue changes, loading changes, and token increments
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, streamingText, searching]);

  const fetchDocs = async (showLoader = false) => {
    if (showLoader) setLoading(true);
    try {
      const data = await getDocuments();
      if (data && data.success) {
        setDocuments(data.documents);

        // Re-sync active document
        if (selectedDoc) {
          const updatedSelected = data.documents.find(d => d._id === selectedDoc._id);
          if (updatedSelected) {
            setSelectedDoc(updatedSelected);
          } else {
            // Document was deleted
            setSelectedDoc(null);
            setActiveSession(null);
            setMessages([]);
          }
        }
      }
    } catch (err) {
      console.error(err);
      showToast("error", "Failed to retrieve documents list.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDocs(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Fetch document chunks for the Knowledge Graph structure using existing endpoints
  const fetchChunksForGraph = async (docId) => {
    if (!docId) return;
    setLoadingGraph(true);
    try {
      const response = await API.get(`/documents/${docId}/chunks`);
      if (response && response.data && Array.isArray(response.data.chunks)) {
        setDocChunks(response.data.chunks);
        setSelectedGraphCategory(null);
        setSelectedGraphChunk(null);
      }
    } catch (err) {
      console.error("Error retrieving document chunks for visual graph:", err);
      showToast("error", "Failed to compile document knowledge structure.");
    } finally {
      setLoadingGraph(false);
    }
  };

  // Perform heuristic semantic topic grouping on chunks depending on doc type
  const graphData = useMemo(() => {
    if (!docChunks || docChunks.length === 0) return {};

    const name = (selectedDoc?.originalFileName || selectedDoc?.title || "").toLowerCase();

    // Heuristics for classifications
    const isResume = name.includes("resume") || name.includes("cv") || name.includes("profile");
    const isPaper = name.includes("paper") || name.includes("research") || name.includes("thesis") || name.includes("journal");

    let categories = {};

    if (isResume) {
      categories = {
        "Skills & Expertise": [],
        "Projects & Research": [],
        "Professional Experience": [],
        "Education & Certifications": [],
        "General Profile": []
      };
    } else if (isPaper) {
      categories = {
        "Abstract & Introduction": [],
        "Literature & Background": [],
        "Methodology & Approach": [],
        "Results & Evaluation": [],
        "Conclusion & Future Work": []
      };
    } else {
      categories = {
        "Introduction & Overview": [],
        "Core Concepts & Analysis": [],
        "Case Studies & Projects": [],
        "Conclusions & Summaries": [],
        "Supporting Information": []
      };
    }

    docChunks.forEach((chunk) => {
      const text = (chunk.chunkText || "").toLowerCase();
      let assigned = false;

      if (isResume) {
        if (text.includes("skill") || text.includes("language") || text.includes("expert") || text.includes("technolog")) {
          categories["Skills & Expertise"].push(chunk);
          assigned = true;
        } else if (text.includes("project") || text.includes("portfolio") || text.includes("build")) {
          categories["Projects & Research"].push(chunk);
          assigned = true;
        } else if (text.includes("experience") || text.includes("work") || text.includes("job") || text.includes("employ") || text.includes("role")) {
          categories["Professional Experience"].push(chunk);
          assigned = true;
        } else if (text.includes("educat") || text.includes("degree") || text.includes("university") || text.includes("certificat") || text.includes("course")) {
          categories["Education & Certifications"].push(chunk);
          assigned = true;
        }
      } else if (isPaper) {
        if (text.includes("intro") || text.includes("abstract") || text.includes("overview") || text.includes("background")) {
          categories["Abstract & Introduction"].push(chunk);
          assigned = true;
        } else if (text.includes("literature") || text.includes("related work") || text.includes("previous") || text.includes("cite")) {
          categories["Literature & Background"].push(chunk);
          assigned = true;
        } else if (text.includes("method") || text.includes("approach") || text.includes("design") || text.includes("algorithm") || text.includes("dataset")) {
          categories["Methodology & Approach"].push(chunk);
          assigned = true;
        } else if (text.includes("result") || text.includes("discuss") || text.includes("evaluat") || text.includes("find") || text.includes("analysis")) {
          categories["Results & Evaluation"].push(chunk);
          assigned = true;
        } else if (text.includes("conclud") || text.includes("conclusion") || text.includes("future work") || text.includes("summary")) {
          categories["Conclusion & Future Work"].push(chunk);
          assigned = true;
        }
      } else {
        if (text.includes("intro") || text.includes("overview") || text.includes("abstract") || text.includes("about") || text.includes("background")) {
          categories["Introduction & Overview"].push(chunk);
          assigned = true;
        } else if (text.includes("concept") || text.includes("core") || text.includes("analys") || text.includes("theory") || text.includes("framework")) {
          categories["Core Concepts & Analysis"].push(chunk);
          assigned = true;
        } else if (text.includes("project") || text.includes("case") || text.includes("study") || text.includes("implement") || text.includes("application")) {
          categories["Case Studies & Projects"].push(chunk);
          assigned = true;
        } else if (text.includes("conclu") || text.includes("summar") || text.includes("end") || text.includes("outcome") || text.includes("result")) {
          categories["Conclusions & Summaries"].push(chunk);
          assigned = true;
        }
      }

      if (!assigned) {
        const ratio = chunk.chunkIndex / docChunks.length;
        const keys = Object.keys(categories);
        if (keys.length > 0) {
          const catIndex = Math.min(Math.floor(ratio * keys.length), keys.length - 1);
          categories[keys[catIndex]].push(chunk);
        }
      }
    });

    // Prune category keys with zero matching chunks
    const filteredCategories = {};
    Object.keys(categories).forEach((key) => {
      if (categories[key].length > 0) {
        filteredCategories[key] = categories[key];
      }
    });

    return filteredCategories;
  }, [docChunks, selectedDoc]);

  const fetchSessions = async (docId, selectFirst = false) => {
    if (!docId) return;
    setLoadingSessions(true);
    try {
      const data = await getChatSessions(docId);
      if (data && data.success) {
        setChatSessions(data.sessions);
        if (data.sessions.length > 0) {
          if (selectFirst) {
            handleSelectSession(data.sessions[0]);
          }
        } else if (selectFirst) {
          // Auto-create a default chat session so the user goes straight to active chat!
          const autoTitle = "Initial Conversation";
          const newSessionRes = await createChatSession(docId, autoTitle);
          if (newSessionRes && newSessionRes.success) {
            setChatSessions([newSessionRes.session]);
            handleSelectSession(newSessionRes.session);
          }
        }
      }
    } catch (err) {
      console.error(err);
      showToast("error", "Failed to load conversations.");
    } finally {
      setLoadingSessions(false);
    }
  };

  const fetchMessages = async (sessionId) => {
    if (!sessionId) return;
    setLoadingMessages(true);
    try {
      const data = await getSessionMessages(sessionId);
      if (data && data.success) {
        setMessages(data.messages);
      }
    } catch (err) {
      console.error(err);
      showToast("error", "Failed to load conversation history.");
    } finally {
      setLoadingMessages(false);
    }
  };

  const showToast = (type, message) => {
    setToast({ type, message });
    setTimeout(() => {
      setToast({ type: "", message: "" });
    }, 4500);
  };

  const handleUploadSuccess = (newDoc) => {
    showToast("success", `Document "${newDoc.originalFileName}" uploaded successfully!`);
    fetchDocs();
  };

  const handleGenerateChunks = async (docId) => {
    setChunkingId(docId);
    showToast("info", "Starting text segmentation chunking...");
    try {
      const response = await generateChunks(docId);
      if (response && response.success) {
        showToast("success", `Chunks generated successfully! Segment count: ${response.chunkCount}`);
      }
    } catch (err) {
      console.error(err);
      showToast("error", err.response?.data?.message || "Failed to segment document text.");
    } finally {
      setChunkingId(null);
      await fetchDocs();
    }
  };

  const handleGenerateEmbeddings = async (docId) => {
    setEmbeddingId(docId);
    showToast("info", "Computing text embeddings via Google Gemini API...");
    try {
      const response = await generateEmbeddings(docId);
      if (response && response.success) {
        showToast("success", `Embeddings generated successfully! Processed: ${response.processedCount}`);
      }
    } catch (err) {
      console.error(err);
      showToast("error", err.response?.data?.message || "Failed to generate vector embeddings.");
    } finally {
      setEmbeddingId(null);
      await fetchDocs();
    }
  };

  const handleSelectDoc = (doc) => {
    // Knowledge Graph only activates after chunk generation completes
    const hasChunks = ["chunked", "embedding", "embedded"].includes(doc.processingStage) || doc.chunkCount > 0;
    if (!hasChunks) {
      showToast("info", "Please generate chunks first to activate this document.");
      return;
    }

    if (selectedDoc?._id === doc._id) {
      // Skip redundant resets if already selected, just focus query input
      setTimeout(() => {
        queryInputRef.current?.focus();
      }, 150);
      return;
    }

    setSelectedDoc(doc);
    setActiveSession(null);
    setMessages([]);
    setChatSessions([]);
    setStreamingText("");
    setStreamingSources([]);
    setStreamingScores([]);
    setIsStreaming(false);
    setHighlightedSource(null);
    setPdfViewOpen(false);
    setActivePdfPage(1);
    setActiveChunkText("");
    setActiveChunkIndex(null);

    const isReady = doc.processingStage === "embedded";
    if (isReady) {
      setActiveTab("chat");
      fetchSessions(doc._id, true);
      fetchChunksForGraph(doc._id);
    } else {
      setActiveTab("graph");
      fetchChunksForGraph(doc._id);
    }

    setTimeout(() => {
      queryInputRef.current?.focus();
    }, 150);
  };

  // Delete document action handlers
  const handleDeleteClick = (docId) => {
    setDeleteModalDocId(docId);
  };

  const handleDeleteCancel = () => {
    setDeleteModalDocId(null);
  };

  const handleDeleteConfirm = async () => {
    if (!deleteModalDocId) return;

    const docId = deleteModalDocId;
    setDeleteModalDocId(null); // Close modal

    // Optimistic UI state backup
    const backupDocs = [...documents];

    // Optimistic UI removal
    setDocuments((prev) => prev.filter(d => d._id !== docId));
    if (selectedDoc?._id === docId) {
      setSelectedDoc(null);
      setActiveSession(null);
      setMessages([]);
      setChatSessions([]);
    }

    showToast("info", "Purging document and cascading files...");

    try {
      const response = await deleteDocument(docId);
      if (response && response.success) {
        showToast("success", "Document successfully deleted.");
        // sync from server database
        await fetchDocs();
      } else {
        throw new Error("Purge request returned failed code.");
      }
    } catch (err) {
      console.error(err);
      // rollback UI state on error
      setDocuments(backupDocs);
      showToast("error", err.response?.data?.message || "Failed to delete document from index.");
    }
  };

  const handleCreateSession = async (e) => {
    e.preventDefault();
    if (!selectedDoc) return;

    const title = newSessionTitle.trim() || `Conversation ${chatSessions.length + 1}`;
    try {
      const response = await createChatSession(selectedDoc._id, title);
      if (response && response.success) {
        showToast("success", "Conversation initialized!");
        setNewSessionTitle("");
        await fetchSessions(selectedDoc._id);
        handleSelectSession(response.session);
      }
    } catch (err) {
      console.error(err);
      showToast("error", "Failed to create conversation.");
    }
  };

  const handleSelectSession = (session) => {
    setActiveSession(session);
    setMessages([]);
    setStreamingText("");
    setStreamingSources([]);
    setStreamingScores([]);
    setIsStreaming(false);
    setHighlightedSource(null);
    setPdfViewOpen(false);
    setActivePdfPage(1);
    setActiveChunkText("");
    setActiveChunkIndex(null);
    fetchMessages(session._id);
  };

  const handleSendMessage = async (e) => {
    if (e) e.preventDefault();
    if (!activeSession || !query.trim()) return;

    // Increment request version ID to ignore any stale out-of-order responses
    const newVersion = activeRequestVersionRef.current + 1;
    activeRequestVersionRef.current = newVersion;

    // Abort the previous running request if any
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
      console.log("Aborted previous request");
    }

    const userQuestion = query;
    setQuery("");
    setSearching(true);
    setIsStreaming(true);
    setStreamingText("");
    setStreamingSources([]);
    setStreamingScores([]);
    setHighlightedSource(null);

    // Push the user bubble immediately
    setMessages((prev) => [...prev, { role: "user", content: userQuestion }]);

    // Create a new AbortController for request cancellation
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      await streamSessionQuestion(
        activeSession._id,
        userQuestion,
        // onMetadata
        (sources, similarityScores) => {
          if (newVersion !== activeRequestVersionRef.current) return;
          setStreamingSources(sources);
          setStreamingScores(similarityScores);
          setSearching(false);
        },
        // onToken
        (token) => {
          if (newVersion !== activeRequestVersionRef.current) return;
          setStreamingText((prev) => prev + token);
        },
        // onDone
        async () => {
          if (newVersion !== activeRequestVersionRef.current) return;
          abortControllerRef.current = null;
          setIsStreaming(false);
          await fetchMessages(activeSession._id);
          setStreamingText("");
          setStreamingSources([]);
          setStreamingScores([]);
          fetchSessions(selectedDoc._id);
        },
        // onError
        (err) => {
          if (err.name === "AbortError" || String(err).includes("AbortError")) {
            console.log("Request was aborted, suppressing error toast");
            return;
          }
          if (newVersion !== activeRequestVersionRef.current) return;
          abortControllerRef.current = null;
          setIsStreaming(false);
          setSearching(false);
          setQuery(userQuestion); // Restore user question so they don't lose it
          showToast("error", err.message || "Incremental streaming interrupted.");
        },
        controller.signal
      );
    } catch (err) {
      if (err.name === "AbortError" || String(err).includes("AbortError")) {
        console.log("Request was aborted, suppressing error toast");
        return;
      }
      if (newVersion !== activeRequestVersionRef.current) return;
      abortControllerRef.current = null;
      setIsStreaming(false);
      setSearching(false);
      setQuery(userQuestion); // Restore user question so they don't lose it
      showToast("error", "Failed to compile stream reader.");
    }
  };

  const handleQuickPrompt = (promptText) => {
    setQuery(promptText);
  };

  const handleSourceHighlight = (index) => {
    setHighlightedSource(index);
    const element = document.getElementById(`source-chunk-${index}`);
    if (element) {
      element.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    const source = currentSources[index];
    if (source) {
      setActivePdfPage(source.pageNumber || 1);
      setActiveChunkText(source.chunkText || "");
      setActiveChunkIndex(source.chunkIndex !== undefined ? source.chunkIndex : index);
      setPdfViewOpen(true);
    }
  };

  // Hover Bubble actions
  const handleSaveAsMarkdown = (content) => {
    const blob = new Blob([content], { type: "text/markdown;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `NoteHive-AI-Response-${new Date().toISOString().slice(0, 10)}.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast("success", "Response saved as Markdown study note!");
  };

  const handleScrollToCitations = () => {
    const element = document.getElementById("citations-section");
    if (element) {
      element.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  if (!token) {
    return <Navigate to="/login" replace />;
  }

  const currentSources = isStreaming ? streamingSources : (() => {
    const lastAssistantMsg = [...messages].reverse().find(m => m.role === "assistant" && m.sources && m.sources.length > 0);
    return lastAssistantMsg ? lastAssistantMsg.sources : [];
  })();

  // Render RAG thinking step timeline sequence
  const renderThinkingTimeline = () => {
    const steps = [
      { id: 1, text: "Searching Ingested Records...", icon: "🔍" },
      { id: 2, text: "Retrieving Vector Context...", icon: "⚡" },
      { id: 3, text: "Grounding Sources Accuracy...", icon: "💎" },
      { id: 4, text: "Synthesizing response...", icon: "✍️" },
    ];

    return (
      <div className="flex flex-col gap-3.5 py-3 w-[260px] select-none font-semibold">
        {steps.map((step) => {
          const isActive = thinkingStep === step.id;
          const isDone = thinkingStep > step.id;
          return (
            <div key={step.id} className="flex items-center gap-3 transition-all duration-300">
              <span className={`h-5.5 w-5.5 rounded-full flex items-center justify-center text-[10px] border shrink-0 ${isDone
                  ? "bg-nh-success/15 border-nh-success text-nh-success"
                  : isActive
                    ? "bg-nh-accent-soft border-nh-accent text-nh-accent animate-pulse"
                    : "bg-nh-surface-2 border-nh-border text-nh-muted opacity-50"
                }`}>
                {isDone ? "✓" : step.icon}
              </span>
              <span className={`text-xs transition-colors duration-300 ${isDone
                  ? "text-nh-muted line-through font-normal"
                  : isActive
                    ? "text-nh-accent font-bold"
                    : "text-nh-muted opacity-50"
                }`}>
                {step.text}
              </span>
            </div>
          );
        })}
      </div>
    );
  };

  // Determine density-based classes for chat wrapper
  let densityContainerClass = "p-8 gap-6 h-[550px] md:h-[620px] overflow-y-auto flex flex-col shadow-nh-soft border border-nh-border bg-nh-surface/65 backdrop-blur-md rounded-nh-lg";
  if (density === "compact") {
    densityContainerClass = "p-4 gap-4.5 h-[550px] md:h-[620px] overflow-y-auto flex flex-col shadow-nh-soft border border-nh-border bg-nh-surface/65 backdrop-blur-md rounded-nh-lg";
  } else if (density === "spacious") {
    densityContainerClass = "p-10 gap-8 h-[550px] md:h-[620px] overflow-y-auto flex flex-col shadow-nh-soft border border-nh-border bg-nh-surface/65 backdrop-blur-md rounded-nh-lg";
  }

  // Determine layouts columns based on preset configurations
  let sidebarColSpan = "md:col-span-4";
  let chatColSpan = "md:col-span-8";

  if (!focusMode && !zenMode) {
    if (pdfViewOpen) {
      sidebarColSpan = "md:col-span-3";
      if (layoutMode === "compact") chatColSpan = "md:col-span-4";
      else if (layoutMode === "balanced") chatColSpan = "md:col-span-4";
      else if (layoutMode === "wide") chatColSpan = "md:col-span-3";
    } else {
      if (layoutMode === "compact") {
        sidebarColSpan = "md:col-span-3";
        chatColSpan = "md:col-span-9";
      } else if (layoutMode === "balanced") {
        sidebarColSpan = "md:col-span-4";
        chatColSpan = "md:col-span-8";
      } else if (layoutMode === "wide") {
        sidebarColSpan = "md:col-span-5";
        chatColSpan = "md:col-span-7";
      }
    }
  } else {
    // Focus Mode or Zen Mode active: Left sidebars completely collapsed
    sidebarColSpan = "hidden";
    chatColSpan = pdfViewOpen ? "md:col-span-7" : "md:col-span-12";
  }

  // Spotlight mouse calculate helper
  const handleMouseMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    e.currentTarget.style.setProperty("--x", `${x}px`);
    e.currentTarget.style.setProperty("--y", `${y}px`);
  };

  return (
    <div className={`nh-container py-8 md:py-12 animate-fade-in relative min-h-[85vh] transition-all duration-300 ${zenMode ? "max-w-[1000px] px-4" : ""}`}>
      {/* Toast Notification HUD */}
      {toast.message && (
        <div
          className={`fixed bottom-6 right-6 z-50 p-4 rounded-nh shadow-nh border max-w-sm flex items-start gap-3 backdrop-blur-md transition-all duration-300 transform translate-y-0 ${toast.type === "success"
              ? "bg-nh-surface/90 border-nh-success/40 text-nh-success shadow-[0_8px_30px_rgba(74,124,89,0.15)]"
              : toast.type === "error"
                ? "bg-nh-surface/90 border-nh-danger/40 text-nh-danger shadow-[0_8px_30px_rgba(169,68,66,0.15)]"
                : "bg-nh-surface/90 border-nh-accent/40 text-nh-accent shadow-[0_8px_30px_rgba(154,123,98,0.15)]"
            }`}
        >
          {toast.type === "success" ? (
            <FaCheckCircle className="shrink-0 mt-0.5 text-lg" />
          ) : toast.type === "error" ? (
            <FaExclamationCircle className="shrink-0 mt-0.5 text-lg" />
          ) : (
            <FaBrain className="shrink-0 mt-0.5 text-lg animate-pulse" />
          )}
          <div>
            <p className="text-sm font-semibold leading-tight capitalize">
              {toast.type === "info" ? "AI Pipeline" : toast.type}
            </p>
            <p className="text-xs text-nh-muted mt-1 leading-snug">{toast.message}</p>
          </div>
        </div>
      )}

      {/* Luxury Display Header - Hidden completely inside distraction-free Zen Mode */}
      {!zenMode && (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-10 pb-6 border-b border-nh-border animate-fade-in">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5 text-nh-accent">
              <FaBrain className="text-3xl animate-pulse" />
              <span className="text-xs font-bold uppercase tracking-[0.2em]">NoteHive Intelligent Labs</span>
            </div>
            <h2 className="font-display text-4xl md:text-5xl text-nh-text">
              Welcome back, <span className="text-nh-accent font-bold">{localStorage.getItem("username") || "Vedant"}</span> 👋
            </h2>
            <p className="text-base text-nh-muted max-w-3xl leading-relaxed">
              Explore your ingested academic source documents and interact with your custom knowledge base inside a premium study RAG workspace.
            </p>
          </div>
        </div>
      )}

      {/* Outer Grid Layout (Collapse side documents bar completely on Focus or Zen Mode) */}
      <div className={`grid grid-cols-1 ${(focusMode || zenMode) ? "" : "lg:grid-cols-[minmax(320px,_30%)_1fr]"} gap-8 items-start`}>

        {/* Left Column - Upload + Document List (Hidden inside Focus / Zen Mode) */}
        {!focusMode && !zenMode && (
          <div className="space-y-8 animate-fade-in">
            <UploadCard onUploadSuccess={handleUploadSuccess} />

            {/* Ingested List Card */}
            <div className="nh-card p-6 flex flex-col border border-nh-border/30 shadow-nh-soft">
              <h3 className="font-display text-2xl text-nh-text mb-2">Ingested Documents</h3>
              <p className="text-xs text-nh-muted mb-6">
                Select an embedded document to begin stateful RAG conversing.
              </p>

              {loading ? (
                <div className="flex flex-col gap-4">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="nh-card p-5 nh-shimmer animate-pulse space-y-4 border border-nh-border/30 rounded-nh">
                      <div className="h-4 bg-nh-border-strong rounded-full w-2/3"></div>
                      <div className="h-3 bg-nh-border-strong rounded-full w-1/3"></div>
                      <div className="flex gap-2 pt-2">
                        <div className="h-8 bg-nh-border-strong rounded-nh flex-1"></div>
                        <div className="h-8 bg-nh-border-strong rounded-nh-sm w-10"></div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : documents.length === 0 ? (
                <div className="text-center py-12 px-6 rounded-nh border border-dashed border-nh-border bg-nh-surface-2/15 shadow-inner animate-fade-in relative overflow-hidden">
                  <div className="pointer-events-none absolute -right-24 -top-24 h-48 w-48 rounded-full bg-nh-accent-soft blur-3xl opacity-40 animate-pulse" />

                  <FaRegQuestionCircle className="mx-auto text-5xl text-nh-accent animate-pulse mb-4" />
                  <h4 className="font-display text-xl text-nh-text font-bold mb-2">Initialize Workspace</h4>
                  <p className="text-xs text-nh-muted max-w-[280px] mx-auto leading-relaxed mb-6">
                    Upload your first document to start an AI-powered conversation.
                  </p>

                  <div className="space-y-4 text-left text-xs text-nh-primary-deep max-w-[250px] mx-auto border-t border-nh-border/50 pt-5 select-none font-semibold">
                    <div className="flex items-start gap-3">
                      <span className="h-5 w-5 shrink-0 rounded-full bg-nh-surface-2 border border-nh-border flex items-center justify-center font-bold text-[10px]">1</span>
                      <div>
                        <p className="font-bold">Ingest Document</p>
                        <p className="text-[10px] text-nh-muted leading-snug font-normal">File uploads and converts text synchronously.</p>
                      </div>
                    </div>
                    <div className="flex items-start gap-3">
                      <span className="h-5 w-5 shrink-0 rounded-full bg-nh-surface-2 border border-nh-border flex items-center justify-center font-bold text-[10px]">2</span>
                      <div>
                        <p className="font-bold">Segment Chunks</p>
                        <p className="text-[10px] text-nh-muted leading-snug font-normal">Text parses into overlapping context blocks.</p>
                      </div>
                    </div>
                    <div className="flex items-start gap-3">
                      <span className="h-5 w-5 shrink-0 rounded-full bg-nh-surface-2 border border-nh-border flex items-center justify-center font-bold text-[10px]">3</span>
                      <div>
                        <p className="font-bold">Compute Embeddings</p>
                        <p className="text-[10px] text-nh-muted leading-snug font-normal">Vectors map into multidimensional coordinate maps.</p>
                      </div>
                    </div>
                    <div className="flex items-start gap-3">
                      <span className="h-5 w-5 shrink-0 rounded-full bg-nh-success/15 border border-nh-success/30 flex items-center justify-center font-bold text-[10px] text-nh-success">4</span>
                      <div>
                        <p className="font-bold text-nh-success">Grounded RAG Chat</p>
                        <p className="text-[10px] text-nh-muted leading-snug font-normal">Gemini streams multi-turn verifiably cited responses.</p>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-4 max-h-[480px] overflow-y-auto pr-1">
                  {documents.map((doc) => (
                    <DocumentCard
                      key={doc._id}
                      doc={doc}
                      isSelected={selectedDoc?._id === doc._id}
                      onSelect={handleSelectDoc}
                      onGenerateChunks={handleGenerateChunks}
                      onGenerateEmbeddings={handleGenerateEmbeddings}
                      onDelete={handleDeleteClick}
                      chunkingId={chunkingId}
                      embeddingId={embeddingId}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Right Column - Chat Sessions Sidebar + Conversations Workspace */}
        <div className="w-full min-w-0">
          {selectedDoc ? (
            <div className="flex flex-col gap-6 animate-fade-in">

              {/* Reading settings HUD Floating Control bar */}
              <div className="nh-card p-4 border border-nh-border/30 shadow-nh-soft">
                <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 select-none">
                  <div className="flex flex-wrap items-center gap-3">
                    {/* View Switcher Segmented Controller Tab */}
                    <div className="flex items-center gap-1 bg-nh-surface-2 border border-nh-border rounded px-2.5 py-1">
                      <span className="text-[10px] font-bold text-nh-muted uppercase mr-1.5 flex items-center gap-1">
                        <FaExchangeAlt className="text-[9px] opacity-75" />
                        <span>View Mode:</span>
                      </span>
                      {["chat", "graph"].map((tb) => {
                        const isChat = tb === "chat";
                        const isEmbedded = selectedDoc && selectedDoc.processingStage === "embedded";
                        const isDisabled = isChat && !isEmbedded;

                        return (
                          <button
                            key={tb}
                            type="button"
                            disabled={isDisabled}
                            onClick={() => {
                              if (tb === "graph" && docChunks.length === 0) {
                                fetchChunksForGraph(selectedDoc._id);
                              }
                              setActiveTab(tb);
                            }}
                            className={`px-2.5 py-0.5 text-[10px] font-bold rounded capitalize transition-colors ${isDisabled
                                ? "opacity-40 cursor-not-allowed text-nh-muted"
                                : activeTab === tb
                                  ? "bg-nh-accent text-white"
                                  : "text-nh-muted hover:text-nh-text cursor-pointer"
                              }`}
                            title={
                              isDisabled
                                ? "Chat activates only after vector embeddings are computed"
                                : tb === "graph"
                                  ? "Structural Knowledge Graph View"
                                  : "Conversational Chat View"
                            }
                          >
                            {tb}
                          </button>
                        );
                      })}

                    </div>

                    {/* Reading Mode Toggle */}
                    <button
                      type="button"
                      onClick={() => setReadingMode(!readingMode)}
                      className={`px-3 py-1.5 text-xs font-bold rounded border transition-colors flex items-center gap-1.5 cursor-pointer ${readingMode
                          ? "bg-nh-accent-soft border-nh-accent text-nh-primary-deep"
                          : "bg-nh-surface-2 border-nh-border text-nh-muted hover:border-nh-accent/30"
                        }`}
                      title="Toggle Reading Mode for larger sizes and spacious text line intervals"
                    >
                      <FaBookOpen className="text-xs" />
                      <span>Reading Mode: {readingMode ? "Active" : "Standard"}</span>
                    </button>

                    {/* Font Size select */}
                    <div className="flex items-center gap-1 bg-nh-surface-2 border border-nh-border rounded px-2.5 py-1">
                      <span className="text-[10px] font-bold text-nh-muted uppercase mr-1.5">Font Size:</span>
                      {["small", "medium", "large"].map((sz) => (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => setReadingSize(sz)}
                          className={`px-2 py-0.5 text-[10px] font-bold rounded capitalize cursor-pointer transition-colors ${readingSize === sz
                              ? "bg-nh-accent text-white"
                              : "text-nh-muted hover:text-nh-text"
                            }`}
                        >
                          {sz}
                        </button>
                      ))}
                    </div>

                    {/* Gap Padding Density select */}
                    <div className="flex items-center gap-1 bg-nh-surface-2 border border-nh-border rounded px-2.5 py-1">
                      <span className="text-[10px] font-bold text-nh-muted uppercase mr-1.5">Density:</span>
                      {["compact", "comfortable", "spacious"].map((ds) => (
                        <button
                          key={ds}
                          type="button"
                          onClick={() => setDensity(ds)}
                          className={`px-2 py-0.5 text-[10px] font-bold rounded capitalize cursor-pointer transition-colors ${density === ds
                              ? "bg-nh-accent text-white"
                              : "text-nh-muted hover:text-nh-text"
                            }`}
                        >
                          {ds}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Resizable Layout Presets and Focus / Zen Modes */}
                  <div className="flex items-center gap-3">
                    {!focusMode && !zenMode && (
                      <div className="flex items-center gap-1 bg-nh-surface-2 border border-nh-border rounded px-2.5 py-1">
                        <span className="text-[10px] font-bold text-nh-muted uppercase mr-1.5">Split Layout:</span>
                        {["compact", "balanced", "wide"].map((lay) => (
                          <button
                            key={lay}
                            type="button"
                            onClick={() => setLayoutMode(lay)}
                            className={`px-2 py-0.5 text-[10px] font-bold rounded capitalize cursor-pointer transition-colors ${layoutMode === lay
                                ? "bg-nh-accent text-white"
                                : "text-nh-muted hover:text-nh-text"
                              }`}
                            title={`Resize columns sidebar ratio: ${lay}`}
                          >
                            {lay}
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Focus Mode button */}
                    {!zenMode && (
                      <button
                        type="button"
                        onClick={() => setFocusMode(!focusMode)}
                        className={`px-3 py-1.5 text-xs font-bold rounded border transition-colors flex items-center gap-1.5 cursor-pointer ${focusMode
                            ? "bg-nh-primary text-white border-nh-primary"
                            : "bg-nh-surface-2 border-nh-border text-nh-muted hover:border-nh-accent/30"
                          }`}
                        title="Toggle Focus Mode to maximize the conversation view and collapse document menus"
                      >
                        <FaSlidersH className="text-xs" />
                        <span>{focusMode ? "Exit Focus" : "Focus Mode"}</span>
                      </button>
                    )}

                    {/* Zen Reading Mode button */}
                    <button
                      type="button"
                      onClick={() => {
                        setFocusMode(false);
                        setZenMode(!zenMode);
                      }}
                      className={`px-3 py-1.5 text-xs font-bold rounded border transition-colors flex items-center gap-1.5 cursor-pointer ${zenMode
                          ? "bg-nh-primary text-white border-nh-primary animate-pulse shadow-[0_0_12px_rgba(122,92,69,0.3)]"
                          : "bg-nh-surface-2 border-nh-border text-nh-muted hover:border-nh-accent/30"
                        }`}
                      title="Toggle Distraction-free Zen Reading Mode (Press ESC to exit)"
                    >
                      <FaBookOpen className="text-xs" />
                      <span>{zenMode ? "Exit Zen (ESC)" : "Zen Mode"}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Tab Selector Rendering view logic */}
              {activeTab === "graph" ? (
                /* Interactive Knowledge Graph View Pane */
                <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start animate-fade-in w-full">
                  {/* SVG Orbital Canvas */}
                  <div className="xl:col-span-2 nh-card p-6 flex flex-col items-center justify-center border border-nh-border bg-nh-surface/65 backdrop-blur-md relative h-[580px] overflow-hidden">
                    <div className="absolute top-4 left-6 select-none">
                      <h3 className="font-display text-2xl text-nh-text font-bold">Structural Knowledge Map</h3>
                      <p className="text-xs text-nh-muted">Interactive categories classification and chunk relationships</p>
                    </div>

                    {loadingGraph ? (
                      <div className="flex flex-col items-center justify-center gap-4 select-none">
                        <div className="h-10 w-10 border-4 border-nh-accent border-t-transparent rounded-full animate-spin"></div>
                        <p className="text-xs text-nh-muted font-bold uppercase tracking-wider animate-pulse">Scanning knowledge nodes...</p>
                      </div>
                    ) : docChunks.length === 0 ? (
                      <div className="text-center py-12 px-6 max-w-sm space-y-4 select-none">
                        <FaBrain className="mx-auto text-5xl text-nh-accent animate-pulse" />
                        <h4 className="font-display text-xl text-nh-text font-bold">Initialize Document Chunks</h4>
                        <p className="text-xs text-nh-muted leading-relaxed">
                          Please run text segment segmentation chunking and Gemini embeddings computation inside the Ingested Documents panel to view this visual structural mapping.
                        </p>
                      </div>
                    ) : (
                      /* The Lightweight SVG Visualizer */
                      <svg viewBox="0 0 800 500" className="w-full h-full max-h-[460px]">
                        {/* Glowing orbit paths */}
                        <circle cx="400" cy="250" r="160" fill="none" stroke="var(--nh-border-strong)" strokeWidth="1" strokeDasharray="5 5" className="opacity-40" />

                        <defs>
                          <radialGradient id="root-glow" cx="50%" cy="50%" r="50%">
                            <stop offset="0%" stopColor="var(--nh-accent)" stopOpacity="0.25" />
                            <stop offset="100%" stopColor="var(--nh-accent)" stopOpacity="0" />
                          </radialGradient>
                        </defs>
                        <circle cx="400" cy="250" r="85" fill="url(#root-glow)" />

                        {/* Central Root Node (Document) */}
                        <g className="cursor-pointer transition-transform duration-300 hover:scale-105 select-none">
                          <circle cx="400" cy="250" r="42" fill="var(--nh-surface-2)" stroke="var(--nh-accent)" strokeWidth="2.5" className="shadow-md" />
                          <FaBrain className="text-nh-accent text-2xl" style={{ transform: "translate(388px, 238px)" }} />
                          <text x="400" y="315" textAnchor="middle" className="text-[10px] font-bold fill-nh-text uppercase tracking-wider select-none font-sans">
                            {(selectedDoc.originalFileName || selectedDoc.title).length > 25
                              ? (selectedDoc.originalFileName || selectedDoc.title).slice(0, 22) + "..."
                              : (selectedDoc.originalFileName || selectedDoc.title)}
                          </text>
                        </g>

                        {/* Orbiting Category Nodes */}
                        {Object.keys(graphData).map((catName, idx, arr) => {
                          const angle = (idx * 2 * Math.PI) / arr.length;
                          const radius = 160;
                          const cx = 400 + Math.cos(angle) * radius;
                          const cy = 250 + Math.sin(angle) * radius;
                          const isSelected = selectedGraphCategory === catName;
                          const count = graphData[catName]?.length || 0;

                          return (
                            <g
                              key={catName}
                              onClick={() => {
                                setSelectedGraphCategory(catName);
                                setSelectedGraphChunk(null);
                              }}
                              className="cursor-pointer group/node select-none"
                            >
                              {/* Path line from center to Category */}
                              <line x1="400" y1="250" x2={cx} y2={cy} stroke={isSelected ? "var(--nh-accent)" : "var(--nh-border)"} strokeWidth={isSelected ? "2" : "1.2"} strokeDasharray={isSelected ? "none" : "4 3"} className="transition-all duration-300" />

                              {/* Category circle */}
                              <circle
                                cx={cx}
                                cy={cy}
                                r="30"
                                fill={isSelected ? "var(--nh-accent-soft)" : "var(--nh-surface-2)"}
                                stroke={isSelected ? "var(--nh-accent)" : "var(--nh-border-strong)"}
                                strokeWidth={isSelected ? "2.5" : "1.5"}
                                className="transition-all duration-300 group-hover/node:scale-110 shadow-sm"
                              />

                              <text x={cx} y={cy - 4} textAnchor="middle" className={`text-[10px] font-bold select-none transition-colors duration-300 ${isSelected ? "fill-nh-primary-deep" : "fill-nh-text"}`}>
                                {catName.split(" ")[0]}
                              </text>
                              <text x={cx} y={cy + 8} textAnchor="middle" className="text-[9px] fill-nh-accent font-bold select-none">
                                {count} Nodes
                              </text>

                              {/* Text label floating */}
                              <text x={cx} y={cy + 45} textAnchor="middle" className={`text-[9px] font-bold select-none uppercase tracking-wider transition-all duration-300 ${isSelected ? "fill-nh-accent scale-105" : "fill-nh-muted opacity-80"}`}>
                                {catName}
                              </text>
                            </g>
                          );
                        })}
                      </svg>
                    )}
                  </div>

                  {/* Knowledge Node Inspector Side Drawer Panel */}
                  <div className="nh-card p-6 flex flex-col border border-nh-border bg-nh-surface/65 backdrop-blur-md h-[580px] overflow-y-auto w-full">
                    <h3 className="font-display text-2xl text-nh-text font-bold mb-1">Knowledge Inspector</h3>
                    <p className="text-xs text-nh-muted mb-6">Select a category node to audit chunk content maps</p>

                    {!selectedGraphCategory ? (
                      <div className="my-auto text-center py-10 select-none">
                        <FaRegQuestionCircle className="mx-auto text-4xl text-nh-accent animate-pulse mb-3" />
                        <p className="text-xs font-bold text-nh-text">No active category selection</p>
                        <p className="text-[10px] text-nh-muted mt-1 leading-normal">Click any orbiting orbital category node to inspect parsed textual segments.</p>
                      </div>
                    ) : (
                      <div className="flex-1 flex flex-col gap-5">
                        <div className="border-b border-nh-border/50 pb-3 flex items-center justify-between">
                          <span className="text-xs font-bold uppercase tracking-wider text-nh-accent">{selectedGraphCategory}</span>
                          <span className="text-[9px] bg-nh-surface-2 border px-2 py-0.5 rounded-full font-bold text-nh-muted border-nh-border">
                            {graphData[selectedGraphCategory]?.length || 0} Chunks
                          </span>
                        </div>

                        {/* Chunks List inside category */}
                        <div className="flex flex-col gap-2 max-h-[200px] overflow-y-auto pr-1 select-none">
                          {graphData[selectedGraphCategory]?.map((chunk, idx) => {
                            const isSelected = selectedGraphChunk?._id === chunk._id;
                            return (
                              <div
                                key={chunk._id}
                                onClick={() => setSelectedGraphChunk(chunk)}
                                className={`p-3 rounded border transition-all duration-200 cursor-pointer flex items-center justify-between text-xs font-bold ${isSelected
                                    ? "bg-nh-accent-soft/30 border-nh-accent text-nh-primary-deep shadow-sm"
                                    : "bg-nh-surface-2/65 hover:border-nh-accent/30 border-nh-border text-nh-text"
                                  }`}
                              >
                                <span>Chunk {(chunk.chunkIndex ?? 0) + 1}</span>
                                <span className="text-[9.5px] font-semibold text-nh-muted">Page {chunk.pageNumber || 1}</span>
                              </div>
                            );
                          })}
                        </div>

                        {/* Selected Chunk Details Inspector */}
                        {selectedGraphChunk ? (
                          <div className="border-t border-nh-border/50 pt-4 flex flex-col gap-4 animate-fade-in flex-1">
                            <div className="flex items-center justify-between select-none">
                              <span className="text-[10px] font-bold text-nh-accent uppercase tracking-wider">Concept Chunk Details</span>
                              <span className="text-[9px] bg-nh-accent-soft/45 px-2 py-0.5 rounded-full border border-nh-accent/20 text-nh-accent font-bold">
                                Page {selectedGraphChunk.pageNumber || 1}
                              </span>
                            </div>

                            <div className="p-3.5 rounded bg-nh-surface-2/45 border border-nh-border max-h-[140px] overflow-y-auto shadow-inner flex-1">
                              <p className="text-[11.5px] leading-relaxed text-nh-text font-normal select-text whitespace-pre-line">
                                {selectedGraphChunk.chunkText}
                              </p>
                            </div>

                            {/* Chunk Actions */}
                            <div className="grid grid-cols-2 gap-2 mt-auto select-none">
                              <button
                                type="button"
                                onClick={() => {
                                  // Jump to PDF Viewer
                                  setActivePdfPage(selectedGraphChunk.pageNumber || 1);
                                  setActiveChunkText(selectedGraphChunk.chunkText || "");
                                  setActiveChunkIndex(selectedGraphChunk.chunkIndex || 0);
                                  setPdfViewOpen(true);
                                  setActiveTab("chat");
                                  showToast("success", "Opened citation inside Source Explorer!");
                                }}
                                className="nh-btn nh-btn-outline justify-center text-[10px] font-bold py-2 border-nh-border-strong hover:bg-nh-accent-soft/20 text-nh-primary"
                              >
                                Open in PDF
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  // Ask AI about concept
                                  const excerpt = selectedGraphChunk.chunkText.length > 50
                                    ? selectedGraphChunk.chunkText.slice(0, 50) + "..."
                                    : selectedGraphChunk.chunkText;
                                  const queryText = `Explain the concept of "${excerpt}" discussed on page ${selectedGraphChunk.pageNumber || 1} in more detail.`;
                                  setQuery(queryText);
                                  setActiveTab("chat");
                                  showToast("info", "Concept pre-populated! Hit Send to query AI.");
                                }}
                                className="nh-btn nh-btn-primary justify-center text-[10px] font-bold py-2"
                              >
                                Ask NoteHive AI
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="my-auto text-center py-6 select-none border-t border-nh-border/40 pt-6">
                            <p className="text-[11px] font-bold text-nh-muted">Select an individual chunk node list item to inspect its exact parsed content and trigger PDF citations jump actions.</p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                /* Core Active Grid layout containing Sessions, Chat, and PDF Viewer */
                <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start w-full">

                  {/* Chat Session Left Sidebar (Hidden completely in Focus or Zen Mode) */}
                  {!focusMode && !zenMode && (
                    <div className={`${sidebarColSpan} nh-card p-5 flex flex-col gap-4 min-h-[520px] transition-all duration-300 border border-nh-border/30 shadow-nh-soft bg-nh-surface/60 backdrop-blur-md`}>
                      <div className="border-b border-nh-border pb-3">
                        <h3 className="font-display text-xl text-nh-text flex items-center gap-2">
                          <FaComments className="text-nh-accent text-lg" />
                          <span>Conversations</span>
                        </h3>
                      </div>

                      {/* Session Creation Field */}
                      <form onSubmit={handleCreateSession} className="flex gap-2">
                        <input
                          type="text"
                          value={newSessionTitle}
                          onChange={(e) => setNewSessionTitle(e.target.value)}
                          placeholder="New conversation..."
                          className="nh-input !p-2.5 !text-xs font-semibold"
                          required
                        />
                        <button
                          type="submit"
                          className="nh-btn nh-btn-primary !p-2.5 shrink-0 bg-gradient-to-r from-nh-primary to-nh-primary-deep shadow-sm"
                          title="Start Conversation"
                        >
                          <FaPlus className="text-xs" />
                        </button>
                      </form>

                      {/* Sessions list */}
                      {loadingSessions ? (
                        <div className="flex flex-col gap-2">
                          {[1, 2, 3].map((i) => (
                            <div key={i} className="h-12 w-full nh-shimmer animate-pulse rounded-nh-sm border border-nh-border/30"></div>
                          ))}
                        </div>
                      ) : chatSessions.length === 0 ? (
                        <div className="text-center py-10 border border-dashed border-nh-border/60 rounded-nh bg-nh-surface-2/20 my-auto p-4 select-none">
                          <FaRegCommentDots className="mx-auto text-4xl text-nh-accent animate-pulse mb-3" />
                          <p className="text-xs font-bold text-nh-text">No active sessions</p>
                          <p className="text-[10px] text-nh-muted mt-1 leading-normal">Select a document or start a new conversation.</p>
                        </div>
                      ) : (
                        <div className="flex flex-col gap-2 max-h-[380px] overflow-y-auto pr-1">
                          {chatSessions.map((session) => {
                            const isActive = activeSession?._id === session._id;
                            return (
                              <div
                                key={session._id}
                                onClick={() => handleSelectSession(session)}
                                onMouseMove={handleMouseMove}
                                className={`p-3 rounded-nh border cursor-pointer select-none transition-all duration-200 flex flex-col gap-1.5 nh-spotlight ${isActive
                                    ? "bg-nh-accent-soft/30 border-nh-accent shadow-[0_2px_12px_rgba(154,123,98,0.12)] font-semibold text-nh-primary-deep"
                                    : "bg-nh-surface-2/65 hover:border-nh-accent/30"
                                  }`}
                              >
                                <div className="flex items-center justify-between text-xs font-bold">
                                  <span className="truncate pr-1">{session.title}</span>
                                  <FaChevronRight className={`text-[9px] transition-transform ${isActive ? "text-nh-accent translate-x-0.5" : "text-nh-muted/50"}`} />
                                </div>
                                {session.lastMessage && (
                                  <span className="text-[10px] text-nh-muted font-medium truncate opacity-85 leading-normal">
                                    {session.lastMessage}
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Chat Interaction Window */}
                  <div className={`${chatColSpan} flex flex-col gap-6 transition-all duration-300`}>

                    {activeSession ? (
                      <div className="flex flex-col gap-6 w-full">
                        {/* Chat Bubble Thread Panel */}
                        <div className={densityContainerClass}>
                          {loadingMessages ? (
                            <div className="flex flex-col gap-6 w-full max-w-[950px] mx-auto py-4">
                              {[1, 2].map((i) => (
                                <div key={i} className="flex flex-col gap-3.5 max-w-[70%] mr-auto w-full nh-shimmer animate-pulse p-5 rounded-nh rounded-bl-none border border-nh-border/30">
                                  <div className="h-3 bg-nh-border-strong rounded-full w-20"></div>
                                  <div className="h-4 bg-nh-border-strong rounded-full w-full"></div>
                                  <div className="h-4 bg-nh-border-strong rounded-full w-5/6"></div>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <>
                              {messages.length === 0 && !isStreaming ? (
                                <div className="my-auto text-center space-y-6 max-w-md mx-auto p-4 select-none animate-fade-in">
                                  <div className="mx-auto h-14 w-14 rounded-full bg-nh-accent-soft border border-nh-accent/35 flex items-center justify-center shadow-sm">
                                    <FaBrain className="text-2xl text-nh-accent animate-pulse" />
                                  </div>
                                  <div className="space-y-2.5">
                                    <h3 className="font-display text-2xl text-nh-text font-bold">Private Intelligent Workspace</h3>
                                    <p className="text-sm text-nh-muted leading-relaxed">
                                      Ask questions, request summaries, or clarify items inside your parsed document. All answers are verifiably grounded with clickable inline reference citations.
                                    </p>
                                  </div>
                                  <div className="flex flex-col gap-2 pt-4 text-[11px] font-bold text-nh-primary-deep text-left max-w-sm mx-auto">
                                    <button
                                      onClick={() => handleQuickPrompt("Summarize the key takeaways of this document.")}
                                      className="w-full text-left p-3.5 rounded-nh border border-nh-border/50 bg-nh-surface-2/45 hover:bg-nh-accent-soft/20 hover:border-nh-accent/40 transition-all flex items-center gap-2 cursor-pointer shadow-sm font-bold"
                                    >
                                      <FaRegQuestionCircle className="text-nh-accent text-sm" />
                                      <span>Summarize key takeaways...</span>
                                    </button>
                                    <button
                                      onClick={() => handleQuickPrompt("Are there any notable timelines, clauses, or liabilities?")}
                                      className="w-full text-left p-3.5 rounded-nh border border-nh-border/50 bg-nh-surface-2/45 hover:bg-nh-accent-soft/20 hover:border-nh-accent/40 transition-all flex items-center gap-2 cursor-pointer shadow-sm font-bold"
                                    >
                                      <FaRegQuestionCircle className="text-nh-accent text-sm" />
                                      <span>Find liabilities and timelines...</span>
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <div className="flex flex-col gap-6 w-full max-w-[950px] mx-auto py-2">
                                  {messages.map((msg, index) => {
                                    const isUser = msg.role === "user";
                                    return (
                                      <div
                                        key={index}
                                        className={`flex items-end gap-3 max-w-[95%] group/bubble relative ${isUser ? "ml-auto justify-end animate-fade-in" : "mr-auto justify-start animate-fade-in"
                                          }`}
                                      >
                                        <div
                                          className={`px-5 py-3.5 rounded-nh border shadow-nh-soft relative ${isUser
                                              ? "bg-nh-surface-2 border-nh-border rounded-br-none"
                                              : "bg-nh-surface/85 border-nh-accent/30 rounded-bl-none shadow-nh-soft"
                                            }`}
                                        >
                                          <p className="text-[10px] text-nh-muted font-bold uppercase tracking-wider mb-2 flex items-center gap-1.5 select-none">
                                            {isUser ? <FaUser className="text-[9px]" /> : <FaBrain className="text-[11px] text-nh-accent animate-pulse" />}
                                            <span>{isUser ? "You" : "NoteHive AI"}</span>
                                          </p>

                                          <MarkdownRenderer
                                            content={msg.content}
                                            onSourceClick={handleSourceHighlight}
                                            readingMode={readingMode}
                                            readingSize={readingSize}
                                            sources={msg.sources || currentSources}
                                          />

                                          {/* Hover Assistant menu block */}
                                          {!isUser && (
                                            <div className="opacity-0 group-hover/bubble:opacity-100 transition-opacity duration-200 absolute right-3 -bottom-4.5 bg-nh-surface border border-nh-border rounded-nh-sm px-2.5 py-1.5 shadow-md flex items-center gap-2 z-20 select-none">
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  navigator.clipboard.writeText(msg.content);
                                                  showToast("success", "Copied AI response text!");
                                                }}
                                                className="text-[10px] font-bold text-nh-muted hover:text-nh-accent transition-colors flex items-center gap-1 cursor-pointer"
                                                title="Copy to clipboard"
                                              >
                                                Copy
                                              </button>
                                              <span className="text-nh-border text-[9px]">|</span>
                                              <button
                                                type="button"
                                                onClick={() => handleSaveAsMarkdown(msg.content)}
                                                className="text-[10px] font-bold text-nh-muted hover:text-nh-accent transition-colors flex items-center gap-1 cursor-pointer"
                                                title="Save response as markdown note file"
                                              >
                                                Save (.md)
                                              </button>
                                              {msg.sources && msg.sources.length > 0 && (
                                                <>
                                                  <span className="text-nh-border text-[9px]">|</span>
                                                  <button
                                                    type="button"
                                                    onClick={handleScrollToCitations}
                                                    className="text-[10px] font-bold text-nh-muted hover:text-nh-accent transition-colors flex items-center gap-1 cursor-pointer"
                                                    title="Scroll down to citation context panel"
                                                  >
                                                    Citations
                                                  </button>
                                                </>
                                              )}
                                            </div>
                                          )}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}

                              {/* Live streaming bubble (Thinking States Timeline or Markdown) */}
                              {isStreaming && (
                                <div className="flex items-end gap-3 max-w-[95%] mr-auto animate-fade-in w-full max-w-[950px] mx-auto">
                                  <div className="bg-nh-surface/85 border border-nh-accent/30 px-5 py-3.5 rounded-nh rounded-bl-none shadow-nh-soft relative">
                                    <p className="text-[10px] text-nh-accent font-bold uppercase tracking-wider mb-2 flex items-center gap-1.5 select-none">
                                      <FaBrain className="text-[11px] animate-pulse" />
                                      <span>Gemini Grounding...</span>
                                    </p>

                                    {searching ? (
                                      renderThinkingTimeline()
                                    ) : (
                                      <div className="after:content-['▋'] after:ml-0.5 after:animate-pulse after:text-nh-accent select-text">
                                        <MarkdownRenderer
                                          content={streamingText}
                                          onSourceClick={handleSourceHighlight}
                                          readingMode={readingMode}
                                          readingSize={readingSize}
                                          sources={streamingSources}
                                        />
                                      </div>
                                    )}
                                  </div>
                                </div>
                              )}

                              <div ref={messagesEndRef} />
                            </>
                          )}
                        </div>

                        {/* Question Input Form */}
                        <div className="w-full max-w-[950px] mx-auto select-none">
                          <form onSubmit={handleSendMessage} className="flex gap-2 relative group select-none">
                            <input
                              ref={queryInputRef}
                              type="text"
                              value={query}
                              onChange={(e) => setQuery(e.target.value)}
                              disabled={searching || isStreaming || loadingMessages}
                              placeholder={isStreaming ? "Synthesizing streamed RAG completion..." : "Type your RAG query or follow-up question..."}
                              className="nh-input pr-14 shadow-sm border border-nh-border bg-nh-surface-2 focus:bg-nh-surface transition-all rounded-nh py-3.5 px-4 font-semibold text-sm"
                              required
                            />
                            <button
                              type="submit"
                              disabled={searching || isStreaming || loadingMessages || !query.trim()}
                              className={`absolute right-2 top-1/2 -translate-y-1/2 nh-btn !p-2.5 shrink-0 rounded-nh-sm bg-gradient-to-r from-nh-primary to-nh-primary-deep shadow-sm transition-all duration-300 ${searching || isStreaming ? "opacity-50 cursor-not-allowed scale-95" : "hover:scale-105 active:scale-95"
                                }`}
                            >
                              <FaPaperPlane className="text-xs text-white" />
                            </button>
                          </form>
                        </div>

                        {/* Dynamic Source reference accordion */}
                        {currentSources.length > 0 && (
                          <div id="citations-section" className="space-y-3 mt-4 select-none w-full max-w-[950px] mx-auto scroll-mt-20">
                            <div className="flex items-center justify-between border-b border-nh-border/50 pb-2">
                              <h4 className="font-display text-base text-nh-text flex items-center gap-2">
                                <FaBookOpen className="text-nh-accent text-sm" />
                                <span>Supporting Context Citations</span>
                              </h4>
                              <span className="text-[9px] bg-nh-surface-2 border px-2 py-0.5 rounded-full font-semibold text-nh-muted border-nh-border">
                                {currentSources.length} {currentSources.length === 1 ? "Citation" : "Citations"}
                              </span>
                            </div>

                            <div className="flex flex-col gap-2 max-h-[160px] overflow-y-auto pr-1">
                              {currentSources.map((result, index) => {
                                const { score, chunkText, chunkIndex, startWord, endWord } = result;
                                const percentageScore = (score * 100).toFixed(1);
                                const isHighlighted = highlightedSource === index;

                                return (
                                  <div
                                    key={index}
                                    id={`source-chunk-${index}`}
                                    onClick={() => handleSourceHighlight(index)}
                                    className={`p-3.5 rounded-nh border transition-all duration-300 relative bg-nh-surface/50 cursor-pointer ${isHighlighted
                                        ? "border-nh-accent bg-nh-accent-soft/10 ring-2 ring-nh-accent/35 shadow-md scale-[1.01]"
                                        : "hover:border-nh-accent/30 border-nh-border/50 hover:shadow-nh-soft"
                                      }`}
                                  >
                                    <div className="flex items-center justify-between gap-3 mb-1.5 text-[9px]">
                                      <div className="flex items-center gap-1 font-semibold text-nh-muted uppercase tracking-wider">
                                        <FaBookmark className={`${isHighlighted ? "text-nh-accent" : "text-nh-accent/60"} opacity-75`} />
                                        <span>Source {index + 1} (Chunk {(chunkIndex ?? 0) + 1} )</span>
                                      </div>
                                      <div className="px-2 py-0.5 font-bold uppercase tracking-wider rounded-full border bg-nh-accent-soft/30 border-nh-accent/30 text-nh-accent border-nh-accent/35">
                                        {percentageScore}% Similarity
                                      </div>
                                    </div>

                                    <p className="text-[11px] leading-relaxed text-nh-text font-normal whitespace-pre-line select-text">
                                      {chunkText}
                                    </p>

                                    <div className="flex items-center gap-2 pt-1.5 border-t border-nh-border/40 text-[8px] text-nh-muted mt-2 select-none">
                                      <span className="flex items-center gap-0.5 bg-nh-surface-2 border border-nh-border px-1.5 py-0.5 rounded-nh-sm">
                                        <FaAlignLeft className="opacity-70" /> Index: {chunkIndex}
                                      </span>
                                      {startWord !== undefined && endWord !== undefined && (
                                        <span className="flex items-center gap-0.5 bg-nh-surface-2 border border-nh-border px-1.5 py-0.5 rounded-nh-sm">
                                          <FaSlidersH className="opacity-70" /> Words: {startWord} - {endWord}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="nh-glass-panel flex flex-col items-center justify-center text-center p-10 min-h-[520px] relative overflow-hidden select-none animate-fade-in border border-nh-border/30 shadow-nh-soft">
                        <div className="pointer-events-none absolute -right-20 -top-20 h-44 w-44 rounded-full bg-nh-accent-soft blur-3xl opacity-50 animate-pulse" />
                        <div className="pointer-events-none absolute -bottom-24 -left-16 h-36 w-36 rounded-full bg-nh-accent-soft blur-3xl opacity-40 animate-pulse" />

                        <div className="relative space-y-5 max-w-xs">
                          <FaRegCommentDots className="mx-auto text-6xl text-nh-accent animate-pulse" />
                          <h3 className="font-display text-2xl text-nh-text leading-tight">
                            Start Real-time Chat
                          </h3>
                          <p className="text-xs text-nh-muted leading-relaxed font-semibold">
                            Select a document or start a new conversation.
                          </p>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* PDF Source Explorer Mode Panel */}
                  {pdfViewOpen && (
                    <div className="md:col-span-5 nh-card p-4 flex flex-col gap-4 min-h-[520px] border border-nh-accent/30 bg-nh-surface/80 backdrop-blur-md shadow-nh-soft animate-fade-in h-[calc(100vh-280px)] md:h-[680px]">
                      {/* Header Controls */}
                      <div className="flex items-center justify-between border-b border-nh-border pb-3 shrink-0 select-none">
                        <div className="flex items-center gap-2">
                          <div className="bg-nh-accent-soft p-1.5 rounded-nh-sm text-nh-accent">
                            <FaBookOpen className="text-sm animate-pulse" />
                          </div>
                          <div className="min-w-0">
                            <h4 className="font-display text-sm font-bold text-nh-text truncate max-w-[180px]" title={selectedDoc.originalFileName || "Document"}>
                              {selectedDoc.originalFileName}
                            </h4>
                            <p className="text-[10px] text-nh-muted font-bold uppercase tracking-wider mt-0.5">
                              Page {activePdfPage}
                            </p>
                          </div>
                        </div>

                        {/* Navigation Controls */}
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setActivePdfPage(prev => Math.max(1, prev - 1))}
                            disabled={activePdfPage <= 1}
                            className="px-2 py-1 text-[10px] font-bold rounded border border-nh-border bg-nh-surface-2 hover:bg-nh-surface transition-colors disabled:opacity-40 disabled:cursor-not-allowed select-none text-nh-primary-deep"
                          >
                            Prev
                          </button>
                          <span className="text-[10px] font-bold px-1.5 text-nh-text select-none min-w-[20px] text-center">
                            {activePdfPage}
                          </span>
                          <button
                            type="button"
                            onClick={() => setActivePdfPage(prev => prev + 1)}
                            className="px-2 py-1 text-[10px] font-bold rounded border border-nh-border bg-nh-surface-2 hover:bg-nh-surface transition-colors select-none text-nh-primary-deep"
                          >
                            Next
                          </button>
                          <button
                            type="button"
                            onClick={() => setPdfViewOpen(false)}
                            className="ml-2 px-2 py-1 text-nh-muted hover:text-nh-danger hover:border-nh-danger/30 transition-colors cursor-pointer text-[10px] font-bold rounded border border-nh-border bg-nh-surface-2"
                            title="Close Document Panel"
                          >
                            Close
                          </button>
                        </div>
                      </div>

                      {/* Supporting Context Citations Hotswapping Navigation Carousel */}
                      {currentSources.length > 0 && (
                        <div className="flex gap-2 pb-2 overflow-x-auto border-b border-nh-border/40 select-none scrollbar-thin scrollbar-thumb-nh-accent shrink-0">
                          {currentSources.map((src, sIdx) => {
                            const isCurrent = activeChunkIndex === src.chunkIndex;
                            return (
                              <button
                                key={sIdx}
                                type="button"
                                onClick={() => {
                                  setActivePdfPage(src.pageNumber || 1);
                                  setActiveChunkText(src.chunkText || "");
                                  setActiveChunkIndex(src.chunkIndex);
                                }}
                                className={`px-3 py-1.5 rounded text-[10px] font-bold shrink-0 border transition-all cursor-pointer ${isCurrent
                                    ? "bg-nh-accent text-white border-nh-accent shadow-sm"
                                    : "bg-nh-surface-2 border-nh-border text-nh-muted hover:border-nh-accent/30"
                                  }`}
                              >
                                Source {sIdx + 1} (Page {src.pageNumber || 1})
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {/* Embedded PDF iframe */}
                      <div className="flex-1 w-full bg-nh-surface-2 rounded-nh border border-nh-border overflow-hidden relative shadow-inner">
                        <iframe
                          key={`${selectedDoc.fileUrl}-${activePdfPage}`}
                          src={`${selectedDoc.fileUrl || ""}#page=${activePdfPage}&view=FitH`}
                          className="w-full h-full border-none bg-white"
                          title="PDF Document Viewer"
                        />
                      </div>

                      {/* Glowing Highlighted Chunk Text Excerpt Overlay */}
                      {activeChunkText && (
                        <div className="border-t border-nh-accent/30 pt-3 flex flex-col gap-2 shrink-0 animate-pulse-slow">
                          <div className="flex items-center justify-between text-[10px] select-none">
                            <span className="flex items-center gap-1 font-bold text-nh-accent uppercase tracking-wider">
                              <FaQuoteLeft className="text-[9px]" />
                              <span>Active Citation Context (Chunk {(activeChunkIndex ?? 0) + 1})</span>
                            </span>
                            <span className="text-[9px] bg-nh-accent-soft/45 px-2 py-0.5 rounded-full border border-nh-accent/30 text-nh-accent font-bold">
                              Page {activePdfPage}
                            </span>
                          </div>
                          <div className="p-3.5 rounded-nh border border-nh-accent bg-nh-accent-soft/10 shadow-[0_0_15px_rgba(154,123,98,0.2)]">
                            <p className="text-[11px] leading-relaxed text-nh-text font-normal select-text whitespace-pre-line">
                              {activeChunkText}
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                </div>
              )}
            </div>
          ) : (
            <div className="nh-glass-panel flex flex-col items-center justify-center text-center p-10 md:p-20 min-h-[480px] relative overflow-hidden select-none animate-fade-in border border-nh-border/30 shadow-nh-soft">
              <div className="pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full bg-nh-accent-soft blur-3xl opacity-60 animate-pulse" />
              <div className="pointer-events-none absolute -bottom-24 -left-16 h-48 w-48 rounded-full bg-nh-accent-soft blur-3xl opacity-50 animate-pulse" />

              <div className="relative space-y-6 max-w-md">
                <FaBrain className="mx-auto text-7xl text-nh-accent animate-pulse" />
                <h3 className="font-display text-3xl text-nh-text leading-tight">
                  Real-time Grounded Chat
                </h3>
                <p className="text-base text-nh-muted leading-relaxed font-semibold">
                  Upload your first document to start an AI-powered conversation.
                </p>
                <div className="rounded-nh border border-nh-border/50 bg-nh-surface-2/45 p-4 text-xs font-bold text-nh-accent uppercase tracking-wider shadow-inner">
                  Pipeline: Ingest ➜ Segment ➜ Grounded Streaming Chat
                </div>
              </div>
            </div>
          )}
        </div>

      </div>

      {/* Delete Confirmation Modal Overlay */}
      <AnimatePresence>
        {deleteModalDocId && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-fade-in select-none">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="nh-glass-panel p-6 max-w-sm w-full border border-nh-danger/30 shadow-[0_16px_50px_rgba(0,0,0,0.5)] flex flex-col gap-5 text-center relative overflow-hidden bg-nh-surface/95"
            >
              <div className="mx-auto h-12 w-12 rounded-full bg-nh-danger/10 border border-nh-danger/30 flex items-center justify-center text-nh-danger">
                <FaExclamationCircle className="text-2xl" />
              </div>

              <div className="space-y-2">
                <h3 className="font-display text-xl text-nh-text font-bold">Wipe Document Index?</h3>
                <p className="text-xs text-nh-muted leading-relaxed">
                  Are you absolutely sure you want to delete this document? This will permanently wipe all processed chunks, vector embeddings, and active conversational dialogue histories.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 mt-1 select-none">
                <button
                  type="button"
                  onClick={handleDeleteCancel}
                  className="nh-btn nh-btn-outline justify-center text-xs py-2 px-3 border-nh-border-strong font-bold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleDeleteConfirm}
                  className="nh-btn nh-btn-primary justify-center text-xs py-2 px-3 bg-gradient-to-r from-nh-danger to-nh-danger/80 text-white font-bold border-none"
                >
                  Wipe Data
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default AIWorkspace;
