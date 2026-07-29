import React, { useState } from "react";
import { BrowserRouter as Router, Routes, Route, useLocation, Navigate } from "react-router-dom";
import Dashboard1 from "./components/Dashboard1";
import Home from "./components/Home";
import About from "./components/About";
import Notes from "./pages/Notes";
import Profile from "./components/Profile";
import Login from "./pages/Login";
import Register from "./pages/Register";
// import ProfileCreation from "./components/ProfileCreation";
import NoteDetails from "./pages/NoteDetails";
import FAQ from "./components/FAQ";
import AdminPanel from "./components/AdminPanel";
import PrivateRoute from "./components/PrivateRoute";
import ProtectedRoute from "./components/ProtectedRoute";
import NoteManager from "./pages/NoteManager";
import CPTrivia from "./pages/CPTrivia";
import AIWorkspace from "./pages/AIWorkspace";
import CommandPalette from "./components/layout/CommandPalette";
import QuickActionsDock from "./components/layout/QuickActionsDock";

import { useAuth } from "./context/ContextAuth";
import ErrorBoundary from "./components/layout/ErrorBoundary";

const App = () => {
  const { user, loading } = useAuth();
  const [notes] = useState(JSON.parse(localStorage.getItem("notes")) || []);

  if (loading) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-nh-bg">
        <div className="flex flex-col items-center gap-3">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-nh-accent border-t-transparent" />
          <p className="text-sm font-semibold tracking-wide text-nh-muted animate-pulse">Restoring session...</p>
        </div>
      </div>
    );
  }

  const username = user ? user.username : null;
  const isAdmin = user ? user.role === "admin" : false;

  return (
    <Router>
      <ErrorBoundary>
        <AppRoutes username={username} isAdmin={isAdmin} notes={notes} />
      </ErrorBoundary>
    </Router>
  );
};

const AppRoutes = ({ username, isAdmin, notes }) => {
  const location = useLocation();

  return (
    <>
      <Routes>
        {/* Public Routes */}
        <Route path="/" element={<Dashboard1 />}>
          <Route index element={<Home />} />
          <Route path="about" element={<About />} />
          <Route path="login" element={<Login />} />
          <Route path="register" element={<Register />} />

          {/* Protected Routes (Requires Login) */}
          <Route element={<ProtectedRoute username={username} />}>
            <Route path="profile" element={<Profile />} />
            <Route path="notes" element={<Notes notes={notes} />} />
            <Route path="notes/:id" element={<NoteDetails />} />
            <Route path="create-note" element={<NoteManager />} />
            <Route path="ai-workspace" element={<AIWorkspace />} />
            <Route path="cp-trivia" element={<CPTrivia/>}/>
          </Route>
        </Route>

        {/* Admin Panel (No note management) */}
        <Route path="/admin" element={<PrivateRoute><AdminPanel /></PrivateRoute>} />
        <Route path="/admin/noteManager" element={<NoteManager />} />
        
        {/* Redirect unknown routes */}
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>

      {/* Unified Floating Action layout stack */}
      <div 
        className="fixed z-35 flex flex-col-reverse items-end gap-4 pointer-events-none"
        style={{ 
          bottom: "calc(1.5rem + env(safe-area-inset-bottom))", 
          right: "calc(1.5rem + env(safe-area-inset-right))" 
        }}
      >
        <div className="pointer-events-auto">
          <QuickActionsDock />
        </div>
        {location.pathname === "/" && (
          <div className="pointer-events-auto">
            <FAQ />
          </div>
        )}
      </div>

      {/* Global Command Palette */}
      <CommandPalette />
    </>
  );
};

export default App;