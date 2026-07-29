import React, { Component } from "react";
import { FaExclamationTriangle, FaHome, FaRedo } from "react-icons/fa";

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("[ERROR-BOUNDARY] Component crash intercepted:", error, errorInfo);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
    if (this.props.onReset) {
      this.props.onReset();
    }
  };

  handleReload = () => {
    window.location.reload();
  };

  handleGoHome = () => {
    window.location.href = "/";
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-[400px] flex-col items-center justify-center p-8 text-center bg-nh-surface/40 border border-nh-border/30 rounded-nh shadow-nh-soft backdrop-blur-md select-none animate-fade-in max-w-xl mx-auto my-12">
          <FaExclamationTriangle className="text-5xl text-nh-danger animate-pulse mb-6" />
          <h2 className="font-display text-3xl text-nh-text mb-3">Something went wrong</h2>
          <p className="text-sm text-nh-muted mb-8 leading-relaxed">
            NoteHive encountered an unexpected rendering error. The workspace has been suspended to prevent data corruption.
          </p>
          
          {process.env.NODE_ENV === "development" && this.state.error && (
            <div className="w-full text-left p-4 bg-nh-surface-2/65 rounded border border-nh-border/40 mb-8 overflow-x-auto max-h-[150px] font-mono text-[10px] text-nh-danger">
              {this.state.error.stack || this.state.error.toString()}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-3 w-full">
            <button
              type="button"
              onClick={this.handleReset}
              className="nh-btn nh-btn-primary text-xs py-2 px-4 shadow-sm"
            >
              <FaRedo className="text-[10px]" />
              <span>Retry Component</span>
            </button>
            <button
              type="button"
              onClick={this.handleReload}
              className="nh-btn nh-btn-outline text-xs py-2 px-4 bg-nh-surface-2/45"
            >
              <FaRedo className="text-[10px]" />
              <span>Reload App</span>
            </button>
            <button
              type="button"
              onClick={this.handleGoHome}
              className="nh-btn nh-btn-outline text-xs py-2 px-4 bg-nh-surface-2/45"
            >
              <FaHome className="text-[10px]" />
              <span>Return Home</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
