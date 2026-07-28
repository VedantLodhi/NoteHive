// export default CPTrivia;
import React, { useState, useEffect, useMemo } from "react";
import { FaClock, FaTrophy, FaStar, FaRegSmileBeam, FaRegSadTear } from "react-icons/fa";
import { motion, AnimatePresence } from "framer-motion";
import Confetti from 'react-confetti';
import { apiUrl } from "../config/apiBase";

const CPTrivia = () => {
  // State declarations
  const [quizData, setQuizData] = useState([]);
  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [score, setScore] = useState(0);
  const [attemptsLeft, setAttemptsLeft] = useState(2);
  const [selectedAnswer, setSelectedAnswer] = useState(null);
  const [quizFinished, setQuizFinished] = useState(false);
  const [loading, setLoading] = useState(false);
  const [timer, setTimer] = useState(60);
  const [leaderboard, setLeaderboard] = useState([]);
  const [showConfetti, setShowConfetti] = useState(false);
  const [topic, setTopic] = useState("Data Structures");
  const [difficulty, setDifficulty] = useState("Medium");
  const [numQuestions, setNumQuestions] = useState(5);
  const [finalScore, setFinalScore] = useState(0);
  // Constants
  const topics = [
    "React Js", "Node Js",
    "OOPS", "Operating System", "Computer Networks","Linux","Git",
    "DBMS", "System Design", "Data Structures", "Algorithms"
  ];

  const difficulties = ["Easy", "Medium", "Hard"];

  // Fetch trivia questions
  const fetchTriviaData = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem("token");
      const headers = { "Content-Type": "application/json" };
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }
      const response = await fetch(apiUrl("/api/generateTrivia"), {
        method: "POST",
        headers,
        body: JSON.stringify({ topic, difficulty, numQuestions }),
      });

      const data = await response.json();
      console.log("Received Data:", data);

      if (data.quizzes) {
        setQuizData(data.quizzes);
        setCurrentQuestion(0);
        setScore(0);
        setAttemptsLeft(2);
        setQuizFinished(false);
        setSelectedAnswer(null);
        setTimer(60);
      } else {
        setQuizData([]);
      }
    } catch (error) {
      console.error("Error fetching trivia:", error);
    }
    setLoading(false);
  };

  // Handle answer selection
  const handleAnswerClick = (option) => {
    if (selectedAnswer || attemptsLeft === 0) return;

    const isCorrect = option === quizData[currentQuestion].answer;
    

    if (isCorrect) {
  const points = attemptsLeft === 2 ? 10 : 5;

  const updatedScore = score + points;

  setScore(updatedScore);

  setSelectedAnswer(option);

  setTimeout(() => {
    nextQuestion(updatedScore);
  }, 1000);
}

else {
      setAttemptsLeft(prev => prev - 1);
      setSelectedAnswer(option);
      
      if (attemptsLeft === 2) {
  setTimeout(() => {
    setSelectedAnswer(null);
  }, 600);
} else {
        setTimeout(() => nextQuestion(score), 1000);
      }
    }
  };

  // Move to next question or finish quiz
  const nextQuestion = (finalScore = score) => {
  if (currentQuestion + 1 < quizData.length) {
    setCurrentQuestion(prev => prev + 1);
    setAttemptsLeft(2);
    setSelectedAnswer(null);
    setTimer(60);
  } else {
    setQuizFinished(true);
    setShowConfetti(true);

    setFinalScore(finalScore);

    setLeaderboard(prev => [
      ...prev,
      {
        topic,
        difficulty,
        score: finalScore,
        timestamp: new Date().toISOString()
      }
    ]);

    setTimeout(() => setShowConfetti(false), 5000);
  }
};
  // Timer logic
  // nextQuestion is stable enough for timer ticks; full deps would reset interval every render.
  useEffect(() => {
    if (quizFinished) return;
    if (timer === 0) {
      nextQuestion();
      return;
    }

    const interval = setTimeout(() => setTimer((prev) => prev - 1), 1000);
    return () => clearTimeout(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timer, quizFinished]);

  // Update leaderboard

  const saveLeaderboard = async () => {
    const token = localStorage.getItem("token");
    const username = localStorage.getItem("username");
    
    if (!token || !username) {
      console.warn("User not authenticated or missing username.");
      return;
    }
  
    try {
      const response = await fetch(apiUrl("/api/leaderboard/saveLeaderboard"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`,
        },
        body: JSON.stringify({
      username,
      topic,
    difficulty,
  score: finalScore
}),
      });
  
      if (!response.ok) {
        throw new Error(`Error ${response.status}: ${response.statusText}`);
      }
  
      console.log("Leaderboard entry saved successfully.");
      fetchLeaderboard();
    } catch (error) {
      console.error("Error saving leaderboard:", error);
    }
  };
  
  const fetchLeaderboard = async () => {
    const token = localStorage.getItem("token");
  
    if (!token) {
      console.warn("No authentication token found.");
      return;
    }
  
    try {
      const response = await fetch(apiUrl("/api/leaderboard/getLeaderboard"), {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`,
        },
      });
  
      const data = await response.json();
      if (Array.isArray(data.leaderboard)) {
        setLeaderboard(data.leaderboard);
      }
    } catch (error) {
      console.error("Error fetching leaderboard:", error);
      setLeaderboard([]);
    }
  };
  
  useEffect(() => {
    fetchLeaderboard();
  }, []);

  const sortedLeaderboard = useMemo(() => {
    return [...leaderboard].sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  }, [leaderboard]);

  // Progress calculation
  const progress = quizData.length > 0 
    ? ((currentQuestion + 1) / quizData.length) * 100
    : 0;

  const selectClass =
    "nh-input w-full cursor-pointer appearance-none rounded-nh py-3.5 pl-4 pr-10 text-base font-semibold text-nh-text shadow-sm transition duration-200 hover:border-nh-accent";

  return (
    <div className="relative mx-auto flex min-h-screen w-full max-w-[1536px] flex-col px-6 py-10 sm:py-16">
      {showConfetti && <Confetti recycle={false} numberOfPieces={220} className="!fixed inset-0 pointer-events-none" />}

      <header className="mb-12 text-center select-none">
        <p className="text-xs font-bold uppercase tracking-[0.32em] text-nh-accent animate-pulse">Practice</p>
        <motion.h1
          initial={{ y: -12, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          className="mt-4 font-display text-5xl text-nh-text sm:text-6xl"
        >
          CP Trivia
        </motion.h1>
        <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-nh-muted sm:text-lg">
          Ready for another challenge, <span className="text-nh-accent font-bold">{localStorage.getItem("username") || "Vedant"}</span>? 🚀 Generate a quiz and test your understanding.
        </p>
      </header>

      <motion.section
        className="nh-card mb-12 rounded-nh-lg p-8 sm:p-12 border border-nh-border/30 shadow-nh-soft"
        initial={{ scale: 0.98, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
      >
        <div className="grid gap-6 sm:grid-cols-3">
          <div>
            <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-nh-accent">Topic</label>
            <select className={selectClass} value={topic} onChange={(e) => setTopic(e.target.value)}>
              {topics.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-nh-accent">Difficulty</label>
            <select className={selectClass} value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
              {difficulties.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-nh-accent">Questions count</label>
            <input
              type="number"
              min={1}
              max={10}
              value={numQuestions}
              onChange={(e) => setNumQuestions(e.target.value)}
              className="nh-input w-full text-center text-base py-3.5 font-semibold"
            />
          </div>
        </div>

        <motion.button
          type="button"
          onClick={fetchTriviaData}
          disabled={loading}
          whileHover={{ scale: loading ? 1 : 1.01 }}
          whileTap={{ scale: loading ? 1 : 0.99 }}
          className="nh-btn nh-btn-primary mt-10 w-full justify-center py-4 text-base md:text-lg font-bold shadow-md disabled:opacity-60 transition duration-200"
        >
          {loading ? (
            <span className="flex items-center justify-center gap-2">
              <span className="h-5 w-5 rounded-full border-2 border-white/40 border-t-white animate-spin" />
              Generating quiz details…
            </span>
          ) : (
            "Generate trivia quiz"
          )}
        </motion.button>
      </motion.section>

      {/* Shimmering loader component for quiz loading state */}
      {loading && (
        <div className="nh-glass-panel mb-12 rounded-nh-lg p-8 sm:p-12 nh-shimmer animate-pulse space-y-6 max-w-[1100px] mx-auto w-full border border-nh-border/30">
          <div className="flex justify-between items-center pb-4 border-b border-nh-border/40">
            <div className="h-6 w-32 bg-nh-border-strong rounded-full"></div>
            <div className="h-6 w-16 bg-nh-border-strong rounded-full"></div>
          </div>
          <div className="h-4 bg-nh-border-strong rounded-full w-1/4"></div>
          <div className="h-10 bg-nh-border-strong rounded w-5/6 my-6"></div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-6">
            <div className="h-16 bg-nh-border-strong rounded-nh"></div>
            <div className="h-16 bg-nh-border-strong rounded-nh"></div>
            <div className="h-16 bg-nh-border-strong rounded-nh"></div>
            <div className="h-16 bg-nh-border-strong rounded-nh"></div>
          </div>
        </div>
      )}

      <AnimatePresence mode="wait">
        {quizFinished && (
          <motion.div
            key="done"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="nh-glass-panel mb-12 rounded-nh-lg border border-nh-accent/35 px-8 py-12 text-center max-w-[900px] mx-auto w-full shadow-nh relative overflow-hidden"
          >
            <div className="pointer-events-none absolute -right-24 -top-24 h-48 w-48 rounded-full bg-nh-accent-soft blur-3xl opacity-40 animate-pulse" />
            <div className="pointer-events-none absolute -bottom-24 -left-16 h-44 w-44 rounded-full bg-nh-accent-soft blur-3xl opacity-30 animate-pulse" />

            <div className="relative flex h-16 w-16 items-center justify-center rounded-full border border-nh-accent bg-nh-accent-soft/30 mx-auto mb-6 shadow-sm">
              <FaTrophy className="text-2xl text-nh-accent animate-bounce" aria-hidden />
            </div>

            <p className="text-xs font-bold uppercase tracking-[0.25em] text-nh-accent">Session complete</p>

            <div className="mt-6 space-y-6 relative z-10">
              <h2 className="font-display text-4xl sm:text-5xl text-nh-text">
                Final Score: <span className="font-bold text-nh-primary">{finalScore}</span>
              </h2>

              <div className="grid grid-cols-3 gap-4 max-w-lg mx-auto pt-4">
                <div className="nh-card bg-nh-surface-2/40 p-4 border border-nh-border/30 rounded-nh">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-nh-muted">Points Scored</p>
                  <p className="font-display text-2xl font-bold text-nh-text mt-1">{finalScore}</p>
                </div>
                <div className="nh-card bg-nh-surface-2/40 p-4 border border-nh-border/30 rounded-nh">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-nh-muted">Possible Max</p>
                  <p className="font-display text-2xl font-bold text-nh-text mt-1">{quizData.length * 10}</p>
                </div>
                <div className="nh-card bg-nh-surface-2/40 p-4 border border-nh-border/30 rounded-nh">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-nh-muted">Comprehension</p>
                  <p className="font-display text-2xl font-bold text-nh-success mt-1">{Math.round((finalScore / (quizData.length * 10)) * 100)}%</p>
                </div>
              </div>

              <p className="text-sm font-semibold text-nh-muted mt-2">
                Evaluated under: <span className="text-nh-text font-bold">{topic} ({difficulty})</span>
              </p>
            </div>

            <div className="mt-10 flex justify-center gap-4 relative z-10">
              {typeof window !== "undefined" && localStorage.getItem("token") && (
                <button
                  type="button"
                  onClick={() => saveLeaderboard()}
                  className="nh-btn nh-btn-primary px-8 text-sm py-3"
                >
                  Save score to server
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setQuizFinished(false);
                  setQuizData([]);
                }}
                className="nh-btn nh-btn-outline px-8 py-3 text-sm"
              >
                Configure new quiz
              </button>
            </div>
          </motion.div>
        )}

        {!quizFinished && quizData.length > 0 && (
          <motion.article
            key={currentQuestion}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="nh-glass-panel mb-14 rounded-nh-lg px-8 py-10 sm:px-12 sm:py-12 max-w-[1100px] mx-auto w-full border border-nh-accent/25 shadow-nh-soft"
          >
            <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-nh-border/40 pb-4 select-none">
              <div className="flex flex-wrap gap-2">
                <span className="nh-tag bg-nh-accent-soft text-nh-primary-deep font-bold">Score {score}</span>
                <span className="nh-tag bg-nh-surface-2 text-nh-muted font-bold">Attempts {attemptsLeft}</span>
              </div>
              <div className="flex items-center gap-2 text-base font-bold text-nh-danger">
                <FaClock className="text-lg opacity-90 animate-pulse" aria-hidden />
                <span>{timer}s</span>
              </div>
            </div>

            <div className="mb-10 select-none">
              <div className="mb-3 flex justify-between text-xs font-bold uppercase tracking-wider text-nh-muted">
                <span>
                  Question {currentQuestion + 1} of {quizData.length}
                </span>
                <span>{Math.round(progress)}% Completed</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-nh-surface-2 border border-nh-border/30">
                <motion.div
                  className="h-full rounded-full bg-gradient-to-r from-nh-primary to-nh-accent"
                  initial={{ width: 0 }}
                  animate={{ width: `${progress}%` }}
                  transition={{ duration: 0.45, ease: "easeOut" }}
                />
              </div>
            </div>

            <h2 className="font-display text-3xl sm:text-4xl text-nh-text leading-snug font-bold">
              {quizData[currentQuestion].question}
            </h2>

            <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-2">
              {quizData[currentQuestion].options.map((option, idx) => {
                const isCorrect = option === quizData[currentQuestion].answer;
                const isSelected = selectedAnswer === option;
                const base =
                  "rounded-nh-lg border px-6 py-5 text-left text-base sm:text-lg font-semibold leading-relaxed transition-all duration-200";
                let state =
                  "cursor-pointer border-nh-border/60 bg-nh-surface-2/45 text-nh-text hover:border-nh-accent hover:bg-nh-accent-soft/30 hover:scale-[1.01] hover:shadow-sm";
                if (selectedAnswer) {
                  if (
                    isCorrect &&
                    selectedAnswer === quizData[currentQuestion].answer
                  ) {
                    state =
                      "border-nh-success/60 bg-nh-success/15 text-nh-text shadow-[0_0_15px_rgba(143,188,143,0.2)]";
                  } 
                  else if (isSelected) {
                    state =
                      "border-nh-danger/50 bg-nh-danger/15 text-nh-text shadow-[0_0_15px_rgba(224,122,122,0.2)]";
                  } 
                  else {
                    state =
                      "cursor-default border-transparent bg-nh-surface-2/20 text-nh-muted opacity-55 scale-95";
                  }
                }

                return (
                  <motion.button
                    type="button"
                    key={`${currentQuestion}-${idx}`}
                    whileHover={!selectedAnswer ? { scale: 1.015 } : undefined}
                    whileTap={!selectedAnswer ? { scale: 0.985 } : undefined}
                    className={`${base} ${state}`}
                    onClick={() => handleAnswerClick(option)}
                    disabled={!!selectedAnswer}
                  >
                    <span className="flex items-start gap-4">
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-nh-border/60 bg-nh-surface text-xs font-bold text-nh-muted">
                        {String.fromCharCode(65 + idx)}
                      </span>
                      <span className="flex-1 break-words pt-0.5">{option}</span>
                      {selectedAnswer && isSelected && (
                        <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="shrink-0 mt-1">
                          {isCorrect ? (
                            <FaRegSmileBeam className="text-2xl text-nh-success" aria-hidden />
                          ) : (
                            <FaRegSadTear className="text-2xl text-nh-danger" aria-hidden />
                          )}
                        </motion.span>
                      )}
                    </span>
                  </motion.button>
                );
              })}
            </div>
          </motion.article>
        )}
      </AnimatePresence>

      <motion.section
        className="nh-card overflow-hidden rounded-nh-lg border border-nh-border/30 shadow-nh-soft"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
      >
        <div className="flex items-center gap-3.5 border-b border-nh-border bg-nh-surface-2/40 px-8 py-6">
          <div className="flex h-11 w-11 items-center justify-center rounded-full border border-nh-accent bg-nh-accent-soft/30">
            <FaTrophy className="text-xl text-nh-accent" aria-hidden />
          </div>
          <div>
            <h3 className="font-display text-2xl text-nh-text">Global Leaderboard</h3>
            <p className="text-xs text-nh-muted">Ranked by highest accuracy and quiz performance</p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[320px] text-left text-sm">
            <thead>
              <tr className="border-b border-nh-border text-xs font-bold uppercase tracking-wider text-nh-accent bg-nh-surface-2/20">
                <th className="px-8 py-4">Rank</th>
                <th className="px-8 py-4">Topic</th>
                <th className="px-8 py-4">Difficulty</th>
                <th className="px-8 py-4">Score</th>
              </tr>
            </thead>
            <tbody>
              {sortedLeaderboard.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-8 py-16 text-center">
                    <div className="flex flex-col items-center justify-center max-w-sm mx-auto space-y-4">
                      <div className="h-12 w-12 rounded-full bg-nh-accent-soft/30 flex items-center justify-center text-nh-accent animate-bounce">
                        <FaTrophy className="text-xl" />
                      </div>
                      <h4 className="font-display text-xl text-nh-text font-bold">Leaderboard Empty</h4>
                      <p className="text-xs text-nh-muted leading-relaxed">
                        Generate your first quiz, practice with calm intent, and save your performance scores to see server entries here!
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                sortedLeaderboard.map((entry, idx) => (
                  <motion.tr
                    key={`${entry.username || "anon"}-${entry.topic}-${entry.timestamp || idx}`}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className={idx % 2 === 0 ? "bg-nh-surface/40" : "bg-nh-surface-2/25"}
                  >
                    <td className="px-8 py-4 font-semibold text-nh-text">
                      <div className="flex items-center gap-2.5">
                        {idx === 0 ? (
                          <FaStar className="text-nh-accent" aria-hidden />
                        ) : idx === 1 ? (
                          <FaStar className="text-nh-muted/70" aria-hidden />
                        ) : null}
                        <span>{idx + 1}</span>
                      </div>
                    </td>
                    <td className="px-8 py-4 font-medium text-nh-text">{entry.topic}</td>
                    <td className="px-8 py-4">
                      <span className="inline-block rounded-full border border-nh-border bg-nh-surface-2 px-3 py-1 text-xs font-semibold text-nh-muted">
                        {entry.difficulty}
                      </span>
                    </td>
                    <td className="px-8 py-4 font-bold text-nh-accent">{entry.score}</td>
                  </motion.tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </motion.section>
    </div>
  );
};

export default CPTrivia;