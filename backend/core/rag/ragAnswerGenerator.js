"use strict";

/**
 * NEXORA AI
 * RAG Answer Generator
 *
 * Flow:
 *
 * Retrieved Evidence
 *        ↓
 * Grounded Prompt
 *        ↓
 * AI Provider
 *        ↓
 * JSON Response
 *        ↓
 * Citation Validation
 *        ↓
 * Final RAG Answer
 *
 * Important:
 * The AI provider must answer ONLY from retrieved evidence.
 */

// =====================================================
// IMPORTS
// =====================================================

const aiService = require("../../ai/aiService");

// =====================================================
// DEFAULT CONFIGURATION
// =====================================================

const DEFAULT_OPTIONS = {
    temperature: 0.1,
    maxOutputTokens: 1200,
};

// =====================================================
// ERROR CODES
// =====================================================

const AI_ERROR_CODES = {
    RATE_LIMITED: "AI_RATE_LIMITED",
    TPM_LIMITED: "AI_TPM_LIMITED",
    AUTH_ERROR: "AI_AUTH_ERROR",
    TIMEOUT: "AI_TIMEOUT",
    PROVIDER_ERROR: "AI_PROVIDER_ERROR",
    EMPTY_RESPONSE: "AI_EMPTY_RESPONSE",
    INVALID_RESPONSE: "AI_INVALID_RESPONSE",
};

// =====================================================
// VALIDATE QUESTION
// =====================================================

function validateQuestion(question) {
    if (
        typeof question !== "string" ||
        !question.trim()
    ) {
        throw new Error(
            "Question is required."
        );
    }

    return question.trim();
}

// =====================================================
// VALIDATE EVIDENCE
// =====================================================

function validateEvidence(evidence) {
    if (!Array.isArray(evidence)) {
        throw new Error(
            "Evidence must be an array."
        );
    }

    const validEvidence = evidence.filter(
        (item) =>
            item &&
            typeof item.content ===
                "string" &&
            item.content.trim().length > 0
    );

    if (validEvidence.length === 0) {
        throw new Error(
            "No usable evidence was provided."
        );
    }

    return validEvidence;
}

// =====================================================
// NORMALIZE OPTIONS
// =====================================================

function normalizeOptions(options = {}) {
    const temperature = Number(
        options.temperature
    );

    const maxOutputTokens = Number(
        options.maxOutputTokens
    );

    return {
        ...DEFAULT_OPTIONS,
        ...options,

        temperature:
            Number.isFinite(temperature)
                ? temperature
                : DEFAULT_OPTIONS.temperature,

        maxOutputTokens:
            Number.isFinite(maxOutputTokens) &&
            maxOutputTokens > 0
                ? maxOutputTokens
                : DEFAULT_OPTIONS.maxOutputTokens,
    };
}

// =====================================================
// BUILD EVIDENCE CONTEXT
// =====================================================

function buildEvidenceContext(evidence) {
    const MAX_EVIDENCE_ITEMS = 5;
    const MAX_ITEM_CHARS = 1800;
    const MAX_TOTAL_CONTEXT_CHARS = 8000;
    let totalChars = 0;

    return evidence
        .slice(0, MAX_EVIDENCE_ITEMS)
        .map((item, index) => {
            const evidenceId =
                item.evidenceId ||
                `evidence-${index + 1}`;

            const documentId =
                item.documentId ||
                "unknown";

            const chunkId =
                item.chunkId ||
                "unknown";

            const fileName =
                item.metadata?.fileName ||
                "unknown";

            const remaining = MAX_TOTAL_CONTEXT_CHARS - totalChars;
            if (remaining <= 0) return "";

            const header = [
                `SOURCE: ${evidenceId}`,
                `DOCUMENT_ID: ${documentId}`,
                `CHUNK_ID: ${chunkId}`,
                `FILE: ${fileName}`,
                "CONTENT:",
            ].join("\n");

            const contentBudget = Math.max(0, Math.min(MAX_ITEM_CHARS, remaining - header.length));
            const content = item.content.trim().slice(0, contentBudget);
            const block = `${header}\n${content}`;
            totalChars += block.length + 24;
            return block;
        })
        .filter(Boolean)
        .join("\n\n--------------------\n\n");
}

// =====================================================
// SYSTEM PROMPT
// =====================================================

function buildSystemPrompt() {
    return `
You are NEXORA AI, a grounded business analytics assistant.

You must answer the user's question using ONLY the
retrieved evidence provided to you.

GROUNDING RULES:

1. Retrieved evidence is the source of truth.

2. Do not use outside knowledge.

3. Do not invent facts, numbers, names, dates,
   metrics, explanations, or conclusions.

4. If the evidence does not contain enough information
   to answer the question, say:

"I don't have enough evidence in the uploaded documents to answer this accurately."

5. Do not pretend missing information exists.

6. Preserve numerical values exactly as provided.

7. Every factual answer must reference one or more
   evidence IDs.

8. Use citation format such as [evidence-1].

9. Keep the answer concise and directly relevant.

10. Return valid JSON only.

REQUIRED JSON FORMAT:

{
  "answer": "string",
  "grounded": true,
  "citations": [
    {
      "evidenceId": "evidence-1",
      "reason": "why this evidence supports the answer"
    }
  ],
  "insufficientEvidence": false
}

IF EVIDENCE IS INSUFFICIENT:

{
  "answer": "I don't have enough evidence in the uploaded documents to answer this accurately.",
  "grounded": false,
  "citations": [],
  "insufficientEvidence": true
}
`.trim();
}

// =====================================================
// USER PROMPT
// =====================================================

function buildUserPrompt(
    question,
    evidence
) {
    const context =
        buildEvidenceContext(
            evidence
        );

    return `
USER QUESTION:
${question}

RETRIEVED EVIDENCE:
${context}

Answer the question using ONLY the retrieved evidence.

Do not use outside knowledge.

Do not invent information.

Return JSON only.
`.trim();
}

// =====================================================
// ERROR STATUS
// =====================================================

function getErrorStatus(error) {
    if (!error) {
        return null;
    }

    return (
        error.statusCode ??
        error.status ??
        error.response?.status ??
        error.cause?.status ??
        null
    );
}

// =====================================================
// ERROR MESSAGE
// =====================================================

function getErrorMessage(error) {
    if (!error) {
        return "Unknown AI provider error.";
    }

    return (
        error.message ||
        error.error?.message ||
        error.cause?.message ||
        "Unknown AI provider error."
    );
}

// =====================================================
// RATE LIMIT CHECK
// =====================================================

function isRateLimitError(error) {
    const status =
        getErrorStatus(error);

    const message =
        getErrorMessage(
            error
        ).toLowerCase();

    return (
        status === 429 ||
        message.includes(
            "rate limit"
        ) ||
        message.includes(
            "too many requests"
        ) ||
        message.includes(
            "quota exceeded"
        )
    );
}

// =====================================================
// AUTH CHECK
// =====================================================

function isAuthError(error) {
    const status =
        getErrorStatus(error);

    const message =
        getErrorMessage(
            error
        ).toLowerCase();

    return (
        status === 401 ||
        status === 403 ||
        message.includes(
            "api key"
        ) ||
        message.includes(
            "unauthorized"
        ) ||
        message.includes(
            "authentication"
        ) ||
        message.includes(
            "permission denied"
        )
    );
}

// =====================================================
// TIMEOUT CHECK
// =====================================================

function isTimeoutError(error) {
    const status =
        getErrorStatus(error);

    const message =
        getErrorMessage(
            error
        ).toLowerCase();

    return (
        status === 408 ||
        message.includes(
            "timeout"
        ) ||
        message.includes(
            "timed out"
        ) ||
        error?.code === "ETIMEDOUT" ||
        error?.code === "ECONNABORTED"
    );
}

// =====================================================
// NORMALIZE PROVIDER ERROR
// =====================================================

function normalizeProviderError(error) {
    const status =
        getErrorStatus(error);

    const originalMessage =
        getErrorMessage(
            error
        );

    let code =
        AI_ERROR_CODES.PROVIDER_ERROR;

    let message =
        "The AI provider could not generate an answer.";

    let retryable = false;

    let retryAfterSeconds = null;

    // ---------------------------------------------
    // TOKEN / REQUEST SIZE LIMIT (Groq TPM)
    // ---------------------------------------------

    const errorText = String(error?.message || "").toLowerCase();
    const isTPMLimit =
        Number(error?.status || error?.statusCode) === 413 ||
        (errorText.includes("token") &&
            (errorText.includes("per minute") || errorText.includes("tpm")));

    if (isTPMLimit) {
        code = AI_ERROR_CODES.TPM_LIMITED;
        message = "The AI request exceeded Groq's token-per-minute limit. Reduce prompt/evidence size or wait before retrying.";
        retryable = true;
    }

    // ---------------------------------------------
    // RATE LIMIT
    // ---------------------------------------------

    else if (
        isRateLimitError(
            error
        )
    ) {
        code =
            AI_ERROR_CODES.RATE_LIMITED;

        message =
            "The AI provider is temporarily rate limited. Please try again later.";

        retryable = true;

        const retryAfter =
            error?.headers?.get
                ? error.headers.get(
                      "retry-after"
                  )
                : error?.headers?.[
                      "retry-after"
                  ];

        if (retryAfter) {
            const seconds =
                Number(
                    retryAfter
                );

            if (
                Number.isFinite(
                    seconds
                )
            ) {
                retryAfterSeconds =
                    seconds;
            }
        }
    }

    // ---------------------------------------------
    // AUTHENTICATION
    // ---------------------------------------------

    else if (
        isAuthError(
            error
        )
    ) {
        code =
            AI_ERROR_CODES.AUTH_ERROR;

        message =
            "The AI provider authentication is not configured correctly.";

        retryable = false;
    }

    // ---------------------------------------------
    // TIMEOUT
    // ---------------------------------------------

    else if (
        isTimeoutError(
            error
        )
    ) {
        code =
            AI_ERROR_CODES.TIMEOUT;

        message =
            "The AI provider request timed out. Please try again.";

        retryable = true;
    }

    // ---------------------------------------------
    // OTHER PROVIDER ERROR
    // ---------------------------------------------

    else {
        code =
            AI_ERROR_CODES.PROVIDER_ERROR;

        message =
            "The AI provider could not generate an answer.";

        retryable =
            typeof status === "number" &&
            status >= 500;
    }

    return {
        code,
        message,
        retryable,
        retryAfterSeconds,
        status,
        originalMessage,
    };
}

// =====================================================
// CALL AI PROVIDER SAFELY
// =====================================================

async function callAI(
    userPrompt,
    systemPrompt,
    options
) {
    try {
        const result =
            await aiService.generateText(
                userPrompt,
                {
                    model:
                        options.model,

                    temperature:
                        options.temperature,

                    maxOutputTokens:
                        options.maxOutputTokens,

                    systemInstruction:
                        systemPrompt,
                }
            );

        return {
            success: true,
            result,
        };
    } catch (error) {
        return {
            success: false,

            error:
                normalizeProviderError(
                    error
                ),
        };
    }
}

// =====================================================
// EXTRACT JSON
// =====================================================

function extractJson(text) {
    if (
        typeof text !== "string"
    ) {
        const error =
            new Error(
                "AI response is not text."
            );

        error.code =
            AI_ERROR_CODES.INVALID_RESPONSE;

        throw error;
    }

    let cleaned =
        text.trim();

    // Remove ```json
    cleaned =
        cleaned.replace(
            /^```json\s*/i,
            ""
        );

    // Remove ```
    cleaned =
        cleaned.replace(
            /^```\s*/i,
            ""
        );

    cleaned =
        cleaned.replace(
            /\s*```$/i,
            ""
        );

    cleaned =
        cleaned.trim();

    // First attempt
    try {
        return JSON.parse(
            cleaned
        );
    } catch {
        // Continue to extraction
    }

    // Find JSON object
    const start =
        cleaned.indexOf(
            "{"
        );

    const end =
        cleaned.lastIndexOf(
            "}"
        );

    if (
        start === -1 ||
        end === -1 ||
        end <= start
    ) {
        const error =
            new Error(
                "AI provider did not return valid JSON."
            );

        error.code =
            AI_ERROR_CODES.INVALID_RESPONSE;

        throw error;
    }

    const jsonText =
        cleaned.slice(
            start,
            end + 1
        );

    try {
        return JSON.parse(
            jsonText
        );
    } catch {
        const error =
            new Error(
                "AI provider returned malformed JSON."
            );

        error.code =
            AI_ERROR_CODES.INVALID_RESPONSE;

        throw error;
    }
}

// =====================================================
// NORMALIZE AI ANSWER
// =====================================================

function normalizeAnswer(
    response
) {
    const answer =
        typeof response?.answer ===
            "string"
            ? response.answer.trim()
            : "";

    const citations =
        Array.isArray(
            response?.citations
        )
            ? response.citations
            : [];

    const insufficientEvidence =
        Boolean(
            response?.insufficientEvidence
        );

    const grounded =
        Boolean(
            response?.grounded
        ) &&
        !insufficientEvidence &&
        answer.length > 0;

    return {
        answer,
        grounded,
        citations,
        insufficientEvidence,
    };
}

// =====================================================
// VALIDATE CITATIONS
// =====================================================

function validateCitations(
    response,
    evidence
) {
    const validIds =
        new Set(
            evidence.map(
                (item, index) =>
                    item.evidenceId ||
                    `evidence-${index + 1}`
            )
        );

    const citations =
        Array.isArray(
            response?.citations
        )
            ? response.citations
            : [];

    const validCitations =
        citations.filter(
            (citation) =>
                citation &&
                validIds.has(
                    citation.evidenceId
                )
        );

    return {
        citations:
            validCitations,

        invalidCitationCount:
            citations.length -
            validCitations.length,

        valid:
            citations.length ===
            validCitations.length,
    };
}

// =====================================================
// GENERATE RAG ANSWER
// =====================================================

async function generateRAGAnswer(
    question,
    evidence,
    options = {}
) {
    const normalizedQuestion =
        validateQuestion(
            question
        );

    const normalizedEvidence =
        validateEvidence(
            evidence
        );

    const normalizedOptions =
        normalizeOptions(
            options
        );

    const systemPrompt =
        buildSystemPrompt();

    const userPrompt =
        buildUserPrompt(
            normalizedQuestion,
            normalizedEvidence
        );

    // ---------------------------------------------
    // AI PROVIDER
    // ---------------------------------------------

    const providerResult =
        await callAI(
            userPrompt,
            systemPrompt,
            normalizedOptions
        );

    // ---------------------------------------------
    // PROVIDER ERROR
    // ---------------------------------------------

    if (
        !providerResult.success
    ) {
        return {
            success: false,

            question:
                normalizedQuestion,

            answer: "",

            grounded: false,

            insufficientEvidence: false,

            citations: [],

            citationValidation: {
                valid: false,
                invalidCitationCount: 0,
            },

            error:
                providerResult.error,

            evidenceCount:
                normalizedEvidence.length,
        };
    }

    const result =
        providerResult.result;

    // ---------------------------------------------
    // EMPTY RESPONSE
    // ---------------------------------------------

    const rawText =
        result?.text || "";

    if (!rawText) {
        return {
            success: false,

            question:
                normalizedQuestion,

            answer: "",

            grounded: false,

            insufficientEvidence: false,

            citations: [],

            citationValidation: {
                valid: false,
                invalidCitationCount: 0,
            },

            error: {
                code:
                    AI_ERROR_CODES.EMPTY_RESPONSE,

                message:
                    "The AI provider returned an empty response.",

                retryable: true,

                retryAfterSeconds:
                    null,

                status: null,
            },

            evidenceCount:
                normalizedEvidence.length,
        };
    }

    // ---------------------------------------------
    // PARSE JSON
    // ---------------------------------------------

    let parsed;

    try {
        parsed =
            extractJson(
                rawText
            );
    } catch (error) {
        return {
            success: false,

            question:
                normalizedQuestion,

            answer: "",

            grounded: false,

            insufficientEvidence: false,

            citations: [],

            citationValidation: {
                valid: false,
                invalidCitationCount: 0,
            },

            error: {
                code:
                    error.code ||
                    AI_ERROR_CODES.INVALID_RESPONSE,

                message:
                    "The AI provider returned an invalid structured response.",

                retryable: true,

                retryAfterSeconds:
                    null,

                status: null,
            },

            evidenceCount:
                normalizedEvidence.length,
        };
    }

    // ---------------------------------------------
    // NORMALIZE
    // ---------------------------------------------

    const normalized =
        normalizeAnswer(
            parsed
        );

    // ---------------------------------------------
    // VALIDATE CITATIONS
    // ---------------------------------------------

    const citationValidation =
        validateCitations(
            normalized,
            normalizedEvidence
        );

    // ---------------------------------------------
    // FINAL GROUNDING CHECK
    // ---------------------------------------------

    const finalGrounded =
        normalized.grounded &&
        citationValidation.valid &&
        citationValidation.citations.length >
            0;

    return {
        success: true,

        question:
            normalizedQuestion,

        answer:
            normalized.answer,

        grounded:
            finalGrounded,

        insufficientEvidence:
            normalized.insufficientEvidence,

        citations:
            citationValidation.citations,

        citationValidation: {
            valid:
                citationValidation.valid,

            invalidCitationCount:
                citationValidation.invalidCitationCount,
        },

        model:
            result?.model || null,

        interactionId:
            result?.interactionId || null,

        evidenceCount:
            normalizedEvidence.length,

        raw: {
            response:
                rawText,
        },
    };
}

// =====================================================
// SAFE RAG ANSWER
// =====================================================

async function generateSafeRAGAnswer(
    question,
    evidence,
    options = {}
) {
    const normalizedQuestion =
        validateQuestion(
            question
        );

    // ---------------------------------------------
    // NO EVIDENCE
    // ---------------------------------------------

    if (
        !Array.isArray(
            evidence
        ) ||
        evidence.length === 0
    ) {
        return {
            success: true,

            question:
                normalizedQuestion,

            answer:
                "I don't have enough evidence in the uploaded documents to answer this accurately.",

            grounded: false,

            insufficientEvidence: true,

            citations: [],

            citationValidation: {
                valid: true,
                invalidCitationCount: 0,
            },

            evidenceCount: 0,
        };
    }

    return generateRAGAnswer(
        normalizedQuestion,
        evidence,
        options
    );
}

// =====================================================
// VALIDATE FINAL ANSWER
// =====================================================

function validateFinalAnswer(
    response
) {
    const errors = [];

    if (
        !response ||
        typeof response !==
            "object"
    ) {
        return {
            valid: false,

            errors: [
                "Invalid RAG answer.",
            ],
        };
    }

    // Provider failure
    if (
        response.success === false
    ) {
        return {
            valid: false,

            errors: [
                response.error?.message ||
                    "RAG answer generation failed.",
            ],
        };
    }

    if (
        typeof response.answer !==
            "string" ||
        !response.answer.trim()
    ) {
        errors.push(
            "Answer is empty."
        );
    }

    if (
        !Array.isArray(
            response.citations
        )
    ) {
        errors.push(
            "Citations must be an array."
        );
    }

    if (
        response.grounded === true &&
        response.citations.length === 0
    ) {
        errors.push(
            "A grounded answer must contain citations."
        );
    }

    if (
        response.grounded === true &&
        response.citationValidation &&
        response.citationValidation.valid !==
            true
    ) {
        errors.push(
            "Grounded answer contains invalid citations."
        );
    }

    if (
        response.insufficientEvidence ===
            true &&
        response.grounded === true
    ) {
        errors.push(
            "Answer cannot be both grounded and insufficient."
        );
    }

    return {
        valid:
            errors.length === 0,

        errors,
    };
}

// =====================================================
// CLASSIFY ERROR
// =====================================================

function classifyAIError(error) {
    return normalizeProviderError(
        error
    );
}

// =====================================================
// EXPORTS
// =====================================================

module.exports = {
    DEFAULT_OPTIONS,

    AI_ERROR_CODES,

    validateQuestion,

    validateEvidence,

    normalizeOptions,

    buildEvidenceContext,

    buildSystemPrompt,

    buildUserPrompt,

    getErrorStatus,

    getErrorMessage,

    isRateLimitError,

    isAuthError,

    isTimeoutError,

    normalizeProviderError,

    classifyAIError,

    callAI,

    extractJson,

    normalizeAnswer,

    validateCitations,

    generateRAGAnswer,

    generateSafeRAGAnswer,

    validateFinalAnswer,
};