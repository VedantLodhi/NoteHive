import API from "../api";

/**
 * AI Workspace API Ingestion Layer
 */

// Fetch all documents for the authenticated user
export const getDocuments = async () => {
  const response = await API.get("/documents");
  return response.data;
};

// Upload PDF/DOCX document
export const uploadDocument = async (formData, onProgress) => {
  const response = await API.post("/upload", formData, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
    onUploadProgress: (progressEvent) => {
      if (onProgress && progressEvent.total) {
        const percentCompleted = Math.round(
          (progressEvent.loaded * 100) / progressEvent.total
        );
        onProgress(percentCompleted);
      }
    },
  });
  return response.data;
};

// Trigger text chunking for an uploaded document
export const generateChunks = async (documentId) => {
  const response = await API.post(`/documents/${documentId}/chunk`);
  return response.data;
};

// Trigger vector embeddings generation for document chunks
export const generateEmbeddings = async (documentId) => {
  const response = await API.post(`/documents/${documentId}/embed`);
  return response.data;
};

// Semantic query search within a document's chunks
export const searchDocument = async (documentId, query) => {
  const response = await API.post(`/documents/${documentId}/search`, { query });
  return response.data;
};

// Grounded RAG question answering within a document's context
export const askDocument = async (documentId, question) => {
  const response = await API.post(`/documents/${documentId}/ask`, { question });
  return response.data;
};

// Create a stateful chat session
export const createChatSession = async (documentId, title) => {
  const response = await API.post("/chat/session", { documentId, title });
  return response.data;
};

// Fetch chat sessions for a specific document
export const getChatSessions = async (documentId) => {
  const response = await API.get(`/chat/sessions?documentId=${documentId}`);
  return response.data;
};

// Fetch message history for a specific chat session
export const getSessionMessages = async (sessionId) => {
  const response = await API.get(`/chat/session/${sessionId}/messages`);
  return response.data;
};

// Stateful RAG follow-up questioning inside a session
export const askSessionQuestion = async (sessionId, question) => {
  const response = await API.post(`/chat/session/${sessionId}/ask`, { question });
  return response.data;
};

// Stateful RAG follow-up questioning streaming using POST SSE Fetch reader
export const streamSessionQuestion = async (
  sessionId,
  question,
  onMetadata,
  onToken,
  onDone,
  onError,
  signal
) => {
  try {
    const token = localStorage.getItem("token");
    const { getApiOrigin } = require("../config/apiBase");
    const origin = getApiOrigin() || "";
    const url = `${origin ? origin + "/api" : "/api"}/chat/session/${sessionId}/stream`;

    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": token ? `Bearer ${token}` : "",
      },
      body: JSON.stringify({ question }),
      signal,
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      throw new Error(errorText || `Streaming request failed with status ${response.status}`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let buffer = "";

    const processStream = async () => {
      while (true) {
        if (signal && signal.aborted) {
          throw new DOMException("The user aborted a request.", "AbortError");
        }
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n\n");
        // Keep the last partial line in the buffer
        buffer = lines.pop();

        for (const line of lines) {
          if (signal && signal.aborted) {
            throw new DOMException("The user aborted a request.", "AbortError");
          }
          const cleanLine = line.trim();
          if (!cleanLine.startsWith("data:")) continue;

          const rawData = cleanLine.slice(5).trim();
          if (rawData === "[DONE]") {
            if (onDone) onDone();
            return;
          }

          try {
            const parsed = JSON.parse(rawData);
            if (parsed.type === "metadata" && onMetadata) {
              onMetadata(parsed.sources, parsed.similarityScores);
            } else if (parsed.type === "token" && onToken) {
              onToken(parsed.text);
            } else if (parsed.type === "error" && onError) {
              onError(new Error(parsed.message || "Streaming error occurred"));
              return;
            }
          } catch (e) {
            console.error("Error parsing stream chunk:", e);
          }
        }
      }
      
      if (onDone) onDone();
    };

    processStream().catch((err) => {
      if (onError) onError(err);
    });

  } catch (error) {
    if (onError) onError(error);
  }
};

// Delete a document and all associated chunks/chats cascadingly
export const deleteDocument = async (documentId) => {
  const response = await API.delete(`/documents/${documentId}`);
  return response.data;
};
