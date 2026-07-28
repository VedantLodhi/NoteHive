import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import API from "../api";
import {
  FaStickyNote,
  FaFileAlt,
  FaBrain,
  FaPuzzlePiece,
} from "react-icons/fa";

const formatRelativeTime = (dateString) => {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now - date;
  const diffMins = Math.floor(diffMs / 60000);
  const diffHrs = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins} minute${diffMins === 1 ? "" : "s"} ago`;
  if (diffHrs < 24) return `${diffHrs} hour${diffHrs === 1 ? "" : "s"} ago`;
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays} days ago`;
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
};

const getActivityIcon = (type) => {
  switch (type) {
    case "note_created":
    case "note_updated":
    case "note_deleted":
      return <FaStickyNote size={10} />;
    case "knowledge_source_added":
      return <FaFileAlt size={10} />;
    case "quiz_generated":
      return <FaPuzzlePiece size={10} />;
    case "chat_completed":
      return <FaBrain size={10} />;
    default:
      return <FaFileAlt size={10} />;
  }
};

const getActivityColorClass = (type) => {
  switch (type) {
    case "quiz_generated":
      return "bg-nh-success text-white";
    case "chat_completed":
    case "note_created":
    case "note_updated":
    case "note_deleted":
      return "bg-nh-primary text-white";
    case "knowledge_source_added":
      return "bg-nh-accent text-white";
    default:
      return "bg-nh-muted text-white";
  }
};

const Home = () => {
  const [notesCount, setNotesCount] = useState(0);
  const [docsCount, setDocsCount] = useState(0);
  const [sessionsCount, setSessionsCount] = useState(0);
  const [quizzesCount, setQuizzesCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [fetchTrigger, setFetchTrigger] = useState(0);
  const [activities, setActivities] = useState([]);
  const [activitiesLoading, setActivitiesLoading] = useState(true);

  // Fetch real counts if logged in, fallback to beautiful defaults otherwise
  useEffect(() => {
    const fetchStats = async () => {
      const token = localStorage.getItem("token");
      const username = localStorage.getItem("username");
      if (!token || !username) {
        setNotesCount(0);
        setDocsCount(0);
        setSessionsCount(0);
        setQuizzesCount(0);
        setLoading(false);
        setActivities([]);
        setActivitiesLoading(false);
        return;
      }

      setLoading(true);
      setActivitiesLoading(true);
      try {
        const res = await API.get("/dashboard/stats");
        if (res.data) {
          setNotesCount(res.data.notes || 0);
          setDocsCount(res.data.documents || 0);
          setSessionsCount(res.data.conversations || 0);
          setQuizzesCount(res.data.quizzes || 0);
        }
      } catch (err) {
        console.error("Error fetching stats data for Home dashboard:", err);
      } finally {
        setLoading(false);
        setFetchTrigger(prev => prev + 1);
      }

      try {
        const resAct = await API.get("/dashboard/activities");
        if (resAct.data && resAct.data.activities) {
          setActivities(resAct.data.activities);
        }
      } catch (err) {
        console.error("Error fetching activities for Home dashboard:", err);
      } finally {
        setActivitiesLoading(false);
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

  const storedUser = localStorage.getItem("user");
  let user = null;
  try {
    user = storedUser ? JSON.parse(storedUser) : null;
  } catch (e) {
    console.error("Error parsing user from localStorage:", e);
  }
  const username = localStorage.getItem("username");
  const displayName = user?.name || user?.username || username || null;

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
      <div className="relative mx-auto max-w-[1760px] px-6 py-6 sm:py-10 md:py-12 select-none">
        
        {/* Welcome HUD Panel */}
        <div className="nh-glass-panel border border-nh-border/30 p-6 sm:p-8 mb-8 shadow-nh-soft relative overflow-hidden">
          <div className="pointer-events-none absolute -right-24 -top-24 h-48 w-48 rounded-full bg-nh-accent-soft blur-3xl opacity-40 animate-pulse" />
          
          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2">
              <span className="nh-tag">System Ready</span>
              {displayName ? (
                <>
                  <h1 className="font-display text-3xl sm:text-4xl md:text-5xl text-nh-text leading-[1.1]">
                    {getGreeting()}, <span className="text-nh-accent font-bold">{displayName}</span> 👋
                  </h1>
                  <p className="text-sm sm:text-base text-nh-muted max-w-2xl leading-relaxed">
                    Ready to continue building your knowledge base? Explore notes, generate instant vector-grounded RAG quizzes, and deep-dive into your literature.
                  </p>
                </>
              ) : (
                <>
                  <h1 className="font-display text-3xl sm:text-4xl md:text-5xl text-nh-text leading-[1.1]">
                    Welcome to NoteHive 👋
                  </h1>
                  <p className="text-sm sm:text-base text-nh-muted max-w-2xl leading-relaxed">
                    Ready to explore your knowledge workspace?
                  </p>
                </>
              )}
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
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          {/* Notes Card */}
          <div
            onMouseMove={handleMouseMove}
            className="nh-spotlight nh-card p-6 flex flex-col justify-between border border-nh-border/30 shadow-nh-soft rounded-nh transition-all duration-300 hover:scale-[1.01] hover:border-nh-accent/30"
          >
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-nh-muted">Notes Created</p>
              {loading ? (
                <div className="h-10 w-16 bg-nh-border-strong/30 rounded nh-shimmer mt-3 animate-pulse"></div>
              ) : (
                <h3 className="font-display text-5xl font-bold text-nh-text mt-3 transition duration-300">
                  {animNotes}
                </h3>
              )}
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
              {loading ? (
                <div className="h-10 w-16 bg-nh-border-strong/30 rounded nh-shimmer mt-3 animate-pulse"></div>
              ) : (
                <h3 className="font-display text-5xl font-bold text-nh-text mt-3 transition duration-300">
                  {animDocs}
                </h3>
              )}
            </div>
            <p className="text-[11px] text-nh-muted mt-4 border-t border-nh-border/30 pt-3 select-none">
              Parsed PDFs & reference libraries.
            </p>
          </div>

          {/* AI Dialogues Card */}
          <div
            onMouseMove={handleMouseMove}
            className="nh-spotlight nh-card p-6 flex flex-col justify-between border border-nh-border/30 shadow-nh-soft rounded-nh transition-all duration-300 hover:scale-[1.01] hover:border-nh-accent/30"
          >
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-nh-muted">AI Dialogues</p>
              {loading ? (
                <div className="h-10 w-16 bg-nh-border-strong/30 rounded nh-shimmer mt-3 animate-pulse"></div>
              ) : (
                <h3 className="font-display text-5xl font-bold text-nh-text mt-3 transition duration-300">
                  {animSessions}
                </h3>
              )}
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
              {loading ? (
                <div className="h-10 w-16 bg-nh-border-strong/30 rounded nh-shimmer mt-3 animate-pulse"></div>
              ) : (
                <h3 className="font-display text-5xl font-bold text-nh-text mt-3 transition duration-300">
                  {animQuizzes}
                </h3>
              )}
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
              {activitiesLoading ? (
                <div className="text-center py-6 text-xs text-nh-muted animate-pulse">
                  Loading activities...
                </div>
              ) : activities.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 text-center select-none">
                  <p className="text-sm font-bold text-nh-text">No recent activity yet.</p>
                  <p className="text-xs text-nh-muted mt-2">
                    Start by creating a note or uploading a document.
                  </p>
                </div>
              ) : (
                activities.map((activity, index) => {
                  const colorClass = getActivityColorClass(activity.type);
                  const isNewest = index === 0;
                  return (
                    <div key={activity._id} className="relative group/timeline">
                      {/* Glowing Bullet Circle */}
                      <div className={`absolute -left-[33px] top-0.5 h-5 w-5 rounded-full border-2 border-nh-bg ${colorClass} group-hover/timeline:scale-110 transition-transform duration-300 flex items-center justify-center text-white`}>
                        {getActivityIcon(activity.type)}
                        {isNewest && (
                          <span className={`h-1.5 w-1.5 rounded-full ${colorClass} animate-ping absolute`} />
                        )}
                      </div>
                      <div>
                        <p className="text-xs font-bold text-nh-text">{activity.title}</p>
                        <p className="text-xs text-nh-muted mt-1 leading-relaxed">
                          {activity.description}
                        </p>
                        <span className="text-[10px] font-bold text-nh-accent uppercase mt-1.5 inline-block">
                          {formatRelativeTime(activity.createdAt)}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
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
