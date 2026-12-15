/**
 * NEXORA AI
 * Hybrid Retriever
 *
 * Combines:
 *
 *     Vector Search (Qdrant)
 *            +
 *     BM25 Keyword Search
 *            ↓
 *       Score Fusion
 *            ↓
 *      Hybrid Ranking
 *
 * The default fusion strategy is Reciprocal Rank Fusion (RRF).
 *
 * Important:
 * - Vector retrieval provides semantic similarity.
 * - BM25 provides exact keyword matching.
 * - Both retrieval paths must respect user isolation.
 */

"use strict";

const {
    retrieve,
    normalizeOptions: normalizeVectorOptions,
} = require("./retriever");

const {
    retrieveBM25,
    filterByUser,
} = require("./bm25Retriever");

// =====================================================
// DEFAULT CONFIGURATION
// =====================================================

const DEFAULT_VECTOR_TOP_K = 10;

const DEFAULT_BM25_TOP_K = 10;

const DEFAULT_FINAL_TOP_K = 5;

const DEFAULT_RRF_K = 60;

const DEFAULT_VECTOR_WEIGHT = 0.6;

const DEFAULT_BM25_WEIGHT = 0.4;

// =====================================================
// OPTION NORMALIZATION
// =====================================================

function normalizeOptions(
    options = {}
) {
    const vectorTopK =
        Number(options.vectorTopK) ||
        DEFAULT_VECTOR_TOP_K;

    const bm25TopK =
        Number(options.bm25TopK) ||
        DEFAULT_BM25_TOP_K;

    const finalTopK =
        Number(options.finalTopK) ||
        Number(options.topK) ||
        DEFAULT_FINAL_TOP_K;

    const rrfK =
        Number(options.rrfK) ||
        DEFAULT_RRF_K;

    const vectorWeight =
        Number.isFinite(
            options.vectorWeight
        )
            ? Number(
                  options.vectorWeight
              )
            : DEFAULT_VECTOR_WEIGHT;

    const bm25Weight =
        Number.isFinite(
            options.bm25Weight
        )
            ? Number(
                  options.bm25Weight
              )
            : DEFAULT_BM25_WEIGHT;

    if (vectorTopK < 1) {
        throw new Error(
            "vectorTopK must be at least 1."
        );
    }

    if (bm25TopK < 1) {
        throw new Error(
            "bm25TopK must be at least 1."
        );
    }

    if (finalTopK < 1) {
        throw new Error(
            "finalTopK must be at least 1."
        );
    }

    if (rrfK < 1) {
        throw new Error(
            "rrfK must be at least 1."
        );
    }

    if (
        vectorWeight < 0 ||
        bm25Weight < 0
    ) {
        throw new Error(
            "Retrieval weights cannot be negative."
        );
    }

    if (
        vectorWeight === 0 &&
        bm25Weight === 0
    ) {
        throw new Error(
            "At least one retrieval weight must be greater than zero."
        );
    }

    return {
        ...options,

        vectorTopK,

        bm25TopK,

        finalTopK,

        rrfK,

        vectorWeight,

        bm25Weight,
    };
}

// =====================================================
// RESULT ID
// =====================================================

/**
 * Create a stable identifier for matching
 * vector and BM25 results.
 */
function getResultKey(
    result
) {
    if (!result) {
        return null;
    }

    if (result.id) {
        return String(result.id);
    }

    if (
        result.documentId &&
        result.chunkId
    ) {
        return `${result.documentId}:${result.chunkId}`;
    }

    if (result.chunkId) {
        return String(
            result.chunkId
        );
    }

    return null;
}

// =====================================================
// SCORE NORMALIZATION
// =====================================================

/**
 * Min-max normalize arbitrary scores.
 *
 * BM25 scores and vector similarity scores
 * are not directly comparable.
 *
 * This function converts each retrieval
 * result set to a 0-1 scale.
 */
function normalizeScores(
    results
) {
    if (
        !Array.isArray(results) ||
        results.length === 0
    ) {
        return [];
    }

    const scores =
        results.map(
            (result) =>
                Number(result.score) || 0
        );

    const min =
        Math.min(...scores);

    const max =
        Math.max(...scores);

    if (max === min) {
        return results.map(
            (result) => ({
                ...result,

                normalizedScore:
                    max > 0
                        ? 1
                        : 0,
            })
        );
    }

    return results.map(
        (result) => ({
            ...result,

            normalizedScore:
                (
                    (
                        Number(
                            result.score
                        ) || 0
                    ) -
                    min
                ) /
                (max - min),
        })
    );
}

// =====================================================
// RRF SCORE
// =====================================================

/**
 * Reciprocal Rank Fusion.
 *
 * RRF:
 *
 * score =
 *
 *     weight / (k + rank)
 */
function calculateRRFScore(
    rank,
    weight,
    k = DEFAULT_RRF_K
) {
    if (!rank || rank < 1) {
        return 0;
    }

    return (
        weight /
        (k + rank)
    );
}

// =====================================================
// RESULT MERGING
// =====================================================

/**
 * Merge vector and BM25 result sets.
 */
function mergeResults(
    vectorResults,
    bm25Results,
    options = {}
) {
    const normalizedOptions =
        normalizeOptions(
            options
        );

    const vectorNormalized =
        normalizeScores(
            vectorResults
        );

    const bm25Normalized =
        normalizeScores(
            bm25Results
        );

    const merged =
        new Map();

    // -------------------------------------------------
    // VECTOR RESULTS
    // -------------------------------------------------

    vectorNormalized.forEach(
        (result, index) => {
            const key =
                getResultKey(
                    result
                );

            if (!key) {
                return;
            }

            const rank =
                result.rank ||
                index + 1;

            const rrfScore =
                calculateRRFScore(
                    rank,
                    normalizedOptions.vectorWeight,
                    normalizedOptions.rrfK
                );

            const existing =
                merged.get(key);

            if (existing) {
                existing.vectorScore =
                    result.score;

                existing.vectorNormalizedScore =
                    result.normalizedScore;

                existing.vectorRank =
                    rank;

                existing.rrfScore +=
                    rrfScore;
            } else {
                merged.set(key, {
                    ...result,

                    retrievalSources: [
                        "vector",
                    ],

                    vectorScore:
                        result.score,

                    vectorNormalizedScore:
                        result.normalizedScore,

                    vectorRank:
                        rank,

                    bm25Score:
                        null,

                    bm25NormalizedScore:
                        null,

                    bm25Rank:
                        null,

                    rrfScore,
                });
            }
        }
    );

    // -------------------------------------------------
    // BM25 RESULTS
    // -------------------------------------------------

    bm25Normalized.forEach(
        (result, index) => {
            const key =
                getResultKey(
                    result
                );

            if (!key) {
                return;
            }

            const rank =
                result.rank ||
                index + 1;

            const rrfScore =
                calculateRRFScore(
                    rank,
                    normalizedOptions.bm25Weight,
                    normalizedOptions.rrfK
                );

            const existing =
                merged.get(key);

            if (existing) {
                existing.bm25Score =
                    result.score;

                existing.bm25NormalizedScore =
                    result.normalizedScore;

                existing.bm25Rank =
                    rank;

                existing.rrfScore +=
                    rrfScore;

                if (
                    !existing.retrievalSources.includes(
                        "bm25"
                    )
                ) {
                    existing.retrievalSources.push(
                        "bm25"
                    );
                }

                /*
                 * Prefer the vector result's
                 * content/metadata when both
                 * refer to the same chunk.
                 */
            } else {
                merged.set(key, {
                    ...result,

                    retrievalSources: [
                        "bm25",
                    ],

                    vectorScore:
                        null,

                    vectorNormalizedScore:
                        null,

                    vectorRank:
                        null,

                    bm25Score:
                        result.score,

                    bm25NormalizedScore:
                        result.normalizedScore,

                    bm25Rank:
                        rank,

                    rrfScore,
                });
            }
        }
    );

    return [
        ...merged.values(),
    ]
        .sort(
            (a, b) =>
                b.rrfScore -
                a.rrfScore
        )
        .slice(
            0,
            normalizedOptions.finalTopK
        )
        .map(
            (result, index) => ({
                ...result,

                rank:
                    index + 1,

                hybridScore:
                    result.rrfScore,
            })
        );
}

// =====================================================
// HYBRID RETRIEVAL
// =====================================================

/**
 * Perform hybrid retrieval.
 *
 * vector:
 *   query embedding
 *
 * query:
 *   original text query
 *
 * userId:
 *   mandatory tenant identifier
 *
 * documents:
 *   chunks available to BM25
 */
async function retrieveHybrid(
    vector,
    query,
    userId,
    documents = [],
    options = {}
) {
    if (!vector) {
        throw new Error(
            "Query vector is required."
        );
    }

    if (!query) {
        throw new Error(
            "Query text is required."
        );
    }

    if (!userId) {
        throw new Error(
            "userId is required for hybrid retrieval."
        );
    }

    const normalizedOptions =
        normalizeOptions(
            options
        );

    // -------------------------------------------------
    // VECTOR RETRIEVAL
    // -------------------------------------------------

    const vectorResults =
        await retrieve(
            vector,
            userId,
            {
                ...normalizeVectorOptions(
                    {
                        topK:
                            normalizedOptions.vectorTopK,

                        scoreThreshold:
                            options.scoreThreshold,

                        documentId:
                            options.documentId,
                    }
                ),

                topK:
                    normalizedOptions.vectorTopK,
            }
        );

    // -------------------------------------------------
    // BM25 DOCUMENT FILTERING
    // -------------------------------------------------

    const userDocuments =
        filterByUser(
            documents,
            userId
        );

    const bm25Response =
        retrieveBM25(
            userDocuments,
            query,
            {
                topK:
                    normalizedOptions.bm25TopK,

                k1:
                    options.k1,

                b:
                    options.b,

                scoreThreshold:
                    options.bm25ScoreThreshold,
            }
        );

    const bm25Results =
        bm25Response.results;

    // -------------------------------------------------
    // FUSION
    // -------------------------------------------------

    const results =
        mergeResults(
            vectorResults,
            bm25Results,
            normalizedOptions
        );

    return {
        query,

        userId,

        results,

        retrieval: {
            vector: {
                resultCount:
                    vectorResults.length,

                topK:
                    normalizedOptions.vectorTopK,
            },

            bm25: {
                resultCount:
                    bm25Results.length,

                topK:
                    normalizedOptions.bm25TopK,
            },

            fusion: {
                method:
                    "reciprocal_rank_fusion",

                rrfK:
                    normalizedOptions.rrfK,

                vectorWeight:
                    normalizedOptions.vectorWeight,

                bm25Weight:
                    normalizedOptions.bm25Weight,
            },

            finalResultCount:
                results.length,
        },
    };
}

// =====================================================
// HYBRID RETRIEVAL FROM DOCUMENTS
// =====================================================

/**
 * BM25-only fallback.
 *
 * Useful when no embedding provider is
 * available or when semantic retrieval
 * fails.
 */
function retrieveKeywordOnly(
    query,
    userId,
    documents,
    options = {}
) {
    if (!query) {
        throw new Error(
            "Query text is required."
        );
    }

    if (!userId) {
        throw new Error(
            "userId is required."
        );
    }

    const userDocuments =
        filterByUser(
            documents,
            userId
        );

    const response =
        retrieveBM25(
            userDocuments,
            query,
            {
                topK:
                    options.topK ||
                    DEFAULT_FINAL_TOP_K,

                k1:
                    options.k1,

                b:
                    options.b,

                scoreThreshold:
                    options.scoreThreshold,
            }
        );

    return {
        query,

        userId,

        results:
            response.results,

        retrieval: {
            method:
                "bm25",
        },
    };
}

// =====================================================
// RESULT HELPERS
// =====================================================

/**
 * Return the best hybrid score.
 */
function getBestScore(
    results
) {
    if (
        !Array.isArray(results) ||
        results.length === 0
    ) {
        return 0;
    }

    return Math.max(
        ...results.map(
            (result) =>
                Number(
                    result.hybridScore ??
                        result.rrfScore ??
                        result.score
                ) || 0
        )
    );
}

/**
 * Check whether retrieval returned
 * useful results.
 */
function hasResults(
    results
) {
    return (
        Array.isArray(results) &&
        results.length > 0
    );
}

/**
 * Return whether a result was found by
 * both retrieval methods.
 */
function isHybridMatch(
    result
) {
    return (
        Array.isArray(
            result?.retrievalSources
        ) &&
        result.retrievalSources.includes(
            "vector"
        ) &&
        result.retrievalSources.includes(
            "bm25"
        )
    );
}

/**
 * Build a retrieval summary.
 */
function buildHybridSummary(
    response
) {
    const results =
        response?.results || [];

    return {
        query:
            response?.query || "",

        userId:
            response?.userId || null,

        resultCount:
            results.length,

        bestScore:
            getBestScore(
                results
            ),

        vectorOnly:
            results.filter(
                (result) =>
                    result.retrievalSources?.length ===
                    1 &&
                    result.retrievalSources[0] ===
                        "vector"
            ).length,

        bm25Only:
            results.filter(
                (result) =>
                    result.retrievalSources?.length ===
                    1 &&
                    result.retrievalSources[0] ===
                        "bm25"
            ).length,

        hybridMatches:
            results.filter(
                isHybridMatch
            ).length,
    };
}

// =====================================================
// EXPORTS
// =====================================================

module.exports = {
    DEFAULT_VECTOR_TOP_K,

    DEFAULT_BM25_TOP_K,

    DEFAULT_FINAL_TOP_K,

    DEFAULT_RRF_K,

    DEFAULT_VECTOR_WEIGHT,

    DEFAULT_BM25_WEIGHT,

    normalizeOptions,

    getResultKey,

    normalizeScores,

    calculateRRFScore,

    mergeResults,

    retrieveHybrid,

    retrieveKeywordOnly,

    getBestScore,

    hasResults,

    isHybridMatch,

    buildHybridSummary,
};