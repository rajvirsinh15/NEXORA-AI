/**
 * NEXORA AI
 * RAG Engine
 *
 * Orchestrates:
 *
 * Query
 *   ↓
 * Query Embedding
 *   ↓
 * Hybrid Retrieval
 *   ↓
 * Reranking
 *   ↓
 * Evidence
 *
 * This version intentionally stops BEFORE LLM generation.
 * That keeps retrieval/evidence independently testable.
 */

"use strict";

const {
    generateEmbedding,
} = require("./embeddingService");

const {
    retrieveHybrid,
} = require("./hybridRetriever");

const {
    rerank,
    buildTopEvidence,
    buildRerankSummary,
} = require("./reranker");

// =====================================================
// DEFAULT CONFIGURATION
// =====================================================

const DEFAULT_OPTIONS = {
    vectorTopK: 10,

    bm25TopK: 10,

    finalTopK: 5,

    rerankTopK: 5,

    vectorWeight: 0.6,

    bm25Weight: 0.4,

    rrfK: 60,

    minimumRerankScore: 0,
};

// =====================================================
// VALIDATION
// =====================================================

function validateQuery(
    query
) {
    if (
        typeof query !== "string" ||
        !query.trim()
    ) {
        throw new Error(
            "RAG query is required."
        );
    }

    return query.trim();
}

function validateUserId(
    userId
) {
    if (
        userId === undefined ||
        userId === null ||
        !String(userId).trim()
    ) {
        throw new Error(
            "userId is required for RAG."
        );
    }

    return String(userId);
}

// =====================================================
// OPTION NORMALIZATION
// =====================================================

function normalizeOptions(
    options = {}
) {
    const normalized = {
        ...DEFAULT_OPTIONS,
        ...options,
    };

    normalized.vectorTopK =
        Number(
            normalized.vectorTopK
        ) ||
        DEFAULT_OPTIONS.vectorTopK;

    normalized.bm25TopK =
        Number(
            normalized.bm25TopK
        ) ||
        DEFAULT_OPTIONS.bm25TopK;

    normalized.finalTopK =
        Number(
            normalized.finalTopK
        ) ||
        DEFAULT_OPTIONS.finalTopK;

    normalized.rerankTopK =
        Number(
            normalized.rerankTopK
        ) ||
        normalized.finalTopK;

    normalized.vectorWeight =
        Number.isFinite(
            Number(
                normalized.vectorWeight
            )
        )
            ? Number(
                  normalized.vectorWeight
              )
            : DEFAULT_OPTIONS.vectorWeight;

    normalized.bm25Weight =
        Number.isFinite(
            Number(
                normalized.bm25Weight
            )
        )
            ? Number(
                  normalized.bm25Weight
              )
            : DEFAULT_OPTIONS.bm25Weight;

    normalized.rrfK =
        Number(
            normalized.rrfK
        ) ||
        DEFAULT_OPTIONS.rrfK;

    normalized.minimumRerankScore =
        Number.isFinite(
            Number(
                normalized.minimumRerankScore
            )
        )
            ? Number(
                  normalized.minimumRerankScore
              )
            : DEFAULT_OPTIONS.minimumRerankScore;

    return normalized;
}

// =====================================================
// EVIDENCE VALIDATION
// =====================================================

function validateEvidence(
    evidence
) {
    if (
        !Array.isArray(evidence)
    ) {
        return false;
    }

    return evidence.some(
        (item) =>
            typeof item.content ===
                "string" &&
            item.content.trim()
                .length > 0
    );
}

// =====================================================
// EVIDENCE QUALITY
// =====================================================

function calculateEvidenceQuality(
    evidence
) {
    if (
        !Array.isArray(evidence) ||
        evidence.length === 0
    ) {
        return {
            score: 0,

            status: "insufficient",

            evidenceCount: 0,
        };
    }

    const scores =
        evidence.map(
            (item) =>
                Number(
                    item.relevanceScore
                ) || 0
        );

    const averageScore =
        scores.reduce(
            (sum, score) =>
                sum + score,
            0
        ) / scores.length;

    const maxScore =
        Math.max(
            ...scores
        );

    let status =
        "moderate";

    if (
        maxScore >= 0.5 ||
        averageScore >= 0.35
    ) {
        status = "strong";
    }

    if (
        maxScore < 0.1
    ) {
        status =
            "insufficient";
    }

    return {
        score:
            Number(
                averageScore.toFixed(4)
            ),

        maxScore:
            Number(
                maxScore.toFixed(4)
            ),

        status,

        evidenceCount:
            evidence.length,
    };
}

// =====================================================
// EVIDENCE IDs
// =====================================================

function assignEvidenceIds(
    evidence
) {
    return evidence.map(
        (item, index) => ({
            ...item,

            evidenceId:
                item.evidenceId ||
                `evidence-${index + 1}`,

            evidenceRank:
                item.evidenceRank ||
                index + 1,
        })
    );
}

// =====================================================
// RETRIEVAL PIPELINE
// =====================================================

/**
 * Run the retrieval portion of RAG.
 *
 * This function:
 *
 * 1. Creates query embedding
 * 2. Runs vector + BM25 retrieval
 * 3. Fuses candidates
 * 4. Reranks candidates
 * 5. Builds evidence
 *
 * It DOES NOT call the AI provider for answer generation.
 */
async function retrieveEvidence(
    query,
    userId,
    documents = [],
    options = {}
) {
    const normalizedQuery =
        validateQuery(
            query
        );

    const normalizedUserId =
        validateUserId(
            userId
        );

    const normalizedOptions =
        normalizeOptions(
            options
        );

    // -------------------------------------------------
    // STEP 1
    // QUERY EMBEDDING
    // -------------------------------------------------

    const queryEmbedding =
        await generateEmbedding(
            normalizedQuery
        );

    if (
        !Array.isArray(
            queryEmbedding
        ) ||
        queryEmbedding.length === 0
    ) {
        throw new Error(
            "Query embedding could not be generated."
        );
    }

    // -------------------------------------------------
    // STEP 2
    // HYBRID RETRIEVAL
    // -------------------------------------------------

    const hybridResponse =
        await retrieveHybrid(
            queryEmbedding,
            normalizedQuery,
            normalizedUserId,
            documents,
            {
                vectorTopK:
                    normalizedOptions.vectorTopK,

                bm25TopK:
                    normalizedOptions.bm25TopK,

                finalTopK:
                    normalizedOptions.finalTopK,

                vectorWeight:
                    normalizedOptions.vectorWeight,

                bm25Weight:
                    normalizedOptions.bm25Weight,

                rrfK:
                    normalizedOptions.rrfK,

                scoreThreshold:
                    options.scoreThreshold,

                bm25ScoreThreshold:
                    options.bm25ScoreThreshold,

                documentId:
                    options.documentId,
            }
        );

    const candidates =
        hybridResponse.results ||
        [];

    // -------------------------------------------------
    // STEP 3
    // RERANK
    // -------------------------------------------------

    const reranked =
        rerank(
            normalizedQuery,
            candidates,
            {
                topK:
                    normalizedOptions.rerankTopK,

                weights:
                    options.rerankWeights,
            }
        );

    // -------------------------------------------------
    // STEP 4
    // RELEVANCE FILTER
    // -------------------------------------------------

    const filtered =
        reranked.filter(
            (result) =>
                (
                    Number(
                        result.rerankScore
                    ) || 0
                ) >=
                normalizedOptions.minimumRerankScore
        );

    // -------------------------------------------------
    // STEP 5
    // BUILD EVIDENCE
    // -------------------------------------------------

    const evidence =
        assignEvidenceIds(
            buildTopEvidence(
                filtered,
                {
                    topK:
                        normalizedOptions.rerankTopK,
                }
            )
        );

    // -------------------------------------------------
    // STEP 6
    // QUALITY
    // -------------------------------------------------

    const evidenceQuality =
        calculateEvidenceQuality(
            evidence
        );

    // -------------------------------------------------
    // FINAL RESULT
    // -------------------------------------------------

    return {
        success: true,

        query:
            normalizedQuery,

        userId:
            normalizedUserId,

        embedding: {
            provider:
                process.env.EMBEDDING_PROVIDER ||
                "openai",

            dimension:
                queryEmbedding.length,
        },

        retrieval: {
            vectorCount:
                hybridResponse
                    .retrieval
                    ?.vector
                    ?.resultCount ||
                0,

            bm25Count:
                hybridResponse
                    .retrieval
                    ?.bm25
                    ?.resultCount ||
                0,

            candidateCount:
                candidates.length,

            rerankedCount:
                reranked.length,

            finalCount:
                evidence.length,
        },

        reranking:
            buildRerankSummary(
                normalizedQuery,
                reranked
            ),

        evidenceQuality,

        grounded:
            validateEvidence(
                evidence
            ),

        evidence,
    };
}

// =====================================================
// SIMPLE RETRIEVAL CHECK
// =====================================================

function hasEvidence(
    response
) {
    return (
        response?.grounded === true &&
        Array.isArray(
            response?.evidence
        ) &&
        response.evidence.length >
            0
    );
}

// =====================================================
// EVIDENCE CONTEXT
// =====================================================

/**
 * Convert evidence into a clean context string
 * for a future LLM prompt.
 *
 * The LLM will receive ONLY this context
 * for document-grounded questions.
 */
function buildEvidenceContext(
    evidence
) {
    if (
        !Array.isArray(evidence)
    ) {
        return "";
    }

    return evidence
        .map(
            (item) =>
                `[${item.evidenceId}]\n${item.content}`
        )
        .join(
            "\n\n"
        );
}

// =====================================================
// CITATION SOURCES
// =====================================================

function buildSources(
    evidence
) {
    if (
        !Array.isArray(evidence)
    ) {
        return [];
    }

    return evidence.map(
        (item) => ({
            evidenceId:
                item.evidenceId,

            documentId:
                item.documentId,

            chunkId:
                item.chunkId,

            chunkIndex:
                item.chunkIndex,

            fileName:
                item.metadata
                    ?.fileName ||
                null,

            relevanceScore:
                item.relevanceScore,

            retrievalSources:
                item.retrievalSources ||
                [],
        })
    );
}

// =====================================================
// RAG RESPONSE VALIDATION
// =====================================================

function validateRAGResponse(
    response
) {
    const errors = [];

    if (
        !response ||
        typeof response !==
            "object"
    ) {
        errors.push(
            "RAG response is invalid."
        );

        return {
            valid: false,
            errors,
        };
    }

    if (
        !response.query
    ) {
        errors.push(
            "Missing query."
        );
    }

    if (
        !response.userId
    ) {
        errors.push(
            "Missing userId."
        );
    }

    if (
        !Array.isArray(
            response.evidence
        )
    ) {
        errors.push(
            "Evidence must be an array."
        );
    }

    return {
        valid:
            errors.length === 0,

        errors,
    };
}

// =====================================================
// EXPORTS
// =====================================================

module.exports = {
    DEFAULT_OPTIONS,

    validateQuery,

    validateUserId,

    normalizeOptions,

    validateEvidence,

    calculateEvidenceQuality,

    assignEvidenceIds,

    retrieveEvidence,

    hasEvidence,

    buildEvidenceContext,

    buildSources,

    validateRAGResponse,
};