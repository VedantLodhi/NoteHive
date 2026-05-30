import React from "react";
import { FaCalendarAlt, FaBuffer, FaNetworkWired, FaComments, FaTrashAlt, FaSpinner, FaSync } from "react-icons/fa";

const DocumentCard = ({
  doc,
  isSelected,
  onSelect,
  onGenerateChunks,
  onGenerateEmbeddings,
  onDelete,
  chunkingId,
  embeddingId,
}) => {
  const isChunking = chunkingId === doc._id || doc.processingStage === "chunking";
  const isEmbedding = embeddingId === doc._id || doc.processingStage === "embedding";

  const stage = doc.processingStage || "initial";

  const formatDate = (dateString) => {
    if (!dateString) return "";
    const date = new Date(dateString);
    return date.toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  // 2. Dynamic status pill builder using processingStage as the ONLY source of truth
  const getStatusBadge = () => {
    switch (stage) {
      case "initial":
      case "text_extracted":
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-nh-surface-2 border border-nh-border text-nh-muted select-none">
            Uploaded
          </span>
        );
      case "chunking":
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-nh-accent-soft/30 border border-nh-accent/30 text-nh-accent animate-pulse shadow-[0_0_8px_rgba(154,123,98,0.2)] select-none">
            Chunking
          </span>
        );
      case "chunked":
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-nh-primary/15 border border-nh-primary/30 text-nh-primary select-none">
            Chunked
          </span>
        );
      case "embedding":
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-nh-accent-soft/30 border border-nh-accent/30 text-nh-accent animate-pulse shadow-[0_0_8px_rgba(154,123,98,0.2)] select-none">
            Embedding
          </span>
        );
      case "embedded":
        return (
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-nh-success/15 border border-nh-success/35 text-nh-success shadow-[0_0_8px_rgba(74,124,89,0.15)] select-none">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-nh-success opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-nh-success"></span>
            </span>
            Ready for Chat
          </span>
        );
      case "failed":
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-nh-danger/15 border border-nh-danger/30 text-nh-danger shadow-[0_0_8px_rgba(224,122,122,0.15)] animate-pulse select-none">
            Failed
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-nh-surface-2 border border-nh-border text-nh-muted select-none">
            Uploaded
          </span>
        );
    }
  };

  return (
    <div
      className={`nh-card p-6 md:p-7 transition-all duration-300 relative overflow-hidden group border flex-shrink-0 ${
        isSelected
          ? "border-nh-accent shadow-[0_12px_40px_rgba(154,123,98,0.22)] bg-nh-accent-soft/10 scale-[1.01]"
          : "hover:border-nh-accent/30 hover:shadow-nh-soft"
      }`}
    >
      {/* active glow tab */}
      {isSelected && (
        <div className="absolute top-0 right-0 h-12 w-12 overflow-hidden pointer-events-none select-none">
          <div className="bg-nh-accent text-white font-bold text-[8px] uppercase tracking-wider py-0.5 text-center w-[60px] absolute rotate-45 top-[10px] -right-[15px] shadow-sm">
            Active
          </div>
        </div>
      )}

      <div className="flex flex-col gap-3">
        {/* Header Section */}
        <div>
          <div className="flex items-center justify-between gap-3 mb-2 pr-4">
            <h4 
              className="font-display text-lg text-nh-text truncate max-w-[85%] select-text font-bold cursor-pointer"
              onClick={() => {
                const hasChunks = ["chunked", "embedding", "embedded"].includes(stage) || doc.chunkCount > 0;
                if (hasChunks) onSelect(doc);
              }}
              title={
                stage === "embedded" 
                  ? "Click to open chat session" 
                  : (["chunked", "embedding"].includes(stage) || doc.chunkCount > 0)
                  ? "Click to view Knowledge Graph" 
                  : ""
              }
            >
              {doc.originalFileName || doc.title}
            </h4>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px] text-nh-muted mb-3">
            <span className="flex items-center gap-1 select-none">
              <FaCalendarAlt className="opacity-70" />
              {formatDate(doc.createdAt)}
            </span>
            {doc.chunkCount > 0 && (
              <span className="flex items-center gap-1 font-semibold text-nh-primary select-none">
                <FaBuffer className="opacity-70" />
                {doc.chunkCount} Chunks
              </span>
            )}
          </div>

          {/* Status Badge system */}
          <div className="mb-2">
            {getStatusBadge()}
          </div>
        </div>

        {/* Dynamic Action Buttons Systems */}
        <div className="flex items-center gap-2 mt-1 select-none">
          
          {/* Action 1: Uploaded but not segmented */}
          {(stage === "initial" || stage === "text_extracted") && (
            <button
              type="button"
              disabled={isChunking || isEmbedding}
              onClick={() => onGenerateChunks(doc._id)}
              className="nh-btn nh-btn-primary flex-1 justify-center text-xs py-2 bg-gradient-to-r from-nh-primary to-nh-primary-deep"
            >
              {isChunking ? (
                <>
                  <FaSpinner className="animate-spin text-xs" />
                  <span>Chunking...</span>
                </>
              ) : (
                <>
                  <FaBuffer className="text-xs" />
                  <span>Generate Chunks</span>
                </>
              )}
            </button>
          )}

          {/* Action 2: Chunking state */}
          {stage === "chunking" && (
            <button
              type="button"
              disabled
              className="nh-btn nh-btn-primary flex-1 justify-center text-xs py-2 bg-gradient-to-r from-nh-primary to-nh-primary-deep opacity-60 cursor-not-allowed"
            >
              <FaSpinner className="animate-spin text-xs" />
              <span>Chunking...</span>
            </button>
          )}

          {/* Action 3: Chunked but embeddings not built */}
          {stage === "chunked" && (
            <button
              type="button"
              disabled={isEmbedding || isChunking}
              onClick={() => onGenerateEmbeddings(doc._id)}
              className="nh-btn nh-btn-primary flex-1 justify-center text-xs py-2 bg-gradient-to-r from-nh-primary to-nh-primary-deep"
            >
              {isEmbedding ? (
                <>
                  <FaSpinner className="animate-spin text-xs" />
                  <span>Embedding...</span>
                </>
              ) : (
                <>
                  <FaNetworkWired className="text-xs" />
                  <span>Generate Embeddings</span>
                </>
              )}
            </button>
          )}

          {/* Action 4: Embedding state */}
          {stage === "embedding" && (
            <button
              type="button"
              disabled
              className="nh-btn nh-btn-primary flex-1 justify-center text-xs py-2 bg-gradient-to-r from-nh-primary to-nh-primary-deep opacity-60 cursor-not-allowed"
            >
              <FaSpinner className="animate-spin text-xs" />
              <span>Embedding...</span>
            </button>
          )}

          {/* Action 5: Fully Vectorized & Embedded */}
          {stage === "embedded" && (
            <button
              type="button"
              onClick={() => onSelect(doc)}
              className={`nh-btn flex-1 justify-center text-xs py-2 transition-all ${
                isSelected 
                  ? "bg-nh-accent-soft/30 border border-nh-accent/30 text-nh-accent font-bold cursor-default"
                  : "nh-btn-primary bg-gradient-to-r from-nh-primary to-nh-primary-deep hover:shadow-md"
              }`}
            >
              {isSelected ? (
                <>
                  <FaComments className="text-xs animate-pulse" />
                  <span>Active in Chat</span>
                </>
              ) : (
                <>
                  <FaComments className="text-xs" />
                  <span>Open Chat</span>
                </>
              )}
            </button>
          )}

          {/* Action 6: Failed state with retry capabilities */}
          {stage === "failed" && (
            <button
              type="button"
              onClick={() => {
                if (doc.chunkCount > 0) {
                  onGenerateEmbeddings(doc._id);
                } else {
                  onGenerateChunks(doc._id);
                }
              }}
              className="nh-btn flex-1 justify-center text-xs py-2 bg-gradient-to-r from-nh-danger to-nh-danger/80 text-white font-bold border-none hover:shadow-md"
            >
              <FaSync className="text-xs mr-1" />
              <span>{doc.chunkCount > 0 ? "Retry Embedding" : "Retry Chunking"}</span>
            </button>
          )}

          {/* Always Visible Delete Cascades Button */}
          <button
            type="button"
            disabled={isChunking || isEmbedding}
            onClick={(e) => {
              e.stopPropagation();
              onDelete(doc._id);
            }}
            className="nh-btn border border-nh-danger/45 hover:bg-nh-danger/10 hover:border-nh-danger/70 text-nh-danger !p-2.5 rounded-nh-sm justify-center transition-colors"
            title="Delete Document"
          >
            <FaTrashAlt className="text-xs" />
          </button>

        </div>
      </div>
    </div>
  );
};

export default DocumentCard;
