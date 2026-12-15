/**
 * NEXORA AI
 * RAG Reranker
 *
 * Takes candidate chunks produced by hybrid retrieval
 * and produces a more precise relevance ordering.
 *
 * Pipeline:
 *
 * Vector Search
 *      +
 * BM25
 *      ↓
 * Hybrid Candidates
 *      ↓
 * Reranker
 *      ↓
 * Top Evidence
 *
 * This implementation is deterministic and does not
 * require another LLM/API call.
 */

"use strict";

// =====================================================
// DEFAULT CONFIGURATION
// =====================================================

const DEFAULT_TOP_K = 5;

const DEFAULT_WEIGHTS = {
    hybrid: 0.30,
    tokenOverlap: 0.25,
    queryCoverage: 0.20,
    phraseMatch: 0.10,
    metadataMatch: 0.05,
    vector: 0.05,
    bm25: 0.05,
};

// =====================================================
// TEXT NORMALIZATION
// =====================================================

function normalizeText(text) {
    if (
        text === null ||
        text === undefined
    ) {
        return "";
    }

    return String(text)
        .toLowerCase()
        .normalize("NFKC")
        .replace(
            /[^\p{L}\p{N}\s_-]/gu,
            " "
        )
        .replace(/\s+/g, " ")
        .trim();
}

function tokenize(text) {
    const normalized =
        normalizeText(text);

    if (!normalized) {
        return [];
    }

    return [
        ...new Set(
            normalized
                .split(/\s+/)
                .filter(Boolean)
        ),
    ];
}

// =====================================================
// BASIC SCORING
// =====================================================

/**
 * Calculate token overlap.
 *
 * Example:
 *
 * Query:
 * "NEXORA business analytics"
 *
 * Chunk:
 * "NEXORA is a business analytics platform"
 *
 * Shared tokens:
 * nexora
 * business
 * analytics
 *
 * Score:
 * 3 / 3 = 1
 */
function calculateTokenOverlap(
    queryTokens,
    documentTokens
) {
    if (
        !queryTokens.length ||
        !documentTokens.length
    ) {
        return 0;
    }

    const documentSet =
        new Set(documentTokens);

    const matches =
        queryTokens.filter(
            (token) =>
                documentSet.has(token)
        );

    return (
        matches.length /
        queryTokens.length
    );
}

/**
 * Calculate query coverage.
 *
 * This measures how much of the query
 * is explicitly represented in the chunk.
 */
function calculateQueryCoverage(
    queryTokens,
    documentTokens
) {
    if (
        !queryTokens.length ||
        !documentTokens.length
    ) {
        return 0;
    }

    const documentSet =
        new Set(documentTokens);

    let matched = 0;

    for (
        const token of queryTokens
    ) {
        if (
            documentSet.has(token)
        ) {
            matched++;
        }
    }

    return (
        matched /
        queryTokens.length
    );
}

/**
 * Detect exact phrase match.
 */
function calculatePhraseMatch(
    query,
    content
) {
    const normalizedQuery =
        normalizeText(query);

    const normalizedContent =
        normalizeText(content);

    if (
        !normalizedQuery ||
        !normalizedContent
    ) {
        return 0;
    }

    if (
        normalizedContent.includes(
            normalizedQuery
        )
    ) {
        return 1;
    }

    /*
     * Partial phrase matching.
     *
     * For multi-word queries, check whether
     * consecutive query tokens occur together.
     */
    const queryTokens =
        normalizedQuery.split(/\s+/);

    if (
        queryTokens.length < 2
    ) {
        return 0;
    }

    const contentTokens =
        normalizedContent.split(
            /\s+/
        );

    let matchingPairs = 0;

    for (
        let i = 0;
        i <
        queryTokens.length - 1;
        i++
    ) {
        const pair =
            `${queryTokens[i]} ${queryTokens[i + 1]}`;

        for (
            let j = 0;
            j <
            contentTokens.length - 1;
            j++
        ) {
            const contentPair =
                `${contentTokens[j]} ${contentTokens[j + 1]}`;

            if (
                pair ===
                contentPair
            ) {
                matchingPairs++;
                break;
            }
        }
    }

    return (
        matchingPairs /
        (queryTokens.length - 1)
    );
}

// =====================================================
// METADATA MATCHING
// =====================================================

/**
 * Check whether query tokens occur in
 * useful metadata fields.
 */
function calculateMetadataMatch(
    queryTokens,
    result
) {
    if (
        !queryTokens.length ||
        !result
    ) {
        return 0;
    }

    const metadata =
        result.metadata || {};

    const metadataText = [
        result.documentId,
        result.chunkId,
        metadata.fileName,
        metadata.title,
        metadata.heading,
        metadata.section,
    ]
        .filter(Boolean)
        .join(" ");

    const metadataTokens =
        new Set(
            tokenize(
                metadataText
            )
        );

    if (!metadataTokens.size) {
        return 0;
    }

    const matches =
        queryTokens.filter(
            (token) =>
                metadataTokens.has(
                    token
                )
        );

    return (
        matches.length /
        queryTokens.length
    );
}

// =====================================================
// EXISTING RETRIEVAL SCORE NORMALIZATION
// =====================================================

function normalizeScore(
    value
) {
    const score =
        Number(value);

    if (
        !Number.isFinite(score) ||
        score <= 0
    ) {
        return 0;
    }

    /*
     * Scores from different retrieval systems
     * have different ranges.
     *
     * For the reranker we compress them
     * into a stable 0-1 range.
     */
    return score / (1 + score);
}

// =====================================================
// RERANK SCORE
// =====================================================

function calculateRerankScore(
    query,
    result,
    options = {}
) {
    const weights = {
        ...DEFAULT_WEIGHTS,
        ...(options.weights || {}),
    };

    const queryTokens =
        tokenize(query);

    const content =
        result?.content ||
        result?.text ||
        "";

    const documentTokens =
        tokenize(content);

    const tokenOverlap =
        calculateTokenOverlap(
            queryTokens,
            documentTokens
        );

    const queryCoverage =
        calculateQueryCoverage(
            queryTokens,
            documentTokens
        );

    const phraseMatch =
        calculatePhraseMatch(
            query,
            content
        );

    const metadataMatch =
        calculateMetadataMatch(
            queryTokens,
            result
        );

    const hybridScore =
        normalizeScore(
            result?.hybridScore ??
                result?.rrfScore
        );

    const vectorScore =
        normalizeScore(
            result?.vectorScore
        );

    const bm25Score =
        normalizeScore(
            result?.bm25Score
        );

    const score =
        hybridScore *
            weights.hybrid +
        tokenOverlap *
            weights.tokenOverlap +
        queryCoverage *
            weights.queryCoverage +
        phraseMatch *
            weights.phraseMatch +
        metadataMatch *
            weights.metadataMatch +
        vectorScore *
            weights.vector +
        bm25Score *
            weights.bm25;

    return {
        score,

        signals: {
            tokenOverlap,

            queryCoverage,

            phraseMatch,

            metadataMatch,

            hybridScore,

            vectorScore,

            bm25Score,
        },
    };
}

// =====================================================
// RERANK
// =====================================================

function rerank(
    query,
    results,
    options = {}
) {
    if (
        !query ||
        typeof query !== "string"
    ) {
        throw new Error(
            "Query is required for reranking."
        );
    }

    if (
        !Array.isArray(results)
    ) {
        throw new TypeError(
            "Results must be an array."
        );
    }

    if (
        results.length === 0
    ) {
        return [];
    }

    const topK =
        Number(options.topK) ||
        DEFAULT_TOP_K;

    const scored =
        results.map(
            (result) => {
                const reranked =
                    calculateRerankScore(
                        query,
                        result,
                        options
                    );

                return {
                    ...result,

                    rerankScore:
                        reranked.score,

                    rerankSignals:
                        reranked.signals,

                    originalRank:
                        result.rank ??
                        null,
                };
            }
        );

    return scored
        .sort(
            (a, b) => {
                if (
                    b.rerankScore !==
                    a.rerankScore
                ) {
                    return (
                        b.rerankScore -
                        a.rerankScore
                    );
                }

                /*
                 * Stable tie-break:
                 * prefer hybrid score.
                 */
                return (
                    (
                        Number(
                            b.hybridScore
                        ) || 0
                    ) -
                    (
                        Number(
                            a.hybridScore
                        ) || 0
                    )
                );
            }
        )
        .slice(
            0,
            topK
        )
        .map(
            (result, index) => ({
                ...result,

                rank:
                    index + 1,
            })
        );
}

// =====================================================
// RELEVANCE FILTER
// =====================================================

function filterByRelevance(
    results,
    threshold = 0
) {
    if (
        !Array.isArray(results)
    ) {
        return [];
    }

    const numericThreshold =
        Number(threshold) || 0;

    return results.filter(
        (result) =>
            (
                Number(
                    result.rerankScore
                ) || 0
            ) >=
            numericThreshold
    );
}

// =====================================================
// DEDUPLICATION
// =====================================================

function getResultKey(
    result
) {
    if (
        result?.id !==
        undefined &&
        result?.id !== null
    ) {
        return String(
            result.id
        );
    }

    if (
        result?.documentId &&
        result?.chunkId
    ) {
        return `${result.documentId}:${result.chunkId}`;
    }

    if (
        result?.chunkId
    ) {
        return String(
            result.chunkId
        );
    }

    return null;
}

function deduplicateResults(
    results
) {
    if (
        !Array.isArray(results)
    ) {
        return [];
    }

    const seen =
        new Set();

    const output = [];

    for (
        const result of results
    ) {
        const key =
            getResultKey(
                result
            );

        if (
            key &&
            seen.has(key)
        ) {
            continue;
        }

        if (key) {
            seen.add(key);
        }

        output.push(result);
    }

    return output;
}

// =====================================================
// TOP EVIDENCE
// =====================================================

/**
 * Convert reranked results into the
 * compact evidence candidates that the
 * RAG engine will consume.
 */
function buildTopEvidence(
    results,
    options = {}
) {
    const topK =
        Number(options.topK) ||
        DEFAULT_TOP_K;

    return deduplicateResults(
        results
    )
        .slice(
            0,
            topK
        )
        .map(
            (result, index) => ({
                evidenceRank:
                    index + 1,

                evidenceId:
                    `evidence-${index + 1}`,

                content:
                    result.content ||
                    result.text ||
                    "",

                documentId:
                    result.documentId ||
                    null,

                chunkId:
                    result.chunkId ||
                    result.id ||
                    null,

                chunkIndex:
                    result.chunkIndex ??
                    result.metadata
                        ?.chunkIndex ??
                    null,

                metadata:
                    result.metadata ||
                    {},

                relevanceScore:
                    Number(
                        result.rerankScore
                    ) || 0,

                retrievalSources:
                    result.retrievalSources ||
                    [],

                rerankSignals:
                    result.rerankSignals ||
                    {},
            })
        );
}

// =====================================================
// SUMMARY
// =====================================================

function buildRerankSummary(
    query,
    results
) {
    const items =
        Array.isArray(results)
            ? results
            : [];

    return {
        query,

        candidateCount:
            items.length,

        topResult:
            items.length > 0
                ? {
                      documentId:
                          items[0]
                              .documentId ||
                          null,

                      chunkId:
                          items[0]
                              .chunkId ||
                          items[0]
                              .id ||
                          null,

                      score:
                          Number(
                              items[0]
                                  .rerankScore
                          ) || 0,
                  }
                : null,

        scoreRange:
            items.length > 0
                ? {
                      max:
                          Math.max(
                              ...items.map(
                                  (item) =>
                                      Number(
                                          item.rerankScore
                                      ) || 0
                              )
                          ),

                      min:
                          Math.min(
                              ...items.map(
                                  (item) =>
                                      Number(
                                          item.rerankScore
                                      ) || 0
                              )
                          ),
                  }
                : {
                      max: 0,
                      min: 0,
                  },
    };
}

// =====================================================
// EXPORTS
// =====================================================

module.exports = {
    DEFAULT_TOP_K,

    DEFAULT_WEIGHTS,

    normalizeText,

    tokenize,

    calculateTokenOverlap,

    calculateQueryCoverage,

    calculatePhraseMatch,

    calculateMetadataMatch,

    normalizeScore,

    calculateRerankScore,

    rerank,

    filterByRelevance,

    getResultKey,

    deduplicateResults,

    buildTopEvidence,

    buildRerankSummary,
};