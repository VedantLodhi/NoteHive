import React, { useState, useEffect, useRef } from "react";
import { Navigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { 
  FaBrain, 
  FaBuffer, 
  FaNetworkWired, 
  FaCheckCircle, 
  FaExclamationCircle,
  FaUser,
  FaInfoCircle,
  FaAlignLeft,
  FaSlidersH,
  FaBookOpen,
  FaRegLightbulb,
  FaBookmark,
  FaQuoteLeft,
  FaComments,
  FaPlus,
  FaChevronRight,
  FaRegCommentDots,
  FaPaperPlane,
  FaRegQuestionCircle,
  FaSync
} from "react-icons/fa";
import UploadCard from "../components/ai/UploadCard";
import DocumentCard from "../components/ai/DocumentCard";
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
 * and citation targets dynamically while nesting clickable React citation anchors.
 */
const MarkdownRenderer = ({ content, onSourceClick }) => {
  if (!content) return null;

  // Split by code blocks first
  const parts = content.split(/(```[\s\S]*?```)/g);

  return (
    <div className="space-y-3 text-nh-text text-[13px] md:text-[14px] leading-relaxed select-text font-medium">
      {parts.map((part, index) => {
        // Render pre-formatted code block
        if (part.startsWith("```")) {
          const lines = part.split("\n");
          const lang = lines[0].slice(3).trim() || "code";
          const code = lines.slice(1, -1).join("\n");
          return (
            <div key={index} className="my-3 rounded-nh overflow-hidden border border-nh-border bg-nh-surface-2 shadow-inner">
              <div className="bg-nh-primary-deep/5 px-4 py-2 text-[10px] font-bold uppercase tracking-wider text-nh-muted border-b border-nh-border flex justify-between items-center">
                <span>{lang}</span>
              </div>
              <pre className="p-4 text-[11px] font-mono text-nh-primary-deep overflow-x-auto whitespace-pre leading-relaxed select-all">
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
              <h4 key={`${index}-${pIdx}`} className="font-display text-sm md:text-base font-semibold text-nh-text mt-4 mb-2 flex items-center gap-1.5">
                {parseInlineFormatting(trimmedP.slice(3).trim(), onSourceClick)}
              </h4>
            );
          }
          if (trimmedP.startsWith("##")) {
            return (
              <h3 key={`${index}-${pIdx}`} className="font-display text-base md:text-lg font-bold text-nh-text mt-5 mb-3 flex items-center gap-1.5">
                {parseInlineFormatting(trimmedP.slice(2).trim(), onSourceClick)}
              </h3>
            );
          }

          // Bullet List splits
          if (trimmedP.startsWith("- ") || trimmedP.startsWith("* ")) {
            const listItems = trimmedP.split(/\n[-*]\s+/);
            return (
              <ul key={`${index}-${pIdx}`} className="list-disc pl-6 space-y-1.5 my-3">
                {listItems.map((li, liIdx) => (
                  <li key={liIdx} className="text-xs md:text-sm text-nh-text leading-relaxed font-medium">
                    {parseInlineFormatting(li.replace(/^[-*]\s+/, ""), onSourceClick)}
                  </li>
                ))}
              </ul>
            );
          }

          // Normal Paragraphs
          return (
            <p key={`${index}-${pIdx}`} className="text-xs md:text-sm text-nh-text leading-relaxed font-medium">
              {parseInlineFormatting(trimmedP, onSourceClick)}
            </p>
          );
        });
      })}
    </div>
  );
};

/**
 * Regex-based helper to inject React anchors inside text segments dynamically.
 */
const parseInlineFormatting = (text, onSourceClick) => {
  if (!text) return "";

  let parts = [text];

  // Regex split bold, inline code, and [Source X] targets
  const boldRegex = /(\*\*.*?\*\*)/g;
  parts = parts.flatMap(part => typeof part === "string" ? part.split(boldRegex) : [part]);

   const codeRegex = /(`[^`]+`)/g;
parts = parts.flatMap(part =>
  typeof part === "string" ? part.split(codeRegex) : [part]
);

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
    // Clicking anchors triggers interactive triggers
    if (part.startsWith("[Source") && part.endsWith("]")) {
      const match = part.match(/\d+/);
      const sourceNum = match ? parseInt(match[0], 10) : 1;
      return (
        <button
          key={idx}
          type="button"
          onClick={() => onSourceClick && onSourceClick(sourceNum - 1)}
          className="inline-flex items-center justify-center px-1.5 py-0.5 mx-0.5 text-[9px] font-bold text-nh-primary bg-nh-accent-soft border border-nh-accent/30 rounded hover:bg-nh-accent/25 transition-colors focus:outline-none cursor-pointer align-middle select-none shadow-sm"
          title={`Scroll to Source Citation ${sourceNum}`}
        >
          Source {sourceNum}
        </button>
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

  // Streaming specific variables
  const [streamingText, setStreamingText] = useState("");
  const [streamingSources, setStreamingSources] = useState([]);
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

  const messagesEndRef = useRef(null);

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
  }, []);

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
    fetchSessions(doc._id, true);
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
    if (!activeSession || !query.trim() || searching || isStreaming) return;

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

    try {
      await streamSessionQuestion(
        activeSession._id,
        userQuestion,
        // onMetadata
        (sources, similarityScores) => {
          setStreamingSources(sources);
          setStreamingScores(similarityScores);
          setSearching(false);
        },
        // onToken
        (token) => {
          setStreamingText((prev) => prev + token);
        },
        // onDone
        async () => {
          setIsStreaming(false);
          await fetchMessages(activeSession._id);
          setStreamingText("");
          setStreamingSources([]);
          setStreamingScores([]);
          fetchSessions(selectedDoc._id);
        },
        // onError
        (err) => {
          console.error(err);
          setIsStreaming(false);
          setSearching(false);
          showToast("error", err.message || "Incremental streaming interrupted.");
        }
      );
    } catch (err) {
      console.error(err);
      setIsStreaming(false);
      setSearching(false);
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

  if (!token) {
    return <Navigate to="/login" replace />;
  }

  const currentSources = isStreaming ? streamingSources : (() => {
    const lastAssistantMsg = [...messages].reverse().find(m => m.role === "assistant" && m.sources && m.sources.length > 0);
    return lastAssistantMsg ? lastAssistantMsg.sources : [];
  })();

  return (
    <div className="nh-container py-8 md:py-12 animate-fade-in relative min-h-[85vh]">
      {/* Toast Notification HUD */}
      {toast.message && (
        <div
          className={`fixed bottom-6 right-6 z-50 p-4 rounded-nh shadow-nh border max-w-sm flex items-start gap-3 backdrop-blur-md transition-all duration-300 transform translate-y-0 ${
            toast.type === "success"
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

      {/* Luxury Display Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-10 pb-6 border-b border-nh-border">
        <div className="space-y-2">
          <div className="flex items-center gap-2.5 text-nh-accent">
            <FaBrain className="text-3xl animate-pulse" />
            <span className="text-xs font-bold uppercase tracking-[0.2em]">NoteHive Intelligent Labs</span>
          </div>
          <h2 className="font-display text-4xl md:text-5xl text-nh-text">AI Conversational RAG</h2>
          <p className="text-base text-nh-muted max-w-2xl">
            Sleek ChatGPT-like stateful dialogue streaming, citation highlights, and real-time grounding verification.
          </p>
        </div>
      </div>

      {/* Main Grid Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        
        {/* Left Column - Upload + Document List */}
        <div className="lg:col-span-4 space-y-8">
          <UploadCard onUploadSuccess={handleUploadSuccess} />

          {/* Ingested List Card */}
          <div className="nh-card p-6 flex flex-col">
            <h3 className="font-display text-2xl text-nh-text mb-2">Ingested Documents</h3>
            <p className="text-xs text-nh-muted mb-6">
              Select an embedded document to begin stateful RAG conversing.
            </p>

            {loading ? (
              <div className="flex flex-col items-center justify-center py-12 gap-3 text-nh-muted animate-pulse">
                <svg className="animate-spin h-8 w-8 text-nh-accent" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                <p className="text-sm font-semibold">Syncing document lists...</p>
              </div>
            ) : documents.length === 0 ? (
              /* Upgraded Visual Onboarding empty state system */
              <div className="text-center py-12 px-6 rounded-nh border border-dashed border-nh-border bg-nh-surface-2/15 shadow-inner animate-fade-in relative overflow-hidden">
                <div className="pointer-events-none absolute -right-24 -top-24 h-48 w-48 rounded-full bg-nh-accent-soft blur-3xl opacity-40 animate-pulse" />
                
                <FaRegQuestionCircle className="mx-auto text-5xl text-nh-accent animate-pulse mb-4" />
                <h4 className="font-display text-xl text-nh-text font-bold mb-2">Initialize Workspace</h4>
                <p className="text-xs text-nh-muted max-w-[280px] mx-auto leading-relaxed mb-6">
                  Upload a PDF/DOCX file above to begin NoteHive's private vector pipeline.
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

        {/* Right Column - Chat Sessions Sidebar + Conversations Workspace */}
        <div className="lg:col-span-8">
          {selectedDoc ? (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start animate-fade-in">
              
              {/* Chat Session Left Sidebar */}
              <div className={`${pdfViewOpen ? "md:col-span-3" : "md:col-span-4"} nh-card p-4 flex flex-col gap-4 min-h-[520px] transition-all duration-300`}>
                <div className="border-b border-nh-border pb-3">
                  <h3 className="font-display text-xl text-nh-text flex items-center gap-2">
                    <FaComments className="text-nh-accent" />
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
                    className="nh-input !p-2.5 !text-xs"
                    required
                  />
                  <button
                    type="submit"
                    className="nh-btn nh-btn-primary !p-2.5 shrink-0 bg-gradient-to-r from-nh-primary to-nh-primary-deep"
                    title="Start Conversation"
                  >
                    <FaPlus className="text-xs" />
                  </button>
                </form>

                {/* Sessions list */}
                {loadingSessions ? (
                  <div className="flex flex-col items-center justify-center py-12 gap-2 text-nh-muted animate-pulse">
                    <svg className="animate-spin h-5 w-5 text-nh-accent" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    <span className="text-[10px] font-semibold">Loading history...</span>
                  </div>
                ) : chatSessions.length === 0 ? (
                  <div className="text-center py-12 border border-dashed border-nh-border rounded-nh bg-nh-surface-2/20 my-auto">
                    <FaRegCommentDots className="mx-auto text-3xl text-nh-border mb-2" />
                    <p className="text-[11px] font-semibold text-nh-muted">No sessions yet</p>
                    <p className="text-[9px] text-nh-muted mt-0.5">Initialize one above to start talking.</p>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2 max-h-[380px] overflow-y-auto pr-1">
                    {chatSessions.map((session) => {
                      const isActive = activeSession?._id === session._id;
                      return (
                        <div
                          key={session._id}
                          onClick={() => handleSelectSession(session)}
                          className={`p-3 rounded-nh-sm border cursor-pointer select-none transition-all duration-200 flex flex-col gap-1 ${
                            isActive
                              ? "bg-nh-accent-soft/30 border-nh-accent shadow-[0_2px_8px_rgba(154,123,98,0.1)] font-semibold text-nh-primary-deep"
                              : "bg-nh-surface-2 hover:border-nh-accent/30"
                          }`}
                        >
                          <div className="flex items-center justify-between text-xs">
                            <span className="truncate pr-1">{session.title}</span>
                            <FaChevronRight className={`text-[9px] transition-transform ${isActive ? "text-nh-accent translate-x-0.5" : "text-nh-muted/50"}`} />
                          </div>
                          {session.lastMessage && (
                            <span className="text-[10px] text-nh-muted font-normal truncate opacity-80 leading-normal">
                              {session.lastMessage}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Chat Interaction Window */}
              <div className={`${pdfViewOpen ? "md:col-span-4" : "md:col-span-8"} flex flex-col gap-6 transition-all duration-300`}>
                
                {activeSession ? (
                  <div className="flex flex-col gap-6">
                    {/* Chat Bubble Thread Panel */}
                    <div className="nh-card p-6 min-h-[420px] max-h-[460px] overflow-y-auto flex flex-col gap-4 shadow-nh-soft border border-nh-border bg-nh-surface/65 backdrop-blur-md">
                      {loadingMessages ? (
                        <div className="flex flex-col items-center justify-center py-20 gap-3 text-nh-muted animate-pulse">
                          <svg className="animate-spin h-8 w-8 text-nh-accent" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                          </svg>
                          <p className="text-xs font-semibold">Loading RAG conversations...</p>
                        </div>
                      ) : (
                        <>
                          {messages.length === 0 && !isStreaming ? (
                            /* Premium ChatGPT-like SaaS Welcome Board */
                            <div className="my-auto text-center space-y-6 max-w-sm mx-auto p-4 select-none">
                              <div className="mx-auto h-12 w-12 rounded-full bg-nh-accent-soft border border-nh-accent/35 flex items-center justify-center animate-fade-in">
                                <FaBrain className="text-xl text-nh-accent animate-pulse" />
                              </div>
                              <div className="space-y-2">
                                <h3 className="font-display text-xl text-nh-text">Private Intelligent Workspace</h3>
                                <p className="text-xs text-nh-muted leading-relaxed">
                                  Ask questions, request summaries, or clarify items inside your parsed document. All answers are strictly grounded with clickable inline references.
                                </p>
                              </div>
                              <div className="flex flex-col gap-2 pt-2 text-[11px] font-semibold text-nh-primary-deep text-left max-w-xs mx-auto">
                                <button 
                                  onClick={() => handleQuickPrompt("Summarize the key takeaways of this document.")} 
                                  className="w-full text-left p-2.5 rounded-nh border border-nh-border bg-nh-surface-2/40 hover:bg-nh-accent-soft/20 hover:border-nh-accent/30 transition-all flex items-center gap-2 cursor-pointer shadow-sm font-bold"
                                >
                                  <FaRegQuestionCircle className="text-nh-accent" />
                                  <span>Summarize key takeaways...</span>
                                </button>
                                <button 
                                  onClick={() => handleQuickPrompt("Are there any notable timelines, clauses, or liabilities?")} 
                                  className="w-full text-left p-2.5 rounded-nh border border-nh-border bg-nh-surface-2/40 hover:bg-nh-accent-soft/20 hover:border-nh-accent/30 transition-all flex items-center gap-2 cursor-pointer shadow-sm font-bold"
                                >
                                  <FaRegQuestionCircle className="text-nh-accent" />
                                  <span>Find liabilities and timelines...</span>
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex flex-col gap-4">
                              {messages.map((msg, index) => {
                                const isUser = msg.role === "user";
                                return (
                                  <div
                                    key={index}
                                    className={`flex items-end gap-2 max-w-[85%] ${
                                      isUser ? "ml-auto justify-end animate-fade-in" : "mr-auto justify-start animate-fade-in"
                                    }`}
                                  >
                                    <div
                                      className={`px-4 py-2.5 rounded-nh border shadow-sm relative ${
                                        isUser
                                          ? "bg-nh-surface-2 border-nh-border rounded-br-none"
                                          : "bg-nh-surface/85 border-nh-accent/30 rounded-bl-none shadow-nh-soft"
                                      }`}
                                    >
                                      <p className="text-[9px] text-nh-muted font-bold uppercase tracking-wider mb-1 flex items-center gap-1">
                                        {isUser ? <FaUser className="text-[8px]" /> : <FaBrain className="text-[10px] text-nh-accent animate-pulse" />}
                                        <span>{isUser ? "You" : "NoteHive AI"}</span>
                                      </p>
                                      
                                      <MarkdownRenderer content={msg.content} onSourceClick={handleSourceHighlight} />
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {/* Live streaming bubble */}
                          {isStreaming && (
                            <div className="flex items-end gap-2 max-w-[85%] mr-auto animate-fade-in">
                              <div className="bg-nh-surface/85 border border-nh-accent/30 px-4 py-2.5 rounded-nh rounded-bl-none shadow-nh-soft relative">
                                <p className="text-[9px] text-nh-accent font-bold uppercase tracking-wider mb-1 flex items-center gap-1.5 select-none">
                                  <FaBrain className="text-[10px] animate-pulse" />
                                  <span>Gemini Grounding...</span>
                                </p>
                                
                                {searching ? (
                                  <div className="space-y-1.5 w-[200px] py-1">
                                    <div className="h-2 bg-nh-surface-2 rounded w-full animate-pulse"></div>
                                    <div className="h-2 bg-nh-surface-2 rounded w-5/6 animate-pulse"></div>
                                    <div className="h-2 bg-nh-surface-2 rounded w-2/3 animate-pulse"></div>
                                  </div>
                                ) : (
                                  <div className="after:content-['▋'] after:ml-0.5 after:animate-pulse after:text-nh-accent select-text">
                                    <MarkdownRenderer content={streamingText} onSourceClick={handleSourceHighlight} />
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
                    <form onSubmit={handleSendMessage} className="flex gap-2 relative group select-none">
                      <input
                        type="text"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        disabled={searching || isStreaming || loadingMessages}
                        placeholder={isStreaming ? "Synthesizing streamed RAG completion..." : "Type your RAG query or follow-up question..."}
                        className="nh-input pr-12 shadow-sm border border-nh-border bg-nh-surface-2 focus:bg-nh-surface transition-all rounded-nh font-medium"
                        required
                      />
                      <button
                        type="submit"
                        disabled={searching || isStreaming || loadingMessages || !query.trim()}
                        className={`absolute right-2 top-1/2 -translate-y-1/2 nh-btn !p-2 shrink-0 rounded-nh-sm bg-gradient-to-r from-nh-primary to-nh-primary-deep shadow-sm transition-all duration-300 ${
                          searching || isStreaming ? "opacity-50 cursor-not-allowed scale-95" : "hover:scale-105 active:scale-95"
                        }`}
                      >
                        <FaPaperPlane className="text-xs text-white" />
                      </button>
                    </form>

                    {/* Dynamic Source reference accordion */}
                    {currentSources.length > 0 && (
                      <div className="space-y-3 mt-2 select-none">
                        <div className="flex items-center justify-between border-b border-nh-border/50 pb-1.5">
                          <h4 className="font-display text-base text-nh-text flex items-center gap-2">
                            <FaBookOpen className="text-nh-accent text-sm" />
                            <span>Supporting Context Citations</span>
                          </h4>
                          <span className="text-[9px] bg-nh-surface-2 border px-2 py-0.5 rounded-full font-semibold text-nh-muted">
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
                                className={`p-3.5 rounded-nh border transition-all duration-300 relative bg-nh-surface/50 cursor-pointer ${
                                  isHighlighted
                                    ? "border-nh-accent bg-nh-accent-soft/10 ring-2 ring-nh-accent/35 shadow-md scale-[1.01]"
                                    : "hover:border-nh-accent/30 border-nh-border/50 hover:shadow-nh-soft"
                                }`}
                              >
                                <div className="flex items-center justify-between gap-3 mb-1.5 text-[9px]">
                                  <div className="flex items-center gap-1 font-semibold text-nh-muted uppercase tracking-wider">
                                    <FaBookmark className={`${isHighlighted ? "text-nh-accent" : "text-nh-accent/60"} opacity-75`} />
                                    <span>Source {index + 1} (Chunk {(chunkIndex ?? 0) + 1} )</span>
                                  </div>
                                  <div className="px-2 py-0.5 font-bold uppercase tracking-wider rounded-full border bg-nh-accent-soft/30 border-nh-accent/30 text-nh-accent">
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
                  /* Active session placeholder */
                  <div className="nh-glass-panel flex flex-col items-center justify-center text-center p-10 min-h-[460px] relative overflow-hidden select-none animate-fade-in">
                    <div className="pointer-events-none absolute -right-20 -top-20 h-44 w-44 rounded-full bg-nh-accent-soft blur-3xl opacity-50 animate-pulse" />
                    <div className="pointer-events-none absolute -bottom-24 -left-16 h-36 w-36 rounded-full bg-nh-accent-soft blur-3xl opacity-40 animate-pulse" />

                    <div className="relative space-y-5 max-w-xs">
                      <FaRegCommentDots className="mx-auto text-5xl text-nh-accent animate-pulse" />
                      <h3 className="font-display text-2xl text-nh-text leading-tight">
                        Start Real-time Chat
                      </h3>
                      <p className="text-xs text-nh-muted leading-relaxed">
                        Select a conversation in the sidebar or create a new thread to ask questions with real-time streaming and memory!
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* PDF Source Viewer Panel */}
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
                          <span>Active Citation Context (Chunk {(activeChunkIndex ?? 0) + 1 })</span>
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
          ) : (
            /* Selected Document Placeholder */
            <div className="nh-glass-panel flex flex-col items-center justify-center text-center p-10 md:p-16 min-h-[400px] relative overflow-hidden select-none animate-fade-in">
              <div className="pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full bg-nh-accent-soft blur-3xl opacity-60 animate-pulse" />
              <div className="pointer-events-none absolute -bottom-24 -left-16 h-48 w-48 rounded-full bg-nh-accent-soft blur-3xl opacity-50 animate-pulse" />

              <div className="relative space-y-6 max-w-sm">
                <FaBrain className="mx-auto text-6xl text-nh-accent animate-pulse" />
                <h3 className="font-display text-3xl text-nh-text leading-tight">
                  Real-time Grounded Chat
                </h3>
                <p className="text-sm text-nh-muted leading-relaxed">
                  Select an ingested document from your list to activate interactive, multi-turn RAG dialogue backed by Gemini token streaming and conversational memory.
                </p>
                <div className="rounded-nh border border-nh-border bg-nh-surface-2/45 p-4 text-xs font-semibold text-nh-accent uppercase tracking-wider shadow-inner">
                  Pipeline Steps: Upload ➜ Segment ➜ Embed ➜ Streaming Chat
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
