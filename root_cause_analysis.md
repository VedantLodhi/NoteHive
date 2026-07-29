# Root Cause Analysis (RAG Stream Generation Failure)

This document provides a detailed breakdown of the generative AI streaming failure inside NoteHive's text generation layer, including the root cause, files modified, fixes applied, and verification steps.

---

## 1. Original Root Cause
The generative AI pipeline failed specifically inside `OllamaProvider.generateStream()` when trying to initialize a chat response. 
The immediate symptom was the backend yielding:
```json
{
  "type": "error",
  "message": "The AI model is currently experiencing high demand. Please try again in a few moments."
}
```
immediately after successfully streaming the similarity search metadata/sources to the client.

The underlying cause was a **timeout cascade** during model load:
- When a generation request was received, the backend invoked `OllamaProvider.generateStream()`.
- If the model (`gemma3:4b`, a 3.3 GB model) was cold (not loaded in the Ollama service memory/VRAM), Ollama had to load it from disk on demand.
- The connection phase (waiting for headers) exceeded the strict 30-second timeout window configured via `LLM_TIMEOUT_MS=30000`.
- The connection was aborted/rejected as a timeout error, which retried up to `LLM_MAX_RETRIES` (3 times).
- Once all attempts on `gemma3:4b` timed out (after 90+ seconds total), the resilient runner attempted fallback models (`mistral`, `phi3`).
- Because fallback models were not installed on the system, Ollama immediately returned an `HTTP 404: Not Found` response.
- The `404` exception was propagated back, caught by `streamingService.js`, and translated into the generic "high demand" error block.

---

## 2. Files Modified

- **[server/.env](file:///d:/GITHUB%20PROJECTS/NoteHive-main/NoteHive-main/server/.env)**:
  - Extended `LLM_TIMEOUT_MS` from `30000` to `120000` (2 minutes).
- **[server/providers/OllamaProvider.js](file:///d:/GITHUB%20PROJECTS/NoteHive-main/NoteHive-main/server/providers/OllamaProvider.js)**:
  - Cleaned up verbose logging, maintaining standard production logs.
  - Added stream check for NDJSON `parsed.error` chunks to catch model/connection failures occurring mid-generation.
- **[server/services/streamingService.js](file:///d:/GITHUB%20PROJECTS/NoteHive-main/NoteHive-main/server/services/streamingService.js)**:
  - Replaced the catch-all error block to stop masking actual exceptions.
  - Added pattern-matching translations to map error strings to user-friendly warnings for connection failure (`ECONNREFUSED`), missing models (`404`), or connection timeouts (`timeout`).

---

## 3. Verification Performed
- **Ollama tag communication check:** Verified model tags `/api/tags` returned installed models `gemma3:4b` and `nomic-embed-text`.
- **Nominal Direct Test (`test_stream.js`):** Executed streaming requests directly against Ollama to verify streaming tokens function correctly.
- **RAG Integration Test (`test_rag_stream.js`):** Verified database querying, sliding context memory retrieval, prompt template compiling, and token generation.
- **HTTP SSE Client Mock (`test_http_stream.js`):** Validated that an HTTP POST request to `http://localhost:5000/api/chat/session/:id/stream` with a JWT auth header returned a successful 200 chunked SSE stream containing metadata and streamed tokens, resolving into `[DONE]` cleanly.

---

## 4. Technical Debt
- **VRAM Allocation Warning:** If the host machine is low on memory, model loading may still exceed 2 minutes. The backend should ideally trigger a pre-warm load of the model during system boot.
- **Static Fallback Models:** Fallback models (`mistral`, `phi3`) are hardcoded in `.env`. These should ideally be verified at boot time to prevent attempting uninstalled models when fallback occurs.
