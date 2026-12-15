"use strict";

const groqProvider = require("./providers/groqProvider");
const { getProviderConfig } = require("./providers/aiProvider");

/**
 * Provider-neutral AI service used by controllers and RAG.
 * Text generation is routed through the configured Groq provider.
 *
 * Embeddings are intentionally handled by the separate embedding service.
 */

function assertGroqProvider() {
    const config = getProviderConfig();

    if (config.provider !== "groq") {
        throw new Error(
            `aiService currently requires AI_PROVIDER=groq; received "${config.provider}".`
        );
    }

    return config;
}

function getModelName() {
    return assertGroqProvider().model;
}

function normalizeGenerationOptions(options = {}) {
    return {
        model: options.model,
        temperature: options.temperature,
        maxTokens:
            options.maxOutputTokens ??
            options.maxTokens,
        systemPrompt:
            options.systemInstruction ??
            options.systemPrompt,
    };
}

/**
 * Backwards-compatible text generation API.
 * Existing callers may continue using generateText(prompt, options).
 */
async function generateText(prompt, options = {}) {
    if (typeof prompt !== "string" || !prompt.trim()) {
        throw new Error("AI prompt must be a non-empty string.");
    }

    const config = assertGroqProvider();
    const result = await groqProvider.generate({
        prompt,
        ...normalizeGenerationOptions(options),
        model: options.model || config.model,
    });

    if (!result || typeof result.text !== "string" || !result.text.trim()) {
        throw new Error("AI provider returned an empty response.");
    }

    return {
        text: result.text.trim(),
        model: result.model || config.model,
        interactionId: null,
        steps: [],
        usage: result.usage || null,
        finishReason: result.finishReason || null,
        raw: result,
    };
}

/**
 * Generate a JSON object through the provider's structured-output API.
 * The caller remains responsible for validating application-specific schema.
 */
async function generateStructured(prompt, options = {}) {
    if (typeof prompt !== "string" || !prompt.trim()) {
        throw new Error("AI prompt must be a non-empty string.");
    }

    const config = assertGroqProvider();
    const result = await groqProvider.generateStructured({
        prompt,
        ...normalizeGenerationOptions(options),
        model: options.model || config.model,
    });

    return {
        ...result,
        interactionId: null,
        steps: [],
        raw: result,
    };
}

/**
 * Provider-neutral service does not preserve remote conversation IDs.
 * Pass conversation history as messages in a future explicit implementation.
 */
async function continueConversation() {
    throw new Error(
        "Conversation continuation is not supported by the current AI service."
    );
}

/**
 * Tool execution must be implemented explicitly for the selected provider.
 * This method fails clearly instead of silently ignoring tool requests.
 */
async function runWithTools() {
    throw new Error(
        "Tool-calling orchestration is not implemented in the current AI service."
    );
}

module.exports = {
    generateText,
    generateStructured,
    continueConversation,
    runWithTools,
    getModelName,
};
