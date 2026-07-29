import React, { useState, useEffect, useRef } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { FaPlus, FaStickyNote, FaBrain, FaPuzzlePiece, FaTimes } from "react-icons/fa";

const QuickActionsDock = () => {
  const [isOpen, setIsOpen] = useState(false);
  const navigate = useNavigate();
  const dockRef = useRef(null);

  const location = useLocation();

  // Close floating drawer on Escape or Route changes
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      window.addEventListener("keydown", handleKeyDown);
    }
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  useEffect(() => {
    setIsOpen(false);
  }, [location.pathname]);

  // Close on global event triggers
  useEffect(() => {
    const handleCloseMenus = () => setIsOpen(false);
    window.addEventListener("close-floating-menus", handleCloseMenus);
    return () => window.removeEventListener("close-floating-menus", handleCloseMenus);
  }, []);

  // Click outside listener to auto-close drawer
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dockRef.current && !dockRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen]);

  const quickNav = (route) => {
    navigate(route);
    setIsOpen(false);
  };

  const actionItems = [
    {
      id: "workspace",
      title: "AI Workspace",
      icon: <FaBrain />,
      route: "/ai-workspace",
      color: "bg-nh-accent-soft/30 hover:bg-nh-accent/20 border-nh-accent/30 text-nh-primary",
    },
    {
      id: "quiz",
      title: "Quiz Module",
      icon: <FaPuzzlePiece />,
      route: "/cp-trivia",
      color: "bg-nh-accent-soft/30 hover:bg-nh-accent/20 border-nh-accent/30 text-nh-primary",
    },
    {
      id: "write",
      title: "Create Note",
      icon: <FaStickyNote />,
      route: "/create-note",
      color: "bg-nh-accent-soft/30 hover:bg-nh-accent/20 border-nh-accent/30 text-nh-primary",
    },
  ];

  return (
    <div
      ref={dockRef}
      className="relative z-35 flex flex-col items-end gap-3 select-none"
      role="region"
      aria-label="Quick Actions Dock"
    >
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 15, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 15, scale: 0.95 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="flex flex-col gap-2.5 items-end mb-1"
          >
            {actionItems.map((item, idx) => (
              <motion.button
                key={item.id}
                type="button"
                onClick={() => quickNav(item.route)}
                whileHover={{ scale: 1.05, x: -2 }}
                whileTap={{ scale: 0.95 }}
                className={`flex items-center gap-3.5 px-4.5 py-3 rounded-nh border shadow-nh-soft backdrop-blur-md transition-all duration-200 cursor-pointer ${item.color} font-bold text-sm`}
                title={item.title}
                role="link"
                aria-label={item.title}
              >
                <span className="text-base shrink-0">{item.icon}</span>
                <span>{item.title}</span>
              </motion.button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating active trigger button */}
      <motion.button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        whileHover={{ scale: 1.06 }}
        whileTap={{ scale: 0.94 }}
        className={`h-14 w-14 rounded-full border-2 border-nh-accent flex items-center justify-center text-white bg-gradient-to-r from-nh-primary to-nh-primary-deep shadow-nh cursor-pointer focus:outline-none focus:ring-2 focus:ring-nh-accent/50 ${
          isOpen ? "rotate-90" : "rotate-0"
        } transition-transform duration-200`}
        aria-expanded={isOpen ? "true" : "false"}
        aria-label="Toggle Quick Productivity Actions menu"
      >
        {isOpen ? <FaTimes className="text-xl" /> : <FaPlus className="text-xl" />}
      </motion.button>
    </div>
  );
};

export default QuickActionsDock;
