import React from "react";
import { FaCloudUploadAlt, FaBuffer, FaNetworkWired, FaCheckCircle, FaSpinner } from "react-icons/fa";

const PipelineStatus = ({ stage, status }) => {
  // Determine states for the 4 pipeline stages
  // Stage 1: Upload (always complete if document exists)
  const uploadState = "completed";

  // Stage 2: Chunk Generation
  let chunkState = "pending"; // pending, processing, completed
  if (stage === "chunking") {
    chunkState = "processing";
  } else if (stage === "chunked" || stage === "embedded" || stage === "embedding") {
    chunkState = "completed";
  }

  // Stage 3: Embedding Generation
  let embedState = "pending"; // pending, processing, completed
  if (stage === "embedding") {
    embedState = "processing";
  } else if (stage === "embedded") {
    embedState = "completed";
  }

  // Stage 4: Search Ready
  let searchState = "pending"; // pending, completed
  if (stage === "embedded" && status !== "failed") {
    searchState = "completed";
  }

  const steps = [
    {
      id: "upload",
      label: "Uploaded",
      icon: <FaCloudUploadAlt />,
      state: uploadState,
    },
    {
      id: "chunk",
      label: "Chunked",
      icon: <FaBuffer />,
      state: chunkState,
    },
    {
      id: "embed",
      label: "Embedded",
      icon: <FaNetworkWired />,
      state: embedState,
    },
    {
      id: "search",
      label: "Search Ready",
      icon: <FaCheckCircle />,
      state: searchState,
    },
  ];

  const getStepStyles = (state) => {
    switch (state) {
      case "completed":
        return {
          bg: "bg-nh-primary text-white border-nh-primary-deep",
          line: "bg-nh-primary",
          text: "text-nh-text font-semibold",
        };
      case "processing":
        return {
          bg: "bg-nh-surface-2 text-nh-accent border-nh-accent animate-pulse shadow-[0_0_12px_rgba(154,123,98,0.4)]",
          line: "bg-nh-border",
          text: "text-nh-accent font-semibold animate-pulse",
        };
      case "pending":
      default:
        return {
          bg: "bg-nh-surface text-nh-muted border-nh-border",
          line: "bg-nh-border",
          text: "text-nh-muted",
        };
    }
  };

  return (
    <div className="w-full py-4">
      <div className="flex items-center justify-between relative">
        {/* Connection Line Background */}
        <div className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-[3px] bg-nh-border -z-10 rounded-full" />

        {/* Dynamic Connection Line Fill */}
        <div 
          className="absolute left-0 top-1/2 -translate-y-1/2 h-[3px] bg-nh-primary -z-10 rounded-full transition-all duration-700 ease-in-out" 
          style={{
            width: 
              searchState === "completed" ? "100%" :
              embedState === "completed" ? "66%" :
              chunkState === "completed" ? "33%" : "0%"
          }}
        />

        {steps.map((step, idx) => {
          const styles = getStepStyles(step.state);
          return (
            <div key={step.id} className="flex flex-col items-center flex-1 relative select-none">
              {/* Step Circle Badge */}
              <div
                className={`h-11 w-11 flex items-center justify-center rounded-full border-2 text-lg shadow-nh-soft transition-all duration-500 bg-nh-surface ${styles.bg}`}
              >
                {step.state === "processing" ? (
                  <FaSpinner className="animate-spin" />
                ) : (
                  step.icon
                )}
              </div>

              {/* Step Label */}
              <span className={`text-[11px] md:text-xs mt-2 text-center transition-colors duration-500 uppercase tracking-wider ${styles.text}`}>
                {step.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default PipelineStatus;
