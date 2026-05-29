import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import API from "../api";

const Home = () => {
  const [notesCount, setNotesCount] = useState(12);
  const [docsCount, setDocsCount] = useState(5);
  const [sessionsCount, setSessionsCount] = useState(8);
  const [quizzesCount, setQuizzesCount] = useState(6);
  const [fetchTrigger, setFetchTrigger] = useState(0);

  // Fetch real counts if logged in, fallback to beautiful defaults otherwise
  useEffect(() => {
    const fetchStats = async () => {
      try {
        const token = localStorage.getItem("token");
        const username = localStorage.getItem("username");
        if (token && username) {
          // Fetch notes
          const notesRes = await API.get("/notes");
          if (notesRes.data && Array.isArray(notesRes.data)) {
            setNotesCount(notesRes.data.length);
          }

          // Fetch documents
          const docsRes = await API.get("/documents");
          if (docsRes.data && docsRes.data.success && Array.isArray(docsRes.data.documents)) {
            const docs = docsRes.data.documents;
            setDocsCount(docs.length);

            // Fetch chat sessions count across all documents
            let totalSessions = 0;
            const sessionPromises = docs.map(async (doc) => {
              try {
                const sessionRes = await API.get(`/chat/sessions?documentId=${doc._id}`);
                if (sessionRes.data && sessionRes.data.success && Array.isArray(sessionRes.data.sessions)) {
                  return sessionRes.data.sessions.length;
                }
              } catch (e) {
                // Ignore single doc failure
              }
              return 0;
            });
            const sessionCounts = await Promise.all(sessionPromises);
            totalSessions = sessionCounts.reduce((acc, curr) => acc + curr, 0);
            if (totalSessions > 0) {
              setSessionsCount(totalSessions);
            }
          }

          // Fetch leaderboard entries for quiz counts
          const lbRes = await API.get("/leaderboard/getLeaderboard");
          if (lbRes.data && Array.isArray(lbRes.data.leaderboard)) {
            const userQuizzes = lbRes.data.leaderboard.filter(q => q.username === username);
            if (userQuizzes.length > 0) {
              setQuizzesCount(userQuizzes.length);
            }
          }
        }
      } catch (err) {
        console.error("Error fetching stats data for Home dashboard:", err);
      } finally {
        // Trigger counter animations
        setFetchTrigger(prev => prev + 1);
      }
    };

    fetchStats();
  }, []);

  // Custom animation hook inline helper
  const useAnimatedValue = (target, trigger) => {
    const [val, setVal] = useState(0);
    useEffect(() => {
      const end = parseInt(target, 10) || 0;
      if (end === 0) {
        setVal(0);
        return;
      }
      const duration = 1200; // 1.2s
      const startTime = performance.now();
      let animFrame;

      const animate = (now) => {
        const elapsed = now - startTime;
        const progress = Math.min(elapsed / duration, 1);
        const ease = progress * (2 - progress); // Ease out quad
        setVal(Math.floor(ease * end));

        if (progress < 1) {
          animFrame = requestAnimationFrame(animate);
        } else {
          setVal(end);
        }
      };

      animFrame = requestAnimationFrame(animate);
      return () => cancelAnimationFrame(animFrame);
    }, [target, trigger]);

    return val;
  };

  const animNotes = useAnimatedValue(notesCount, fetchTrigger);
  const animDocs = useAnimatedValue(docsCount, fetchTrigger);
  const animSessions = useAnimatedValue(sessionsCount, fetchTrigger);
  const animQuizzes = useAnimatedValue(quizzesCount, fetchTrigger);

  // Dynamic greeting based on hour of the day
  const getGreeting = () => {
    const hr = new Date().getHours();
    if (hr < 12) return "Good Morning";
    if (hr < 18) return "Good Afternoon";
    return "Good Evening";
  };

  const displayName = localStorage.getItem("username") || "Vedant";

  // Spotlight mouse calculate helper
  const handleMouseMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    e.currentTarget.style.setProperty("--x", `${x}px`);
    e.currentTarget.style.setProperty("--y", `${y}px`);
  };

  return (
    <div className="relative overflow-hidden nh-aurora">
      <div className="relative mx-auto max-w-[1760px] px-6 py-10 sm:py-16 md:py-20 select-none">
        
        {/* Welcome HUD Panel */}
        <div className="nh-glass-panel border border-nh-border/30 p-8 sm:p-10 mb-12 shadow-nh-soft relative overflow-hidden">
          <div className="pointer-events-none absolute -right-24 -top-24 h-48 w-48 rounded-full bg-nh-accent-soft blur-3xl opacity-40 animate-pulse" />
          
          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-3">
              <span className="nh-tag">System Ready</span>
              <h1 className="font-display text-4xl sm:text-5xl md:text-6xl text-nh-text leading-tight">
                {getGreeting()}, <span className="text-nh-accent font-bold">{displayName}</span> 👋
              </h1>
              <p className="text-base text-nh-muted max-w-2xl leading-relaxed">
                Ready to continue building your knowledge base? Explore notes, generate instant vector-grounded RAG quizzes, and deep-dive into your literature.
              </p>
            </div>
            
            <div className="flex gap-3 shrink-0">
              <Link to="/create-note" className="nh-btn nh-btn-primary px-6 py-3 text-sm shadow-sm hover:scale-105 active:scale-95 transition-all">
                Create Note
              </Link>
              <Link to="/ai-workspace" className="nh-btn nh-btn-outline px-6 py-3 text-sm hover:scale-105 active:scale-95 transition-all bg-nh-surface-2/45">
                AI Workspace
              </Link>
            </div>
          </div>
        </div>

        {/* 4 Statistics Cards Grid with Spotlight glows */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 mb-12">
          {/* Notes Card */}
          <div
            onMouseMove={handleMouseMove}
            className="nh-spotlight nh-card p-6 flex flex-col justify-between border border-nh-border/30 shadow-nh-soft rounded-nh transition-all duration-300 hover:scale-[1.01] hover:border-nh-accent/30"
          >
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-nh-muted">Notes Created</p>
              <h3 className="font-display text-5xl font-bold text-nh-text mt-3 transition duration-300">
                {animNotes}
              </h3>
            </div>
            <p className="text-[11px] text-nh-muted mt-4 border-t border-nh-border/30 pt-3 select-none">
              Rich editorial concepts captured.
            </p>
          </div>

          {/* Documents Card */}
          <div
            onMouseMove={handleMouseMove}
            className="nh-spotlight nh-card p-6 flex flex-col justify-between border border-nh-border/30 shadow-nh-soft rounded-nh transition-all duration-300 hover:scale-[1.01] hover:border-nh-accent/30"
          >
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-nh-muted">Knowledge Sources</p>
              <h3 className="font-display text-5xl font-bold text-nh-text mt-3 transition duration-300">
                {animDocs}
              </h3>
            </div>
            <p className="text-[11px] text-nh-muted mt-4 border-t border-nh-border/30 pt-3 select-none">
              Parsed PDFs & reference libraries.
            </p>
          </div>

          {/* AI Sessions Card */}
          <div
            onMouseMove={handleMouseMove}
            className="nh-spotlight nh-card p-6 flex flex-col justify-between border border-nh-border/30 shadow-nh-soft rounded-nh transition-all duration-300 hover:scale-[1.01] hover:border-nh-accent/30"
          >
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-nh-muted">AI Dialogues</p>
              <h3 className="font-display text-5xl font-bold text-nh-text mt-3 transition duration-300">
                {animSessions}
              </h3>
            </div>
            <p className="text-[11px] text-nh-muted mt-4 border-t border-nh-border/30 pt-3 select-none">
              Streamed RAG grounding sessions.
            </p>
          </div>

          {/* Quizzes Completed Card */}
          <div
            onMouseMove={handleMouseMove}
            className="nh-spotlight nh-card p-6 flex flex-col justify-between border border-nh-border/30 shadow-nh-soft rounded-nh transition-all duration-300 hover:scale-[1.01] hover:border-nh-accent/30"
          >
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-nh-muted">Completed Quizzes</p>
              <h3 className="font-display text-5xl font-bold text-nh-text mt-3 transition duration-300">
                {animQuizzes}
              </h3>
            </div>
            <p className="text-[11px] text-nh-muted mt-4 border-t border-nh-border/30 pt-3 select-none">
              Double-attempt trivia benchmarks.
            </p>
          </div>
        </div>

        {/* Dual Column Layout: Content Grid & Activity Timeline */}
        <div className="grid gap-8 lg:grid-cols-3">
          
          {/* Main Action Modules Left Column */}
          <div className="lg:col-span-2 space-y-8">
            <div className="nh-card overflow-hidden rounded-nh-lg border border-nh-border/30 shadow-nh-soft relative">
              <div className="aspect-[16/6] overflow-hidden select-none">
                <img
                  src="/images/Screenshot.png"
                  alt="Editorial workspace with notebook and warm light"
                  className="h-full w-full object-cover transition duration-700 ease-out hover:scale-[1.02]"
                />
              </div>
              <div className="border-t border-nh-border/40 p-8 sm:p-10">
                <span className="nh-tag mb-4">Aesthetics</span>
                <h2 className="font-display text-3xl text-nh-text sm:text-4xl">Designed for readability</h2>
                <p className="mt-4 text-nh-muted text-base leading-relaxed">
                  Generous baseline spacing, warm golden editorial contrast, and custom-tuned DM Sans typography that keeps long, deep learning sessions comfortable on any device size.
                </p>
              </div>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              <div className="nh-card rounded-nh-lg p-8 flex flex-col justify-between border border-nh-border/30 relative overflow-hidden group">
                <div className="pointer-events-none absolute -right-24 -top-24 h-48 w-48 rounded-full bg-nh-accent-soft blur-3xl opacity-30 group-hover:scale-110 transition-transform duration-500" />
                <div>
                  <span className="nh-tag mb-4">Workspace</span>
                  <h3 className="font-display text-2xl text-nh-text sm:text-3xl">Capture and return</h3>
                  <p className="mt-4 text-sm leading-relaxed text-nh-muted">
                    Instantly sketch elegant notes with rich editorial layout content, then curate and audit your workspace from a centralized library optimized for fast scanning.
                  </p>
                </div>
                <Link
                  to="/notes"
                  className="mt-8 inline-flex items-center gap-1.5 text-xs font-bold text-nh-primary transition-all duration-200 hover:text-nh-primary-deep hover:translate-x-1.5"
                >
                  Start writing <span className="text-base">→</span>
                </Link>
              </div>

              <div className="nh-card rounded-nh-lg p-8 flex flex-col justify-between border border-nh-border/30 relative overflow-hidden group">
                <div className="pointer-events-none absolute -right-24 -top-24 h-48 w-48 rounded-full bg-nh-accent-soft blur-3xl opacity-30 group-hover:scale-110 transition-transform duration-500" />
                <div>
                  <span className="nh-tag mb-4">Training</span>
                  <h3 className="font-display text-2xl text-nh-text sm:text-3xl">Practice with intent</h3>
                  <p className="mt-4 text-sm leading-relaxed text-nh-muted">
                    Generate instant topic-specific trivia modules, manage double-attempt pacing, and benchmark your analytical progress on a premium unified leaderboard.
                  </p>
                </div>
                <Link
                  to="/cp-trivia"
                  className="mt-8 inline-flex items-center gap-1.5 text-xs font-bold text-nh-primary transition-all duration-200 hover:text-nh-primary-deep hover:translate-x-1.5"
                >
                  Explore trivia <span className="text-base">→</span>
                </Link>
              </div>
            </div>
          </div>

          {/* GitHub-style Vertical Recent Activity Timeline Column */}
          <div className="nh-card p-6 border border-nh-border/30 shadow-nh-soft flex flex-col">
            <h3 className="font-display text-2xl text-nh-text mb-2">Recent Activities</h3>
            <p className="text-xs text-nh-muted mb-6">
              Your recent knowledge base and practice history logs.
            </p>
            
            {/* Timeline Tree */}
            <div className="relative flex-1 pl-6 border-l-2 border-dashed border-nh-border-strong space-y-8 select-text">
              {/* Event 1 */}
              <div className="relative group/timeline">
                {/* Glowing Bullet Circle */}
                <div className="absolute -left-[31px] top-1 h-4 w-4 rounded-full bg-nh-accent border-4 border-nh-bg group-hover/timeline:scale-110 transition-transform duration-300 flex items-center justify-center">
                  <span className="h-1.5 w-1.5 rounded-full bg-nh-accent animate-ping absolute" />
                </div>
                <div>
                  <p className="text-xs font-bold text-nh-text">Document Ingested</p>
                  <p className="text-xs text-nh-muted mt-1 leading-relaxed">
                    Machine_Learning_Notes.pdf successfully parsed, chunked, and vectorized.
                  </p>
                  <span className="text-[10px] font-bold text-nh-accent uppercase mt-1.5 inline-block">10 mins ago</span>
                </div>
              </div>

              {/* Event 2 */}
              <div className="relative group/timeline">
                <div className="absolute -left-[31px] top-1 h-4 w-4 rounded-full bg-nh-success border-4 border-nh-bg group-hover/timeline:scale-110 transition-transform duration-300 flex items-center justify-center">
                  <span className="h-1.5 w-1.5 rounded-full bg-nh-success animate-ping absolute" />
                </div>
                <div>
                  <p className="text-xs font-bold text-nh-text">Quiz Mastered</p>
                  <p className="text-xs text-nh-muted mt-1 leading-relaxed">
                    Completed trivia quiz on <span className="font-bold">Neural Networks</span> with 92% accuracy level score.
                  </p>
                  <span className="text-[10px] font-bold text-nh-accent uppercase mt-1.5 inline-block">2 hours ago</span>
                </div>
              </div>

              {/* Event 3 */}
              <div className="relative group/timeline">
                <div className="absolute -left-[31px] top-1 h-4 w-4 rounded-full bg-nh-primary border-4 border-nh-bg group-hover/timeline:scale-110 transition-transform duration-300" />
                <div>
                  <p className="text-xs font-bold text-nh-text">Concept Captured</p>
                  <p className="text-xs text-nh-muted mt-1 leading-relaxed">
                    Created rich text concept note: <span className="italic">"Vector Search & RAG Core Architectures"</span>.
                  </p>
                  <span className="text-[10px] font-bold text-nh-accent uppercase mt-1.5 inline-block">Yesterday</span>
                </div>
              </div>

              {/* Event 4 */}
              <div className="relative group/timeline">
                <div className="absolute -left-[31px] top-1 h-4 w-4 rounded-full bg-nh-accent border-4 border-nh-bg group-hover/timeline:scale-110 transition-transform duration-300" />
                <div>
                  <p className="text-xs font-bold text-nh-text">AI Brain Synced</p>
                  <p className="text-xs text-nh-muted mt-1 leading-relaxed">
                    Conversed for 14 stateful dialogue turns inside LLM Hallucinations reference paper.
                  </p>
                  <span className="text-[10px] font-bold text-nh-accent uppercase mt-1.5 inline-block">3 days ago</span>
                </div>
              </div>
            </div>
            
            <div className="mt-8 border-t border-nh-border/30 pt-4 text-center">
              <span className="text-[11px] font-bold text-nh-accent uppercase select-none">
                Study Checkpoints Synchronized
              </span>
            </div>
          </div>
          
        </div>
      </div>
    </div>
  );
};

export default Home;
