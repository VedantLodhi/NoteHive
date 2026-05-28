import React, { useState } from "react";
import { FaSearch, FaSpinner, FaTimes } from "react-icons/fa";

const SearchPanel = ({ activeDoc, onSearch, searching }) => {
  const [query, setQuery] = useState("");

  const handleSubmit = (e) => {
    e.preventDefault();
    if (query.trim() && !searching) {
      onSearch(query);
    }
  };

  const handleClear = () => {
    setQuery("");
  };

  if (!activeDoc) return null;

  return (
    <div className="nh-card p-6 md:p-8 animate-fade-in">
      <div className="flex flex-col gap-2 mb-6">
        <h3 className="font-display text-2xl text-nh-text">AI Semantic Search</h3>
        <p className="text-sm text-nh-muted">
          Query the parsed vector index of your document. Our system will extract the most semantically relevant sections using Gemini AI embeddings.
        </p>
        <div className="mt-2 inline-flex items-center gap-2 text-xs font-semibold text-nh-accent px-3 py-1.5 rounded-full bg-nh-accent-soft/30 border border-nh-accent/20 w-fit">
          <span className="h-2 w-2 bg-nh-success rounded-full animate-ping" />
          Active Context: {activeDoc.originalFileName || activeDoc.title}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            disabled={searching}
            placeholder="Ask a question or enter a search query..."
            className="nh-input pr-10"
            required
          />
          {query && !searching && (
            <button
              type="button"
              onClick={handleClear}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-nh-muted hover:text-nh-text transition-colors p-1"
            >
              <FaTimes />
            </button>
          )}
        </div>

        <button
          type="submit"
          disabled={searching || !query.trim()}
          className="nh-btn nh-btn-primary shrink-0 justify-center min-w-[140px] bg-gradient-to-r from-nh-primary to-nh-primary-deep"
        >
          {searching ? (
            <>
              <FaSpinner className="animate-spin" />
              Searching...
            </>
          ) : (
            <>
              <FaSearch />
              Ask Question
            </>
          )}
        </button>
      </form>
    </div>
  );
};

export default SearchPanel;
