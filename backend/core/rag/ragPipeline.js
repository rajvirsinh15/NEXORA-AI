"use strict";

/**
 * NEXORA AI
 * RAG Pipeline
 *
 * Complete document-question flow:
 *
 * User Question
 *      ↓
 * Retrieval
 *      ↓
 * Reranking
 *      ↓
 * Evidence
 *      ↓
 * Grounded AI Answer
 *      ↓
 * Answer Validator
 *      ↓
 * Citation Validation
 *      ↓
 * Evidence Gate
 *      ↓
 * Final Safe Response
 *
 * The LLM is NOT trusted automatically.
 * Every generated answer must pass through
 * answerValidator before being accepted.
 */

const {
    retrieveEvidence,
} = require("./ragEngine");

const {
    generateSafeRAGAnswer,
} = require("./ragAnswerGenerator");

const {
    validateAnswer,
    buildSafeResponse,
    DECISIONS,
} = require("../evidence/answerValidator");

// =====================================================
// DEFAULT OPTIONS
// =====================================================

const DEFAULT_OPTIONS = {
    retrieval: {},
    answer: {},
    validation: {},
};

// =====================================================
// VALIDATION
// =====================================================

function validateQuestion(question) {
    if (
        typeof question !== "string" ||
        !question.trim()
    ) {
        throw new Error(
            "RAG question is required."
        );
    }

    return question.trim();
}

function validateUserId(userId) {
    if (
        userId === undefined ||
        userId === null ||
        !String(userId).trim()
    ) {
        throw new Error(
            "RAG userId is required."
        );
    }

    return String(userId);
}

// =====================================================
// OPTIONS
// =====================================================

function normalizeOptions(options = {}) {
    return {
        ...DEFAULT_OPTIONS,
        ...options,

        retrieval:
            options.retrieval || {},

        answer:
            options.answer || {},

        validation:
            options.validation || {},
    };
}

// =====================================================
// PIPELINE STATUS
// =====================================================

function buildPipelineStatus({
    retrieval,
    answer,
    validation,
}) {
    const retrievalSuccess =
        Boolean(
            retrieval?.success
        );

    const evidenceAvailable =
        Boolean(
            retrieval?.grounded &&
            Array.isArray(
                retrieval?.evidence
            ) &&
            retrieval.evidence.length > 0
        );

    const answerSuccess =
        Boolean(
            answer?.success
        );

    const grounded =
        Boolean(
            validation?.grounded
        );

    const citationsValid =
        Boolean(
            validation?.citations?.valid
        );

    const validationAccepted =
        validation?.decision ===
        DECISIONS.ACCEPT;

    const providerError =
        answer?.success === false &&
        Boolean(
            answer?.error
        );

    const validationFailed =
        Boolean(
            validation &&
            validation.decision &&
            validation.decision !==
                DECISIONS.ACCEPT
        );

    return {
        retrieval:
            retrievalSuccess,

        evidence:
            evidenceAvailable,

        answer:
            answerSuccess,

        grounded,

        citations:
            Array.isArray(
                answer?.citations
            ),

        citationsValid,

        validation:
            Boolean(validation),

        validationAccepted,

        validationFailed,

        providerError,

        complete:
            retrievalSuccess &&
            answerSuccess &&
            grounded &&
            citationsValid &&
            validationAccepted,
    };
}

// =====================================================
// BUILD FINAL RESPONSE
// =====================================================

function buildFinalResponse({
    question,
    userId,
    retrieval,
    answer,
    validation = null,
}) {
    const pipeline =
        buildPipelineStatus({
            retrieval,
            answer,
            validation,
        });

    /*
     * If the validator exists but rejected the answer,
     * never expose the original unsupported answer.
     */
    let finalAnswer =
        answer?.answer || "";

    let finalGrounded =
        Boolean(
            answer?.grounded
        );

    let finalCitations =
        Array.isArray(
            answer?.citations
        )
            ? answer.citations
            : [];

    let insufficientEvidence =
        Boolean(
            answer?.insufficientEvidence
        );

    if (
        validation &&
        validation.decision !==
            DECISIONS.ACCEPT
    ) {
        const safeResponse =
            buildSafeResponse(
                validation
            );

        finalAnswer =
            safeResponse.answer;

        finalGrounded =
            false;

        finalCitations =
            Array.isArray(
                safeResponse.citations
            )
                ? safeResponse.citations
                : [];

        insufficientEvidence =
            validation.decision ===
            DECISIONS.INSUFFICIENT;
    }

    return {
        success:
            pipeline.complete,

        question,

        userId,

        answer:
            finalAnswer,

        grounded:
            finalGrounded,

        insufficientEvidence,

        citations:
            finalCitations,

        evidence:
            Array.isArray(
                retrieval?.evidence
            )
                ? retrieval.evidence
                : [],

        retrieval:
            retrieval?.retrieval || {},

        evidenceQuality:
            retrieval?.evidenceQuality ||
            null,

        reranking:
            retrieval?.reranking ||
            null,

        citationValidation:
            validation?.citations ||
            answer?.citationValidation ||
            null,

        validation:
            validation || null,

        model:
            answer?.model ||
            null,

        interactionId:
            answer?.interactionId ||
            null,

        error:
            answer?.error ||
            null,

        pipeline,
    };
}

// =====================================================
// SAFE RETRIEVAL
// =====================================================

async function runSafeRetrieval({
    question,
    userId,
    documents,
    options,
}) {
    try {
        return await retrieveEvidence(
            question,
            userId,
            documents,
            options
        );
    } catch (error) {
        return {
            success: false,

            query:
                question,

            userId,

            grounded: false,

            evidence: [],

            retrieval: {
                vectorCount: 0,
                bm25Count: 0,
                candidateCount: 0,
                rerankedCount: 0,
                finalCount: 0,
            },

            evidenceQuality: {
                score: 0,
                maxScore: 0,
                status: "failed",
                evidenceCount: 0,
            },

            error: {
                code:
                    error.code ||
                    "RAG_RETRIEVAL_ERROR",

                message:
                    error.message ||
                    "RAG retrieval failed.",

                retryable:
                    Boolean(
                        error.retryable
                    ),
            },
        };
    }
}

// =====================================================
// SAFE ANSWER GENERATION
// =====================================================

async function runSafeAnswerGeneration({
    question,
    evidence,
    options,
}) {
    try {
        return await generateSafeRAGAnswer(
            question,
            evidence,
            options
        );
    } catch (error) {
        return {
            success: false,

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
                    "RAG_ANSWER_ERROR",

                message:
                    error.message ||
                    "RAG answer generation failed.",

                retryable:
                    Boolean(
                        error.retryable
                    ),
            },
        };
    }
}

// =====================================================
// SAFE ANSWER VALIDATION
// =====================================================

function runSafeAnswerValidation({
    answer,
    evidence,
    options,
}) {
    try {
        return validateAnswer({
            answer,
            evidence,
            options,
        });
    } catch (error) {
        /*
         * Fail closed.
         *
         * If validation itself fails,
         * the generated answer must NOT
         * be treated as grounded.
         */
        return {
            valid: false,

            grounded: false,

            decision:
                DECISIONS.REJECT,

            reason:
                "ANSWER_VALIDATION_ERROR",

            answer:
                "",

            groundingScore: 0,

            evidence: {
                count:
                    Array.isArray(evidence)
                        ? evidence.length
                        : 0,

                sufficient: false,

                bestScore: 0,
            },

            citations: {
                citationIds: [],
                validCitations: [],
                invalidCitations: [],
                citationCount: 0,
                validCitationCount: 0,
                invalidCitationCount: 0,
                valid: false,
            },

            claims: {
                count: 0,
                supported: 0,
                unsupported: 0,
                unsupportedRatio: 1,
                details: [],
            },

            error: {
                code:
                    error.code ||
                    "ANSWER_VALIDATION_ERROR",

                message:
                    error.message ||
                    "Answer validation failed.",

                retryable: false,
            },
        };
    }
}

// =====================================================
// COMPLETE RAG PIPELINE
// =====================================================

/**
 * Main RAG function.
 *
 * Flow:
 *
 * Question
 *    ↓
 * Retrieval
 *    ↓
 * Evidence
 *    ↓
 * Answer Generation
 *    ↓
 * Answer Validation
 *    ↓
 * Evidence Gate
 *    ↓
 * Final Response
 *
 * @param {Object} params
 * @param {string} params.question
 * @param {string} params.userId
 * @param {Array} params.documents
 * @param {Object} params.options
 */

async function runRAGPipeline({
    question,
    userId,
    documents = [],
    options = {},
}) {
    const normalizedQuestion =
        validateQuestion(
            question
        );

    const normalizedUserId =
        validateUserId(
            userId
        );

    const normalizedOptions =
        normalizeOptions(
            options
        );

    // =================================================
    // STEP 1
    // RETRIEVE EVIDENCE
    // =================================================

    const retrieval =
        await runSafeRetrieval({
            question:
                normalizedQuestion,

            userId:
                normalizedUserId,

            documents,

            options:
                normalizedOptions.retrieval,
        });

    // =================================================
    // STEP 2
    // RETRIEVAL FAILURE
    // =================================================

    if (
        retrieval.success === false
    ) {
        return buildFinalResponse({
            question:
                normalizedQuestion,

            userId:
                normalizedUserId,

            retrieval,

            answer: {
                success: false,

                answer: "",

                grounded: false,

                insufficientEvidence: false,

                citations: [],

                citationValidation: {
                    valid: false,
                    invalidCitationCount: 0,
                },

                error:
                    retrieval.error || {
                        code:
                            "RAG_RETRIEVAL_ERROR",

                        message:
                            "Unable to retrieve evidence.",
                    },
            },

            validation: null,
        });
    }

    // =================================================
    // STEP 3
    // NO SUFFICIENT EVIDENCE
    // =================================================

    if (
        !retrieval.grounded ||
        !Array.isArray(
            retrieval.evidence
        ) ||
        retrieval.evidence.length === 0
    ) {
        /*
         * We don't need the AI provider to invent an answer
         * when there is no evidence.
         *
         * Return a deterministic insufficient-evidence
         * response.
         */

        const validation =
            runSafeAnswerValidation({
                answer: {
                    answer: "",
                    citations: [],
                },

                evidence: [],

                options:
                    normalizedOptions.validation,
            });

        validation.decision =
            DECISIONS.INSUFFICIENT;

        validation.reason =
            "NO_SUFFICIENT_EVIDENCE";

        validation.grounded = false;
        validation.valid = false;

        return buildFinalResponse({
            question:
                normalizedQuestion,

            userId:
                normalizedUserId,

            retrieval,

            answer: {
                success: false,

                answer:
                    "I don't have enough verified information in the available documents to answer that question reliably.",

                grounded: false,

                insufficientEvidence: true,

                citations: [],

                citationValidation: {
                    valid: false,
                    invalidCitationCount: 0,
                },
            },

            validation,
        });
    }

    // =================================================
    // STEP 4
    // GENERATE GROUNDED ANSWER
    // =================================================

    const answer =
        await runSafeAnswerGeneration({
            question:
                normalizedQuestion,

            evidence:
                retrieval.evidence,

            options:
                normalizedOptions.answer,
        });

    // =================================================
    // STEP 5
    // PROVIDER / GENERATION FAILURE
    // =================================================

    if (
        answer.success === false &&
        answer.error
    ) {
        return buildFinalResponse({
            question:
                normalizedQuestion,

            userId:
                normalizedUserId,

            retrieval,

            answer,

            validation: null,
        });
    }

    // =================================================
    // STEP 6
    // VALIDATE GENERATED ANSWER
    // =================================================

    const validation =
        runSafeAnswerValidation({
            answer,

            evidence:
                retrieval.evidence,

            options:
                normalizedOptions.validation,
        });

    // =================================================
    // STEP 7
    // FINAL RESPONSE
    // =================================================

    return buildFinalResponse({
        question:
            normalizedQuestion,

        userId:
            normalizedUserId,

        retrieval,

        answer,

        validation,
    });
}

// =====================================================
// RETRIEVAL ONLY
// =====================================================

async function runRetrievalOnly({
    question,
    userId,
    documents = [],
    options = {},
}) {
    const normalizedQuestion =
        validateQuestion(
            question
        );

    const normalizedUserId =
        validateUserId(
            userId
        );

    const normalizedOptions =
        normalizeOptions(
            options
        );

    return runSafeRetrieval({
        question:
            normalizedQuestion,

        userId:
            normalizedUserId,

        documents,

        options:
            normalizedOptions.retrieval,
    });
}

// =====================================================
// ANSWER FROM EXISTING EVIDENCE
// =====================================================

async function runAnswerOnly({
    question,
    evidence = [],
    options = {},
}) {
    const normalizedQuestion =
        validateQuestion(
            question
        );

    const normalizedOptions =
        normalizeOptions(
            options
        );

    const answer =
        await runSafeAnswerGeneration({
            question:
                normalizedQuestion,

            evidence,

            options:
                normalizedOptions.answer,
        });

    /*
     * Always validate answer-only generation too.
     */
    const validation =
        runSafeAnswerValidation({
            answer,

            evidence,

            options:
                normalizedOptions.validation,
        });

    return {
        ...answer,

        validation,

        grounded:
            validation.decision ===
            DECISIONS.ACCEPT,

        safeResponse:
            buildSafeResponse(
                validation
            ),
    };
}

// =====================================================
// PIPELINE VALIDATION
// =====================================================

function validatePipelineResponse(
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
                "Pipeline response is invalid.",
            ],
        };
    }

    // -------------------------------------------------
    // QUESTION
    // -------------------------------------------------

    if (
        typeof response.question !==
            "string" ||
        !response.question.trim()
    ) {
        errors.push(
            "Question is missing."
        );
    }

    // -------------------------------------------------
    // ANSWER
    // -------------------------------------------------

    if (
        typeof response.answer !==
            "string"
    ) {
        errors.push(
            "Answer must be a string."
        );
    }

    // -------------------------------------------------
    // CITATIONS
    // -------------------------------------------------

    if (
        !Array.isArray(
            response.citations
        )
    ) {
        errors.push(
            "Citations must be an array."
        );
    }

    // -------------------------------------------------
    // GROUNDED ANSWER
    // -------------------------------------------------

    if (
        response.grounded === true &&
        response.citations.length === 0
    ) {
        errors.push(
            "Grounded answers require citations."
        );
    }

    // -------------------------------------------------
    // VALIDATION
    // -------------------------------------------------

    if (
        response.grounded === true &&
        response.validation &&
        response.validation.decision !==
            DECISIONS.ACCEPT
    ) {
        errors.push(
            "Grounded answer must have an ACCEPT validation decision."
        );
    }

    if (
        response.success === true &&
        response.validation &&
        response.validation.decision !==
            DECISIONS.ACCEPT
    ) {
        errors.push(
            "Successful pipeline response requires ACCEPT validation."
        );
    }

    // -------------------------------------------------
    // CITATION VALIDATION
    // -------------------------------------------------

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

    // -------------------------------------------------
    // INSUFFICIENT EVIDENCE
    // -------------------------------------------------

    if (
        response.insufficientEvidence ===
            true &&
        response.grounded === true
    ) {
        errors.push(
            "Response cannot be both grounded and insufficient."
        );
    }

    // -------------------------------------------------
    // VALIDATION DECISION
    // -------------------------------------------------

    if (
        response.validation &&
        response.validation.decision ===
            DECISIONS.REJECT &&
        response.grounded === true
    ) {
        errors.push(
            "Rejected answer cannot be marked grounded."
        );
    }

    // -------------------------------------------------
    // PROVIDER ERROR
    // -------------------------------------------------

    if (
        response.success === false &&
        response.error
    ) {
        /*
         * Provider failures are represented
         * structurally and are not treated as
         * malformed pipeline responses.
         */
        return {
            valid:
                errors.length === 0,

            errors,

            providerError: true,

            validation:
                response.validation ||
                null,

            error:
                response.error,
        };
    }

    return {
        valid:
            errors.length === 0,

        errors,

        providerError: false,

        validation:
            response.validation ||
            null,
    };
}

// =====================================================
// PIPELINE SUMMARY
// =====================================================

function getPipelineSummary(
    response
) {
    return {
        success:
            Boolean(
                response?.success
            ),

        grounded:
            Boolean(
                response?.grounded
            ),

        insufficientEvidence:
            Boolean(
                response?.insufficientEvidence
            ),

        evidenceCount:
            Array.isArray(
                response?.evidence
            )
                ? response.evidence.length
                : 0,

        citationCount:
            Array.isArray(
                response?.citations
            )
                ? response.citations.length
                : 0,

        retrievalSuccess:
            Boolean(
                response?.pipeline
                    ?.retrieval
            ),

        answerSuccess:
            Boolean(
                response?.pipeline
                    ?.answer
            ),

        providerError:
            Boolean(
                response?.pipeline
                    ?.providerError
            ),

        citationsValid:
            Boolean(
                response?.pipeline
                    ?.citationsValid
            ),

        validation:
            Boolean(
                response?.pipeline
                    ?.validation
            ),

        validationAccepted:
            Boolean(
                response?.pipeline
                    ?.validationAccepted
            ),

        validationFailed:
            Boolean(
                response?.pipeline
                    ?.validationFailed
            ),

        groundingScore:
            response?.validation
                ?.groundingScore ||
            0,

        supportedClaims:
            response?.validation
                ?.claims
                ?.supported ||
            0,

        unsupportedClaims:
            response?.validation
                ?.claims
                ?.unsupported ||
            0,

        pipelineComplete:
            Boolean(
                response?.pipeline
                    ?.complete
            ),

        errorCode:
            response?.error?.code ||
            null,
    };
}

// =====================================================
// EXPORTS
// =====================================================

module.exports = {
    DEFAULT_OPTIONS,

    validateQuestion,

    validateUserId,

    normalizeOptions,

    buildPipelineStatus,

    buildFinalResponse,

    runSafeRetrieval,

    runSafeAnswerGeneration,

    runSafeAnswerValidation,

    runRAGPipeline,

    runRetrievalOnly,

    runAnswerOnly,

    validatePipelineResponse,

    getPipelineSummary,
};