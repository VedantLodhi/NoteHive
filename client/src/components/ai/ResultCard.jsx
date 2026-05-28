import React from "react";
import { FaBookmark, FaQuoteLeft, FaAlignLeft, FaSlidersH } from "react-icons/fa";

const ResultCard = ({ result }) => {
  const { score, chunkText, chunkIndex, startWord, endWord } = result;

  // Format score as percentage
  const percentageScore = (score * 100).toFixed(1);

  const getScoreBadgeStyles = (simScore) => {
    if (simScore >= 0.85) {
      return "bg-nh-success/10 border-nh-success/30 text-nh-success";
    }
    if (simScore >= 0.70) {
      return "bg-nh-accent-soft/30 border-nh-accent/30 text-nh-accent";
    }
    return "bg-nh-surface-2 border-nh-border text-nh-muted";
  };

  return (
    <div className="nh-card p-6 border hover:border-nh-accent/40 hover:shadow-nh-soft transition-all duration-300 relative group animate-fade-in">
      {/* Top Header Grid */}
      <div className="flex items-center justify-between gap-3 mb-4 select-none">
        <div className="flex items-center gap-2 text-xs font-semibold text-nh-muted uppercase tracking-wider">
          <FaBookmark className="text-nh-accent opacity-75" />
          <span>Chunk {chunkIndex + 1}</span>
        </div>

        {/* Similarity Score Pill */}
        <div
          className={`px-3 py-1 text-xs font-bold uppercase tracking-wider rounded-full border shadow-sm ${getScoreBadgeStyles(
            score
          )}`}
        >
          {percentageScore}% Match
        </div>
      </div>

      {/* Main Quote Block */}
      <div className="relative pl-5 border-l-2 border-nh-accent/40 mb-5">
        <FaQuoteLeft className="absolute -left-1.5 -top-1.5 text-xs text-nh-accent/40" />
        <p className="text-sm leading-relaxed text-nh-text whitespace-pre-line font-medium">
          {chunkText}
        </p>
      </div>

      {/* Metadata Badges Footer */}
      <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-nh-border/60 text-[11px] text-nh-muted">
        <div className="flex items-center gap-1 bg-nh-surface-2/60 border border-nh-border px-2 py-1 rounded-nh-sm">
          <FaAlignLeft className="opacity-70" />
          <span>Index: {chunkIndex}</span>
        </div>

        {startWord !== undefined && endWord !== undefined && (
          <div className="flex items-center gap-1 bg-nh-surface-2/60 border border-nh-border px-2 py-1 rounded-nh-sm">
            <FaSlidersH className="opacity-70" />
            <span>Words: {startWord} - {endWord}</span>
          </div>
        )}
      </div>
    </div>
  );
};

export default ResultCard;
