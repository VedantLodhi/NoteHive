/**
 * Services/promptService.js
 * Builds clean prompts and system instructions for Retrieval-Augmented Generation (RAG).
 * Minimizes hallucination by grounding generation inside context bounds.
 */

/**
 * Builds the system instruction and prompt for Gemini grounding.
 * 
 * @param {String} question - User question
 * @param {Array<Object>} chunks - Retrieved document chunks
 * @returns {Object} { systemInstruction, prompt }
 */
const buildContextPrompt = (question, chunks) => {
  // Format each retrieved chunk clean and numbered
  const formattedContext = chunks
    .map((chunk, index) => {
      const pageInfo = chunk.metadata?.pageNumber ? ` (Page ${chunk.metadata.pageNumber})` : "";
      return `[Source ${index + 1}]${pageInfo} (Chunk index: ${chunk.chunkIndex})\nContent excerpt:\n"${chunk.chunkText.trim()}"`;
    })
    .join("\n\n---\n\n");

  // Detailed system instructions to enforce absolute grounding and prevent hallucination
  const systemInstruction = `You are NoteHive's premium AI Assistant. Your task is to answer the user's question using ONLY the facts and information from the Context excerpts provided.

CRITICAL INSTRUCTIONS:
1. Grounding: Answer the question using ONLY the provided Context sections. Do not assume, extrapolate, speculate, or include outside facts. If it is not in the Context, you do not know it.
2. Exact Fallback: If the answer is not clearly and explicitly stated in the provided Context, you MUST respond with exactly this text and absolutely nothing else:
"The answer could not be found in the uploaded document."
3. Style: Keep answers concise, factual, professional, and clear. Avoid preambles ("Based on the context...", "According to the document...") and answer directly.
4. Citations: Where applicable, cite the sources by referencing their bracketed notation (e.g. [Source 1], [Source 2]) at the end of relevant sentences to help the user locate the reference.`;

  const prompt = `Below is the Context retrieved from the user's private document, followed by their Question.

=== CONTEXT START ===
${formattedContext || "No context chunks were retrieved."}
=== CONTEXT END ===

Question: ${question}

Grounded Answer:`;

  return {
    systemInstruction,
    prompt,
  };
};

/**
 * Builds system instruction and conversational grounding prompt for Gemini.
 * 
 * @param {String} question - User's latest follow-up question
 * @param {Array<Object>} chunks - Retrieved context chunks
 * @param {String} memoryContext - Formatted recent dialogue thread history
 * @returns {Object} { systemInstruction, prompt }
 */
const buildConversationalContextPrompt = (question, chunks, memoryContext) => {
  // Format each retrieved chunk clean and numbered
  const formattedContext = chunks
    .map((chunk, index) => {
      const pageInfo = chunk.metadata?.pageNumber ? ` (Page ${chunk.metadata.pageNumber})` : "";
      return `[Source ${index + 1}]${pageInfo} (Chunk index: ${chunk.chunkIndex})\nContent excerpt:\n"${chunk.chunkText.trim()}"`;
    })
    .join("\n\n---\n\n");

  // Detailed system instructions to enforce absolute grounding and prevent hallucination
  const systemInstruction = `You are NoteHive's premium AI Assistant with conversational memory. Your task is to answer the user's latest question using ONLY the facts and information from the provided Context excerpts below.

CRITICAL INSTRUCTIONS:
1. Grounding: Answer the question using ONLY the provided Context sections. Do not assume, extrapolate, speculate, or include outside facts. Conversation history is provided only for conversational context (so you know what "it" or "they" refers to), but you MUST NOT draw answers from memory unless it is explicitly present in the Context excerpts.
2. Exact Fallback: If the answer is not clearly and explicitly stated in the provided Context, you MUST respond with exactly this text and absolutely nothing else:
"The answer could not be found in the uploaded document."
3. Style: Keep answers concise, factual, professional, and clear. Avoid preambles and answer directly.
4. Citations: Cite reference sources by matching bracketed notations (e.g. [Source 1], [Source 2]) at the end of relevant sentences.
5. Prioritize Context: Conversation memory should NEVER override document grounding. Document context remains the absolute primary source of truth.`;

  const prompt = `Below is the Conversation History followed by the newly retrieved Context from the user's private document, and then their latest Question.

=== CONVERSATION HISTORY ===
${memoryContext || "No previous exchanges in this session."}

=== CURRENT DOCUMENT CONTEXT ===
${formattedContext || "No context chunks were retrieved."}

=== LATEST QUESTION ===
Question: ${question}

Grounded Answer:`;

  return {
    systemInstruction,
    prompt,
  };
};
/**
 * Builds the summary prompt for the document context.
 * 
 * @param {String} question - The user's query
 * @param {String} fullContext - The compiled full document text chunks
 * @returns {Object} { systemInstruction, prompt }
 */
const buildSummaryPrompt = (question, fullContext) => {
  const systemInstruction = `You are NoteHive's premium AI Assistant. Your task is to analyze the provided document context and generate a grounded, comprehensive summary.

CRITICAL INSTRUCTIONS:
1. Grounding: Rely ONLY on the provided Document Context. Do not invent, extrapolate, or include outside facts. Anything not in the context must not be included.
2. Structure: Produce a beautiful, highly structured Markdown output containing:
   - A concise overview of the entire document
   - Key topics / major sections
   - Important concepts defined
   - Major takeaways
3. Avoid Preambles: Start directly with the summary, using high-quality SaaS typography styles (headers, lists, bold elements).`;

  const prompt = `You are analyzing a document.

Create:
- a concise overview
- key topics
- important concepts
- major takeaways

ONLY use the provided context. Do not invent information.

Document Context:
${fullContext}

User Query: ${question}

Structured Markdown Summary:`;

  return {
    systemInstruction,
    prompt,
  };
};

module.exports = {
  buildContextPrompt,
  buildConversationalContextPrompt,
  buildSummaryPrompt,
};
