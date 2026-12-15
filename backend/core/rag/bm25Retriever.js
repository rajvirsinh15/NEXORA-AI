/**
 * NEXORA AI
 * BM25 Retriever
 *
 * Keyword-based retrieval for RAG.
 *
 * Why BM25?
 * ----------
 * Vector search is good at semantic similarity.
 * BM25 is good at exact/keyword matching.
 *
 * Hybrid RAG will eventually combine:
 *
 *      Vector Search
 *           +
 *        BM25 Search
 *           ↓
 *      Candidate Fusion
 *           ↓
 *         Reranker
 *
 * This module intentionally has no external dependencies.
 */

"use strict";

// =====================================================
// DEFAULT CONFIGURATION
// =====================================================

const DEFAULT_K1 = 1.5;

const DEFAULT_B = 0.75;

const DEFAULT_TOP_K = 5;

const DEFAULT_SCORE_THRESHOLD = 0;

// Common English stop words.
// We remove these because they usually carry
// little retrieval value.
const DEFAULT_STOP_WORDS = new Set([
    "a",
    "an",
    "and",
    "are",
    "as",
    "at",
    "be",
    "by",
    "for",
    "from",
    "has",
    "have",
    "how",
    "i",
    "in",
    "is",
    "it",
    "its",
    "of",
    "on",
    "or",
    "that",
    "the",
    "this",
    "to",
    "was",
    "what",
    "when",
    "where",
    "which",
    "who",
    "why",
    "with",
]);

// =====================================================
// TEXT NORMALIZATION
// =====================================================

/**
 * Normalize text before tokenization.
 */
function normalizeText(text) {
    if (text === null || text === undefined) {
        return "";
    }

    return String(text)
        .toLowerCase()
        .normalize("NFKC")
        .replace(/[^\p{L}\p{N}\s_-]/gu, " ")
        .replace(/\s+/g, " ")
        .trim();
}

/**
 * Tokenize text.
 *
 * Example:
 *
 * "NEXORA AI analyzes data!"
 *
 * becomes:
 *
 * ["nexora", "ai", "analyzes", "data"]
 */
function tokenize(
    text,
    options = {}
) {
    const normalized = normalizeText(text);

    if (!normalized) {
        return [];
    }

    const stopWords =
        options.stopWords ||
        DEFAULT_STOP_WORDS;

    const tokens = normalized
        .split(/\s+/)
        .map((token) => token.trim())
        .filter(Boolean)
        .filter(
            (token) =>
                !stopWords.has(token)
        );

    return tokens;
}

/**
 * Return unique tokens.
 */
function uniqueTokens(tokens) {
    return [
        ...new Set(tokens),
    ];
}

// =====================================================
// DOCUMENT NORMALIZATION
// =====================================================

/**
 * Extract searchable content from a chunk.
 */
function getDocumentText(document) {
    if (!document) {
        return "";
    }

    if (
        typeof document === "string"
    ) {
        return document;
    }

    return (
        document.content ||
        document.text ||
        document.pageContent ||
        ""
    );
}

/**
 * Normalize a chunk/document into a
 * predictable internal structure.
 */
function normalizeDocument(
    document,
    index = 0
) {
    const content =
        getDocumentText(document);

    return {
        id:
            document?.id ??
            document?.chunkId ??
            `document-${index + 1}`,

        content,

        documentId:
            document?.documentId ??
            document?.metadata?.documentId ??
            null,

        chunkId:
            document?.chunkId ??
            document?.id ??
            `chunk-${index + 1}`,

        chunkIndex:
            document?.chunkIndex ??
            document?.metadata?.chunkIndex ??
            index,

        metadata:
            document?.metadata ||
            {},

        original:
            document,
    };
}

// =====================================================
// TERM FREQUENCY
// =====================================================

/**
 * Build a term-frequency map.
 *
 * Example:
 *
 * ["ai", "data", "ai"]
 *
 * becomes:
 *
 * {
 *   ai: 2,
 *   data: 1
 * }
 */
function buildTermFrequency(
    tokens
) {
    const frequencies =
        new Map();

    for (const token of tokens) {
        frequencies.set(
            token,
            (frequencies.get(token) || 0) + 1
        );
    }

    return frequencies;
}

// =====================================================
// BM25 INDEX
// =====================================================

/**
 * Create a BM25 index from documents.
 *
 * The index contains:
 *
 * - tokenized documents
 * - term frequencies
 * - document frequencies
 * - document lengths
 * - average document length
 */
function buildIndex(
    documents,
    options = {}
) {
    if (!Array.isArray(documents)) {
        throw new TypeError(
            "documents must be an array."
        );
    }

    const stopWords =
        options.stopWords ||
        DEFAULT_STOP_WORDS;

    const normalizedDocuments =
        documents.map(
            (document, index) =>
                normalizeDocument(
                    document,
                    index
                )
        );

    const indexedDocuments =
        [];

    const documentFrequency =
        new Map();

    let totalLength = 0;

    for (
        const document of normalizedDocuments
    ) {
        const tokens =
            tokenize(
                document.content,
                {
                    stopWords,
                }
            );

        const termFrequency =
            buildTermFrequency(
                tokens
            );

        const uniqueTerms =
            uniqueTokens(tokens);

        for (
            const term of uniqueTerms
        ) {
            documentFrequency.set(
                term,
                (
                    documentFrequency.get(
                        term
                    ) || 0
                ) + 1
            );
        }

        const indexedDocument = {
            ...document,

            tokens,

            termFrequency,

            length: tokens.length,
        };

        indexedDocuments.push(
            indexedDocument
        );

        totalLength +=
            tokens.length;
    }

    const documentCount =
        indexedDocuments.length;

    const averageDocumentLength =
        documentCount > 0
            ? totalLength /
              documentCount
            : 0;

    return {
        documents:
            indexedDocuments,

        documentFrequency,

        documentCount,

        averageDocumentLength,

        totalLength,

        stopWords,
    };
}

// =====================================================
// IDF
// =====================================================

/**
 * Calculate BM25 inverse document frequency.
 *
 * BM25 IDF:
 *
 * log(
 *   1 +
 *   (N - df + 0.5) /
 *   (df + 0.5)
 * )
 */
function calculateIDF(
    term,
    index
) {
    const N =
        index.documentCount;

    const df =
        index.documentFrequency.get(
            term
        ) || 0;

    if (N === 0) {
        return 0;
    }

    return Math.log(
        1 +
            (
                N -
                df +
                0.5
            ) /
                (
                    df +
                    0.5
                )
    );
}

// =====================================================
// BM25 SCORE
// =====================================================

/**
 * Calculate BM25 score for one document.
 *
 * Formula:
 *
 * score =
 * Σ IDF(qi) *
 *
 *       TF * (k1 + 1)
 * --------------------------------
 * TF + k1 * (1 - b + b * dl/avgdl)
 */
function calculateBM25Score(
    queryTokens,
    document,
    index,
    options = {}
) {
    const k1 =
        Number.isFinite(
            options.k1
        )
            ? options.k1
            : DEFAULT_K1;

    const b =
        Number.isFinite(
            options.b
        )
            ? options.b
            : DEFAULT_B;

    if (
        !queryTokens.length ||
        !document.length ||
        !index.averageDocumentLength
    ) {
        return 0;
    }

    let score = 0;

    for (
        const term of queryTokens
    ) {
        const termFrequency =
            document.termFrequency.get(
                term
            ) || 0;

        if (
            termFrequency === 0
        ) {
            continue;
        }

        const idf =
            calculateIDF(
                term,
                index
            );

        const denominator =
            termFrequency +
            k1 *
                (
                    1 -
                    b +
                    b *
                        (
                            document.length /
                            index.averageDocumentLength
                        )
                );

        const termScore =
            idf *
            (
                (
                    termFrequency *
                    (
                        k1 +
                        1
                    )
                ) /
                denominator
            );

        score += termScore;
    }

    return score;
}

// =====================================================
// QUERY
// =====================================================

/**
 * Search an already-built BM25 index.
 */
function searchIndex(
    index,
    query,
    options = {}
) {
    if (!index) {
        throw new Error(
            "BM25 index is required."
        );
    }

    const queryTokens =
        tokenize(
            query,
            {
                stopWords:
                    index.stopWords,
            }
        );

    const topK =
        Number(options.topK) ||
        DEFAULT_TOP_K;

    const scoreThreshold =
        Number.isFinite(
            options.scoreThreshold
        )
            ? options.scoreThreshold
            : DEFAULT_SCORE_THRESHOLD;

    if (
        queryTokens.length === 0
    ) {
        return [];
    }

    const results =
        index.documents
            .map((document) => {
                const score =
                    calculateBM25Score(
                        queryTokens,
                        document,
                        index,
                        options
                    );

                return {
                    id:
                        document.id,

                    score,

                    content:
                        document.content,

                    documentId:
                        document.documentId,

                    chunkId:
                        document.chunkId,

                    chunkIndex:
                        document.chunkIndex,

                    metadata:
                        document.metadata,

                    matchedTerms:
                        queryTokens.filter(
                            (term) =>
                                document.termFrequency.has(
                                    term
                                )
                        ),

                    original:
                        document.original,
                };
            })
            .filter(
                (result) =>
                    result.score >=
                    scoreThreshold
            )
            .sort(
                (a, b) =>
                    b.score -
                    a.score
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

    return results;
}

// =====================================================
// ONE-SHOT RETRIEVAL
// =====================================================

/**
 * Build an index and search immediately.
 *
 * Useful for small document collections
 * and testing.
 */
function retrieveBM25(
    documents,
    query,
    options = {}
) {
    const index =
        buildIndex(
            documents,
            options
        );

    const results =
        searchIndex(
            index,
            query,
            options
        );

    return {
        query,

        queryTokens:
            tokenize(
                query,
                {
                    stopWords:
                        index.stopWords,
                }
            ),

        results,

        index: {
            documentCount:
                index.documentCount,

            averageDocumentLength:
                index.averageDocumentLength,

            totalLength:
                index.totalLength,
        },
    };
}

// =====================================================
// USER FILTER
// =====================================================

/**
 * Filter documents by userId before
 * building/searching the BM25 index.
 *
 * This is important because BM25 is an
 * in-memory search layer and must obey the
 * same tenant boundary as Qdrant.
 */
function filterByUser(
    documents,
    userId
) {
    if (!userId) {
        throw new Error(
            "userId is required."
        );
    }

    return documents.filter(
        (document) => {
            const metadata =
                document?.metadata ||
                {};

            return (
                metadata.userId ===
                    userId ||
                document.userId ===
                    userId
            );
        }
    );
}

// =====================================================
// DOCUMENT FILTER
// =====================================================

/**
 * Filter chunks belonging to one document.
 */
function filterByDocument(
    documents,
    documentId
) {
    if (!documentId) {
        throw new Error(
            "documentId is required."
        );
    }

    return documents.filter(
        (document) => {
            const metadata =
                document?.metadata ||
                {};

            return (
                document.documentId ===
                    documentId ||
                document.chunkDocumentId ===
                    documentId ||
                metadata.documentId ===
                    documentId
            );
        }
    );
}

// =====================================================
// RESULT HELPERS
// =====================================================

/**
 * Return best BM25 score.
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
                Number(result.score) ||
                0
        )
    );
}

/**
 * Check whether useful results exist.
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
 * Build a compact retrieval summary.
 */
function buildRetrievalSummary(
    query,
    results
) {
    return {
        query,

        resultCount:
            Array.isArray(results)
                ? results.length
                : 0,

        bestScore:
            getBestScore(
                results
            ),

        documents:
            [
                ...new Set(
                    (
                        results || []
                    )
                        .map(
                            (result) =>
                                result.documentId
                        )
                        .filter(Boolean)
                ),
            ],

        chunks:
            [
                ...new Set(
                    (
                        results || []
                    )
                        .map(
                            (result) =>
                                result.chunkId
                        )
                        .filter(Boolean)
                ),
            ],
    };
}

// =====================================================
// VALIDATION
// =====================================================

/**
 * Validate BM25 options.
 */
function validateOptions(
    options = {}
) {
    const k1 =
        Number.isFinite(
            options.k1
        )
            ? options.k1
            : DEFAULT_K1;

    const b =
        Number.isFinite(
            options.b
        )
            ? options.b
            : DEFAULT_B;

    if (k1 < 0) {
        throw new Error(
            "BM25 k1 cannot be negative."
        );
    }

    if (
        b < 0 ||
        b > 1
    ) {
        throw new Error(
            "BM25 b must be between 0 and 1."
        );
    }

    return {
        ...options,

        k1,

        b,
    };
}

// =====================================================
// EXPORTS
// =====================================================

module.exports = {
    DEFAULT_K1,

    DEFAULT_B,

    DEFAULT_TOP_K,

    DEFAULT_SCORE_THRESHOLD,

    DEFAULT_STOP_WORDS,

    normalizeText,

    tokenize,

    uniqueTokens,

    getDocumentText,

    normalizeDocument,

    buildTermFrequency,

    buildIndex,

    calculateIDF,

    calculateBM25Score,

    searchIndex,

    retrieveBM25,

    filterByUser,

    filterByDocument,

    getBestScore,

    hasResults,

    buildRetrievalSummary,

    validateOptions,
};