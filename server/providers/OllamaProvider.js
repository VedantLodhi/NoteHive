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
          }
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

      const response = await fetch(`${this.baseUrl}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          messages,
          stream: true,
          options: {
            temperature: config.temperature,
            top_p: config.topP,
            num_predict: config.maxOutputTokens
          }
        }),
        signal
      });

      if (!response.ok) {
        throw new Error(`HTTP Error ${response.status}: ${response.statusText}`);
      }

      const decoder = new TextDecoder("utf-8");
      let buffer = "";
      let usageMetadata = null;

      const iterableStream = (async function* () {
        for await (const chunk of response.body) {
          if (signal && signal.aborted) {
            throw new DOMException("The request was cancelled.", "AbortError");
          }
          buffer += decoder.decode(chunk, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop();

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed) continue;
            const parsed = JSON.parse(trimmed);
            yield parsed.message?.content || "";
            if (parsed.done) {
              usageMetadata = {
                promptTokens: parsed.prompt_eval_count || 0,
                completionTokens: parsed.eval_count || 0,
                totalTokens: (parsed.prompt_eval_count || 0) + (parsed.eval_count || 0)
              };
              const latency = performance.now() - start;
              self.recordSuccess(latency, usageMetadata.completionTokens);
            }
          }
        }
      })();

      const getUsage = () => usageMetadata;

      return {
        stream: iterableStream,
        getUsage
      };
    } catch (err) {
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
