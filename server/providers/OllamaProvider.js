const { performance } = require("perf_hooks");
const LLMProvider = require("./LLMProvider");
const env = require("../config/env");

class OllamaProvider extends LLMProvider {
  constructor() {
    super();
    this.baseUrl = env.OLLAMA_BASE_URL || "http://localhost:11434";
  }

  getProviderName() {
    return "Ollama";
  }

  supportsStreaming() {
    return true;
  }

  async getAvailableModels() {
    try {
      const response = await fetch(`${this.baseUrl}/api/tags`);
      if (!response.ok) {
        return env.OLLAMA_FALLBACK_MODELS || ["llama3", "mistral", "phi3"];
      }
      const data = await response.json();
      return (data.models || []).map(m => m.name);
    } catch (err) {
      return env.OLLAMA_FALLBACK_MODELS || ["llama3", "mistral", "phi3"];
    }
  }

  async generate(model, systemInstruction, prompt, config, signal) {
    this.recordRequest(model);
    const start = performance.now();
    try {
      const messages = [];
      if (systemInstruction) {
        messages.push({ role: "system", content: systemInstruction });
      }
      messages.push({ role: "user", content: prompt });

      const response = await fetch(`${this.baseUrl}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          messages,
          stream: false,
          options: {
            temperature: config.temperature,
            top_p: config.topP,
            num_predict: config.maxOutputTokens
          },
          keep_alive: env.OLLAMA_KEEP_ALIVE
        }),
        signal
      });

      if (!response.ok) {
        throw new Error(`HTTP Error ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();
      const text = (data.message?.content || "").trim();

      const latency = performance.now() - start;
      const tokensCount = data.eval_count || 0;
      this.recordSuccess(latency, tokensCount);

      return {
        text,
        usage: {
          promptTokens: data.prompt_eval_count || 0,
          completionTokens: tokensCount,
          totalTokens: (data.prompt_eval_count || 0) + tokensCount,
        },
        latency,
        finishReason: "STOP",
        provider: this.getProviderName(),
        model,
        raw: data,
      };
    } catch (err) {
      this.recordFailure();
      throw err;
    }
  }

  async generateStream(model, systemInstruction, prompt, config, signal) {
    this.recordRequest(model);
    const start = performance.now();
    const self = this;
    try {
      const messages = [];
      if (systemInstruction) {
        messages.push({ role: "system", content: systemInstruction });
      }
      messages.push({ role: "user", content: prompt });

      const requestUrl = `${this.baseUrl}/api/chat`;
      const requestPayload = {
        model,
        messages,
        stream: true,
        options: {
          temperature: config.temperature,
          top_p: config.topP,
          num_predict: config.maxOutputTokens
        },
        keep_alive: env.OLLAMA_KEEP_ALIVE
      };

      console.log(`[OLLAMA-PROVIDER] Outgoing stream request to ${requestUrl}:`, JSON.stringify(requestPayload, null, 2));

      const response = await fetch(requestUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestPayload),
        signal
      });

      console.log(`[OLLAMA-PROVIDER] Response headers received. status: ${response.status} ${response.statusText}`);

      if (!response.ok) {
        const errorText = await response.text().catch(() => "");
        console.error(`[OLLAMA-PROVIDER] Request failed. Status: ${response.status}, text: ${errorText}`);
        throw new Error(`HTTP Error ${response.status}: ${response.statusText} - ${errorText}`);
      }

      const decoder = new TextDecoder("utf-8");
      let buffer = "";
      let usageMetadata = null;

      const reader = response.body.getReader();
      const iterableStream = (async function* () {
        console.log("[OLLAMA-PROVIDER] Beginning async iterable stream reader loop");
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) {
              console.log("[OLLAMA-PROVIDER] Stream reader finished reading.");
              break;
            }
            if (signal && signal.aborted) {
              console.warn("[OLLAMA-PROVIDER] Request aborted during stream consumption");
              throw new DOMException("The request was cancelled.", "AbortError");
            }
            const decodedChunk = decoder.decode(value, { stream: true });
            buffer += decodedChunk;
            const lines = buffer.split("\n");
            buffer = lines.pop();

            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed) continue;
              console.log(`[OLLAMA-PROVIDER] Raw line chunk from Ollama: "${trimmed}"`);
              const parsed = JSON.parse(trimmed);
              if (parsed.error) {
                throw new Error(`Ollama stream error: ${parsed.error}`);
              }
              yield parsed.message?.content || "";
              if (parsed.done) {
                usageMetadata = {
                  promptTokens: parsed.prompt_eval_count || 0,
                  completionTokens: parsed.eval_count || 0,
                  totalTokens: (parsed.prompt_eval_count || 0) + (parsed.eval_count || 0)
                };
                const latency = performance.now() - start;
                console.log(`[OLLAMA-PROVIDER] Done received. Latency: ${latency}ms, Usage:`, usageMetadata);
                self.recordSuccess(latency, usageMetadata.completionTokens);
              }
            }
          }
        } finally {
          reader.releaseLock();
        }
      })();

      const getUsage = () => usageMetadata;

      return {
        stream: iterableStream,
        getUsage
      };
    } catch (err) {
      console.error("[OLLAMA-PROVIDER] Error inside generateStream:", err);
      this.recordFailure();
      throw err;
    }
  }

  async health() {
    const start = performance.now();
    try {
      const availableModels = await this.getAvailableModels();
      const latency = performance.now() - start;
      return {
        provider: this.getProviderName(),
        healthy: true,
        model: env.OLLAMA_PRIMARY_MODEL || "llama3",
        streaming: this.supportsStreaming(),
        latency: Math.round(latency),
        availableModels,
        fallbackModels: env.OLLAMA_FALLBACK_MODELS,
      };
    } catch (err) {
      return {
        provider: this.getProviderName(),
        healthy: false,
        model: env.OLLAMA_PRIMARY_MODEL || "llama3",
        streaming: this.supportsStreaming(),
        latency: 0,
        availableModels: [],
        fallbackModels: env.OLLAMA_FALLBACK_MODELS,
        error: err.message,
      };
    }
  }

  classifyError(error) {
    const errStr = String(error.message || error).toLowerCase();

    if (
      errStr.includes("404") || 
      errStr.includes("not found") || 
      errStr.includes("not_found") || 
      errStr.includes("model not found") || 
      errStr.includes("does not exist") ||
      errStr.includes("not exist")
    ) {
      return { type: "MODEL_NOT_FOUND", isRetryable: false, shouldSwitch: true, status: 404 };
    }

    if (
      errStr.includes("401") || 
      errStr.includes("unauthorized")
    ) {
      return { type: "AUTHENTICATION", isRetryable: false, shouldSwitch: false, status: 401 };
    }

    if (
      errStr.includes("403") || 
      errStr.includes("forbidden") || 
      errStr.includes("permission denied")
    ) {
      return { type: "PERMISSION", isRetryable: false, shouldSwitch: false, status: 403 };
    }

    if (
      errStr.includes("400") || 
      errStr.includes("bad request") || 
      errStr.includes("invalid argument")
    ) {
      return { type: "BAD_REQUEST", isRetryable: false, shouldSwitch: false, status: 400 };
    }

    if (
      errStr.includes("429") || 
      errStr.includes("rate limit") || 
      errStr.includes("too many requests")
    ) {
      return { type: "RATE_LIMIT", isRetryable: true, shouldSwitch: false, status: 429 };
    }

    if (
      errStr.includes("500") || errStr.includes("internal server error") ||
      errStr.includes("502") || errStr.includes("bad gateway") ||
      errStr.includes("503") || errStr.includes("service unavailable") ||
      errStr.includes("504") || errStr.includes("gateway timeout")
    ) {
      let code = 503;
      if (errStr.includes("500")) code = 500;
      else if (errStr.includes("502")) code = 502;
      else if (errStr.includes("504")) code = 504;
      return { type: "SERVER_ERROR", isRetryable: true, shouldSwitch: false, status: code };
    }

    if (errStr.includes("timeout") || errStr.includes("etimedout")) {
      return { type: "TIMEOUT", isRetryable: true, shouldSwitch: false, status: 408 };
    }

    if (
      errStr.includes("network") || 
      errStr.includes("econnreset") || 
      errStr.includes("econnrefused") || 
      errStr.includes("socket hang up") || 
      errStr.includes("fetch failed") ||
      errStr.includes("dns") ||
      errStr.includes("connect")
    ) {
      return { type: "NETWORK", isRetryable: true, shouldSwitch: false, status: "Network Error" };
    }

    return { type: "UNKNOWN", isRetryable: true, shouldSwitch: false, status: "Unknown Error" };
  }
}

module.exports = OllamaProvider;
