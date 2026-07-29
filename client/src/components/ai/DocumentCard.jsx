import React from "react";
import { 
  FaCalendarAlt, 
  FaBuffer, 
  FaComments, 
  FaTrashAlt, 
  FaSpinner, 
  FaSync, 
  FaCheckCircle, 
  FaClock, 
  FaExclamationTriangle 
} from "react-icons/fa";

const DocumentCard = ({
  doc,
  isSelected,
  onSelect,
  onDelete,
}) => {
  const stage = doc.processingStage || "initial";
  const isFailed = doc.status === "failed" || stage === "failed";
  const isReady = stage === "embedded";
  const isProcessing = doc.status === "processing" || ["parsing", "chunking", "embedding", "indexing"].includes(stage);

  const formatDate = (dateString) => {
    if (!dateString) return "";
    const date = new Date(dateString);
    return date.toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  // Helper to determine status checklist state
  const getStageState = (stageKey) => {
    const stagesOrder = ["parsing", "chunking", "embedding", "indexing", "embedded"];
    const currentIndex = stagesOrder.indexOf(stage);
    const targetIndex = stagesOrder.indexOf(stageKey);

    if (isFailed) {
      if (currentIndex === targetIndex) return "failed";
      return currentIndex > targetIndex ? "completed" : "pending";
    }

    if (currentIndex > targetIndex) return "completed";
    if (currentIndex === targetIndex) return "active";
    return "pending";
  };

  const renderStageItem = (stageKey, label) => {
    const state = getStageState(stageKey);

    let icon = null;
    let textClass = "text-nh-muted/60 font-medium";

    if (state === "completed") {
      icon = <FaCheckCircle className="text-nh-success text-[12px]" />;
      textClass = "text-nh-muted line-through opacity-70 font-normal";
    } else if (state === "active") {
      icon = <FaSpinner className="animate-spin text-nh-accent text-[12px]" />;
      textClass = "text-nh-accent font-bold animate-pulse";
    } else if (state === "failed") {
      icon = <FaExclamationTriangle className="text-nh-danger text-[12px] animate-bounce" />;
      textClass = "text-nh-danger font-bold";
    } else {
      icon = <FaClock className="text-nh-muted/30 text-[12px]" />;
      textClass = "text-nh-muted/50 font-normal";
    }

    return (
      <div className="flex items-center gap-2.5 py-1 transition-all duration-300">
        <span className="shrink-0 flex items-center justify-center w-4 h-4">
          {icon}
        </span>
        <span className={`text-[11px] ${textClass}`}>{label}</span>
      </div>
    );
  };

  return (
    <div
      className={`nh-card p-4 transition-all duration-300 relative overflow-hidden group select-none ${
        isSelected
          ? "border-nh-accent/30 bg-nh-accent-soft/5 shadow-sm pl-5 border-l-4 border-l-nh-accent"
          : "border-nh-border/20 hover:border-nh-accent/20 hover:bg-nh-surface-2/10"
      }`}
    >

      <div className="flex flex-col gap-3">
        {/* Header Metadata */}
        <div>
          <h4 
            onClick={() => isReady && onSelect(doc)}
            className={`font-display text-base text-nh-text truncate max-w-[85%] font-bold select-text cursor-pointer ${
              isReady ? "hover:text-nh-accent transition-colors" : "cursor-default"
            }`}
            title={isReady ? "Click to open chat session" : "Document processing..."}
          >
            {doc.originalFileName || doc.title}
          </h4>

          <div className="flex flex-wrap items-center gap-3 text-[10px] text-nh-muted/80 mt-1.5 mb-1 select-none">
            <span className="flex items-center gap-1">
              <FaCalendarAlt className="opacity-60" />
              {formatDate(doc.createdAt)}
            </span>
            {doc.chunkCount > 0 && (
              <span className="flex items-center gap-1 font-semibold text-nh-primary">
                <FaBuffer className="opacity-60" />
                {doc.chunkCount} Chunks
              </span>
            )}
          </div>
        </div>

        {/* Processing Ingestion Checklist Pipeline */}
        {isProcessing && (
          <div className="border border-nh-border/20 rounded p-2.5 my-1 bg-nh-surface-2/20 animate-fade-in">
            <div className="text-[9px] uppercase tracking-wider font-bold text-nh-muted/80 mb-1.5 select-none border-b border-nh-border/25 pb-1 flex items-center justify-between">
              <span>Ingestion Pipeline</span>
              <span className="text-[8px] bg-nh-accent-soft/30 text-nh-accent px-1.5 py-0.5 rounded">AUTO</span>
            </div>
            <div className="flex flex-col">
              {renderStageItem("parsing", "Parsing Document...")}
              {renderStageItem("chunking", "Generating Chunks...")}
              {renderStageItem("embedding", "Generating Embeddings...")}
              {renderStageItem("indexing", "Building Search Index...")}
            </div>
          </div>
        )}

        {/* Failed pipeline layout */}
        {isFailed && (
          <div className="bg-nh-danger/5 border border-nh-danger/15 rounded p-2.5 my-1 animate-fade-in">
            <div className="text-[9px] uppercase tracking-wider font-bold text-nh-danger mb-1.5 flex items-center gap-1.5 select-none">
              <FaExclamationTriangle className="text-[10px]" />
              <span>Ingestion Failed</span>
            </div>
            <p className="text-[10px] text-nh-danger/90 leading-relaxed font-semibold mb-2 select-text break-words line-clamp-2">
              {doc.errorMessage || "Pipeline encountered an internal parsing or service timeout error."}
            </p>
          </div>
        )}

        {/* Dynamic Action Buttons */}
        <div className="flex items-center gap-2 mt-1 select-none">
          {/* Active / Inactive states buttons */}
          {isReady && (
            <button
              type="button"
              onClick={() => onSelect(doc)}
              className={`nh-btn flex-1 justify-center text-[11px] py-1.5 transition-all ${
                isSelected 
                  ? "bg-nh-accent-soft/30 border border-nh-accent/30 text-nh-accent font-bold cursor-default shadow-sm"
                  : "nh-btn-primary bg-gradient-to-r from-nh-primary to-nh-primary-deep hover:shadow-md hover:scale-[1.01]"
              }`}
            >
              {isSelected ? (
                <>
                  <FaComments className="text-[11px] animate-pulse" />
                  <span>Active in Chat</span>
                </>
              ) : (
                <>
                  <FaComments className="text-[11px]" />
                  <span>Open Chat</span>
                </>
              )}
            </button>
          )}

          {/* Failed State Retry Ingestion Trigger */}
          {isFailed && (
            <button
              type="button"
              onClick={() => onSelect(doc)} // Clicking Card/Retry will prompt selection or trigger re-ingest
              className="nh-btn nh-btn-primary flex-1 justify-center text-[11px] py-1.5 bg-gradient-to-r from-nh-danger to-nh-danger/80 border-none hover:shadow-md hover:scale-[1.01]"
            >
              <FaSync className="text-[10px] mr-1" />
              <span>Retry Ingestion</span>
            </button>
          )}

          {/* Loader for pipeline parsing stage */}
          {isProcessing && (
            <div className="flex-1 flex items-center justify-start gap-2.5 px-3 py-1.5 border border-nh-border/30 bg-nh-surface-2/30 rounded-nh-sm text-[10px] font-bold text-nh-muted">
              <FaSpinner className="animate-spin text-nh-accent" />
              <span>Processing Ingest...</span>
            </div>
          )}

          {/* Always Visible Delete Button */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDelete(doc._id);
            }}
            className="nh-btn border border-nh-danger/30 hover:bg-nh-danger/10 hover:border-nh-danger/60 text-nh-danger !p-2 rounded-nh-sm justify-center transition-all"
            title="Delete Document Source"
          >
            <FaTrashAlt className="text-[11px]" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default DocumentCard;
