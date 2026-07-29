import React, { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { FaSearch, FaStickyNote, FaBrain, FaPuzzlePiece, FaHome, FaMoon } from "react-icons/fa";
import API from "../../api";

const CommandPalette = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [notes, setNotes] = useState([]);
  const navigate = useNavigate();
  const inputRef = useRef(null);
  const scrollRef = useRef(null);

  // Fetch local notes on mount for quick keyboard search
  useEffect(() => {
    const fetchNotes = async () => {
      try {
        const token = localStorage.getItem("token");
        if (token) {
          const res = await API.get("/notes");
          if (Array.isArray(res.data)) {
            setNotes(res.data);
          }
        }
      } catch (err) {
        console.error("CommandPalette notes sync error:", err);
      }
    };
    if (isOpen) {
      fetchNotes();
    }
  }, [isOpen]);

  // Global hotkeys handler
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsOpen((prev) => !prev);
      }
      if (e.key === "Escape") {
        setIsOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Autofocus input on open and collapse active floating menus
  useEffect(() => {
    if (isOpen) {
      window.dispatchEvent(new Event("close-floating-menus"));
      setQuery("");
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  // Predefined navigational actions
  const defaultActions = [
    { id: "home", title: "Go to Home Page", icon: <FaHome />, action: () => navigate("/") },
    { id: "notes", title: "Open Notes Library", icon: <FaStickyNote />, action: () => navigate("/notes") },
    { id: "ai-workspace", title: "Launch AI Workspace", icon: <FaBrain />, action: () => navigate("/ai-workspace") },
    { id: "quiz", title: "Trivia & Quiz Module", icon: <FaPuzzlePiece />, action: () => navigate("/cp-trivia") },
    { id: "create-note", title: "Compose New Note", icon: <FaStickyNote />, action: () => navigate("/create-note") },
    {
      id: "toggle-theme",
      title: "Toggle Dark / Light Appearance",
      icon: <FaMoon />,
      action: () => {
        const isDark = document.body.classList.contains("dark");
        document.body.classList.toggle("dark", !isDark);
        localStorage.setItem("darkMode", (!isDark).toString());
      },
    },
  ];

  // Filter actions and notes based on search query
  const filteredActions = defaultActions.filter((a) =>
    a.title.toLowerCase().includes(query.toLowerCase())
  );

  const filteredNotes = notes
    .filter((n) => n.title.toLowerCase().includes(query.toLowerCase()))
    .map((n) => ({
      id: `note-${n._id}`,
      title: `View Note: ${n.title}`,
      icon: <FaStickyNote className="text-nh-accent" />,
      action: () => navigate(`/notes/${n._id}`),
    }));

  const allItems = [...filteredActions, ...filteredNotes];

  // Keyboard navigation inside modal
  const handleKeyDown = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % allItems.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + allItems.length) % allItems.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (allItems[selectedIndex]) {
        allItems[selectedIndex].action();
        setIsOpen(false);
      }
    } else if (e.key === "Tab") {
      // Basic trap focus inside search field
      if (e.shiftKey) {
        if (document.activeElement === inputRef.current) {
          e.preventDefault();
        }
      }
    }
  };

  // Scroll active item into view
  useEffect(() => {
    const activeEl = scrollRef.current?.children[selectedIndex];
    if (activeEl) {
      activeEl.scrollIntoView({ block: "nearest" });
    }
  }, [selectedIndex]);

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center p-4 bg-black/40 backdrop-blur-md pt-[12vh]"
          onClick={() => setIsOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Command palette center"
        >
          <motion.div
            initial={{ scale: 0.96, opacity: 0, y: -10 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.96, opacity: 0, y: -10 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="w-full max-w-xl nh-glass-panel border border-nh-accent/30 shadow-[0_32px_80px_rgba(0,0,0,0.5)] overflow-hidden flex flex-col bg-nh-surface/95"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Input Search Container */}
            <div className="flex items-center gap-3 px-5 py-4 border-b border-nh-border/50">
              <FaSearch className="text-nh-accent text-lg shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSelectedIndex(0);
                }}
                onKeyDown={handleKeyDown}
                placeholder="Search notes, documents, or navigation actions (Ctrl+K)..."
                className="w-full bg-transparent border-none outline-none text-nh-text placeholder-nh-muted text-base font-semibold"
                aria-autocomplete="list"
              />
              <span className="text-[10px] font-bold uppercase tracking-wider bg-nh-surface-2 border border-nh-border/60 px-2 py-1 rounded select-none text-nh-muted">
                ESC
              </span>
            </div>

            {/* List scroll container */}
            <div
              ref={scrollRef}
              className="max-h-[340px] overflow-y-auto p-2.5 flex flex-col gap-1 select-none"
            >
              {allItems.length === 0 ? (
                <div className="text-center py-10 text-sm font-semibold text-nh-muted">
                  No matching workspace actions or notes found.
                </div>
              ) : (
                allItems.map((item, idx) => {
                  const isActive = selectedIndex === idx;
                  return (
                    <div
                      key={item.id}
                      onClick={() => {
                        item.action();
                        setIsOpen(false);
                      }}
                      className={`flex items-center justify-between px-4 py-3 rounded-nh cursor-pointer transition-all duration-150 ${
                        isActive
                          ? "bg-nh-accent-soft/30 text-nh-primary border-l-4 border-nh-accent pl-3.5 shadow-sm"
                          : "hover:bg-nh-surface-2/45 text-nh-text border-l-4 border-transparent"
                      }`}
                      role="option"
                      aria-selected={isActive ? "true" : "false"}
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <span className={`text-base shrink-0 ${isActive ? "text-nh-accent" : "text-nh-muted"}`}>
                          {item.icon}
                        </span>
                        <span className="truncate text-sm font-bold tracking-tight">{item.title}</span>
                      </div>
                      {isActive && (
                        <span className="text-[10px] font-bold text-nh-accent uppercase tracking-wider">
                          Navigate ↵
                        </span>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

export default CommandPalette;
