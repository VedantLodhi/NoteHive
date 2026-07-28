/**
 * providers/LLMProvider.js
 * Abstract base class defining the standard contract for LLM provider plugins.
 */
class LLMProvider {
  constructor() {
    this.metrics = {
      totalRequests: 0,
      successfulRequests: 0,
      failedRequests: 0,
      retryCount: 0,
      timeoutCount: 0,
      avgLatency: 0,
      avgTokensGenerated: 0,
      activeModel: "None",
      lastFailureTimestamp: null,
    };
  }

  /**
   * Generates a normalized response.
   * @returns {Promise<Object>} { text, usage: { promptTokens, completionTokens, totalTokens }, latency, finishReason, provider, model, raw }
   */
  async generate(model, systemInstruction, prompt, config, signal) {
    throw new Error("generate() must be implemented by subclass.");
  }

  /**
   * Generates a stream of token text chunks.
   * @returns {Promise<Object>} { stream, getUsage: () => usage }
   */
  async generateStream(model, systemInstruction, prompt, config, signal) {
    throw new Error("generateStream() must be implemented by subclass.");
  }

  /**
   * Checks the health of this provider connection.
   * @returns {Promise<Object>} health status
   */
  async health() {
    throw new Error("health() must be implemented by subclass.");
  }

  /**
   * Classifies provider-specific errors into standard error categories.
   * @returns {Object} { type: String, isRetryable: Boolean, shouldSwitch: Boolean, status: String|Number }
   */
  classifyError(error) {
    throw new Error("classifyError() must be implemented by subclass.");
  }

  /**
   * Discovers and retrieves available models from this provider.
   * @returns {Promise<Array<String>>} available models
   */
  async getAvailableModels() {
    throw new Error("getAvailableModels() must be implemented by subclass.");
  }

  /**
   * Returns provider name.
   */
  getProviderName() {
    throw new Error("getProviderName() must be implemented by subclass.");
  }

  /**
   * Indicates if streaming generation is supported.
   */
  supportsStreaming() {
    return true; // Default to true
  }

  /**
   * Returns internal metrics tracking data.
   */
  getMetrics() {
    return { ...this.metrics };
  }

  // --- Metrics Helper Methods ---

  recordRequest(model) {
    this.metrics.totalRequests += 1;
    this.metrics.activeModel = model || "None";
  }

  recordSuccess(latencyMs, tokensCount) {
    this.metrics.successfulRequests += 1;
    
    // Running averages
    const successCount = this.metrics.successfulRequests;
    this.metrics.avgLatency = ((this.metrics.avgLatency * (successCount - 1)) + latencyMs) / successCount;
    
    if (tokensCount !== undefined && tokensCount !== null) {
      this.metrics.avgTokensGenerated = ((this.metrics.avgTokensGenerated * (successCount - 1)) + tokensCount) / successCount;
    }
  }

  recordFailure() {
    this.metrics.failedRequests += 1;
    this.metrics.lastFailureTimestamp = new Date().toISOString();
  }

  recordRetry() {
    this.metrics.retryCount += 1;
  }

  recordTimeout() {
    this.metrics.timeoutCount += 1;
  }
}

module.exports = LLMProvider;
