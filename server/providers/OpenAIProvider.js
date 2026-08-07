const { performance } = require("perf_hooks");
const LLMProvider = require("./LLMProvider");
const OpenAI = require("openai");
const env = require("../config/env");

class OpenAIProvider extends LLMProvider {
  constructor() {
    super();
    const apiKey = env.LLM_PROVIDER === "openrouter" 
      ? process.env.OPENROUTER_API_KEY 
      : process.env.OPENAI_API_KEY;
    const baseURL = env.LLM_PROVIDER === "openrouter"
      ? "https://openrouter.ai/api/v1"
      : undefined;

    console.log(`[OpenAIProvider] Constructor. provider=${env.LLM_PROVIDER}, apiKeyPrefix=${(apiKey || "").substring(0, 10)}, baseURL=${baseURL}`);

    this.client = new OpenAI({
      apiKey: apiKey || "dummy-key",
      baseURL,
    });
    this.providerName = env.LLM_PROVIDER === "openrouter" ? "OpenRouter" : "OpenAI";
  }

  getProviderName() {
    return this.providerName;
  }

  supportsStreaming() {
    return true;
  }

  async getAvailableModels() {
    return [env.OLLAMA_PRIMARY_MODEL || "openrouter/free"];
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

      console.log(`[OpenAIProvider] generate call: model=${model}, messagesLength=${messages.length}`);

      const response = await this.client.chat.completions.create({
        model,
        messages,
        temperature: config.temperature,
        max_tokens: config.maxOutputTokens,
      }, { signal });

      const text = (response.choices[0]?.message?.content || "").trim();
      const latency = performance.now() - start;
      const tokensCount = response.usage?.completion_tokens || 0;
      this.recordSuccess(latency, tokensCount);

      return {
        text,
        usage: {
          promptTokens: response.usage?.prompt_tokens || 0,
          completionTokens: tokensCount,
          totalTokens: response.usage?.total_tokens || 0,
        },
        latency,
        finishReason: response.choices[0]?.finish_reason || "STOP",
        provider: this.getProviderName(),
        model,
        raw: response,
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

      console.log(`[OpenAIProvider] generateStream call: model=${model}, max_tokens=${config.maxOutputTokens}`);

      const stream = await this.client.chat.completions.create({
        model,
        messages,
        temperature: config.temperature,
        max_tokens: config.maxOutputTokens,
        stream: true,
      }, { signal });

      let usageMetadata = null;

      const iterableStream = (async function* () {
        try {
          for await (const chunk of stream) {
            if (signal && signal.aborted) {
              throw new DOMException("The request was cancelled.", "AbortError");
            }
            const content = chunk.choices[0]?.delta?.content || "";
            if (content) {
              yield content;
            }
          }
          const latency = performance.now() - start;
          self.recordSuccess(latency, 0);
        } catch (err) {
          console.error("[OpenAIProvider] Stream generator catch:", err);
          throw err;
        }
      })();

      const getUsage = () => usageMetadata;

      return {
        stream: iterableStream,
        getUsage,
      };
    } catch (err) {
      this.recordFailure();
      throw err;
    }
  }

  async health() {
    return {
      provider: this.getProviderName(),
      healthy: true,
      model: env.OLLAMA_PRIMARY_MODEL || "openrouter/free",
      streaming: this.supportsStreaming(),
      latency: 0,
      availableModels: [env.OLLAMA_PRIMARY_MODEL || "openrouter/free"],
      fallbackModels: [],
    };
  }

  classifyError(error) {
    const errStr = String(error.message || error).toLowerCase();
    if (errStr.includes("401") || errStr.includes("unauthorized") || errStr.includes("api key")) {
      return { type: "AUTHENTICATION", isRetryable: false, shouldSwitch: false, status: 401 };
    }
    if (errStr.includes("403") || errStr.includes("forbidden")) {
      return { type: "PERMISSION", isRetryable: false, shouldSwitch: false, status: 403 };
    }
    if (errStr.includes("404") || errStr.includes("not found")) {
      return { type: "MODEL_NOT_FOUND", isRetryable: false, shouldSwitch: true, status: 404 };
    }
    return { type: "UNKNOWN", isRetryable: true, shouldSwitch: false, status: "Unknown Error" };
  }
}

module.exports = OpenAIProvider;
