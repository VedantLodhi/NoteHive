// Centralized Logger Utility

const isDev = process.env.NODE_ENV === "development";

export const logger = {
  log: (...args) => {
    if (isDev) {
      console.log("[LOG]", ...args);
    }
  },
  info: (...args) => {
    if (isDev) {
      console.info("[INFO]", ...args);
    }
  },
  warn: (...args) => {
    if (isDev) {
      console.warn("[WARN]", ...args);
    }
  },
  error: (...args) => {
    // Error is logged in both modes, but stack traces can be masked in production if needed
    console.error("[ERROR]", ...args);
  },
  network: (method, url, status = null, data = null) => {
    if (isDev) {
      console.log(
        `%c[NET] ${method.toUpperCase()} to ${url} ${status ? `-> ${status}` : ""}`,
        "color: #9a7b62; font-weight: bold;",
        data || ""
      );
    }
  }
};

export default logger;
