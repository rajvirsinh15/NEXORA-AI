/**
 * NEXORA AI
 * RAG Retriever
 *
 * Responsible for retrieving relevant document chunks
 * from the vector store.
 *
 * Pipeline:
 *
 * User Question
 *      ↓
 * Query Embedding
 *      ↓
 * Retriever
 *      ↓
 * Qdrant
 *      ↓
 * Relevant Chunks
 */

const {
  searchSimilar,
} = require("./vectorStore");

const DEFAULT_TOP_K = 5;
const DEFAULT_SCORE_THRESHOLD = 0.25;

/**
 * Normalize retriever options.
 */
function normalizeOptions(options = {}) {
  const topK =
    Number(options.topK) ||
    DEFAULT_TOP_K;

  const scoreThreshold =
    options.scoreThreshold !== undefined
      ? Number(options.scoreThreshold)
      : DEFAULT_SCORE_THRESHOLD;

  if (topK < 1) {
    throw new Error(
      "topK must be at least 1."
    );
  }

  if (
    !Number.isFinite(scoreThreshold)
  ) {
    throw new Error(
      "scoreThreshold must be a valid number."
    );
  }

  return {
    topK,
    scoreThreshold,
    collection:
      options.collection,
  };
}

/**
 * Validate user ID.
 *
 * User isolation is mandatory for production retrieval.
 */
function validateUserId(userId) {
  if (
    userId === undefined ||
    userId === null ||
    userId === ""
  ) {
    throw new Error(
      "userId is required for secure retrieval."
    );
  }

  return String(userId);
}

/**
 * Validate query vector.
 */
function validateQueryVector(
  queryVector
) {
  if (!Array.isArray(queryVector)) {
    throw new TypeError(
      "queryVector must be an array."
    );
  }

  if (queryVector.length === 0) {
    throw new Error(
      "queryVector cannot be empty."
    );
  }

  return queryVector;
}

/**
 * Build Qdrant filter for user isolation.
 */
function buildUserFilter(
  userId,
  options = {}
) {
  const normalizedUserId =
    validateUserId(userId);

  const must = [
    {
      key: "metadata.userId",

      match: {
        value: normalizedUserId,
      },
    },
  ];

  /*
   * Optional document restriction.
   */
  if (options.documentId) {
    must.push({
      key: "documentId",

      match: {
        value: String(
          options.documentId
        ),
      },
    });
  }

  /*
   * Optional file restriction.
   */
  if (options.fileName) {
    must.push({
      key: "metadata.fileName",

      match: {
        value: options.fileName,
      },
    });
  }

  return {
    must,
  };
}

/**
 * Convert a raw Qdrant result into
 * a stable NEXORA retrieval result.
 */
function normalizeResult(
  result,
  rank
) {
  return {
    rank,

    id: result.id,

    score:
      Number(result.score) || 0,

    content:
      result.content || "",

    documentId:
      result.documentId || null,

    chunkId:
      result.chunkId || null,

    chunkIndex:
      result.chunkIndex ?? null,

    metadata:
      result.metadata || {},
  };
}

/**
 * Remove duplicate chunks.
 */
function deduplicateResults(
  results
) {
  const seen = new Set();

  return results.filter(
    (result) => {
      const key =
        result.id ||
        `${result.documentId}:${result.chunkId}`;

      if (seen.has(key)) {
        return false;
      }

      seen.add(key);

      return true;
    }
  );
}

/**
 * Retrieve relevant chunks for a user.
 */
async function retrieve(
  queryVector,
  userId,
  options = {}
) {
  validateQueryVector(
    queryVector
  );

  const normalizedUserId =
    validateUserId(userId);

  const normalizedOptions =
    normalizeOptions(options);

  const filter =
    buildUserFilter(
      normalizedUserId,
      normalizedOptions
    );

  const results =
    await searchSimilar(
      queryVector,
      {
        collection:
          normalizedOptions.collection,

        limit:
          normalizedOptions.topK,

        scoreThreshold:
          normalizedOptions.scoreThreshold,

        filter,
      }
    );

  const normalizedResults =
    results.map(
      (result, index) =>
        normalizeResult(
          result,
          index + 1
        )
    );

  return deduplicateResults(
    normalizedResults
  );
}

/**
 * Retrieve without user filtering.
 *
 * INTERNAL TESTING ONLY.
 *
 * Do not use this function from a user-facing API.
 */
async function retrieveInternal(
  queryVector,
  options = {}
) {
  validateQueryVector(
    queryVector
  );

  const normalizedOptions =
    normalizeOptions(options);

  const results =
    await searchSimilar(
      queryVector,
      {
        collection:
          normalizedOptions.collection,

        limit:
          normalizedOptions.topK,

        scoreThreshold:
          normalizedOptions.scoreThreshold,
      }
    );

  return deduplicateResults(
    results.map(
      (result, index) =>
        normalizeResult(
          result,
          index + 1
        )
    )
  );
}

/**
 * Retrieve chunks belonging to one document.
 */
async function retrieveFromDocument(
  queryVector,
  userId,
  documentId,
  options = {}
) {
  if (!documentId) {
    throw new Error(
      "documentId is required."
    );
  }

  return retrieve(
    queryVector,
    userId,
    {
      ...options,

      documentId,
    }
  );
}

/**
 * Determine whether retrieval produced
 * useful evidence.
 */
function hasRelevantResults(
  results,
  minimumScore = DEFAULT_SCORE_THRESHOLD
) {
  if (!Array.isArray(results)) {
    return false;
  }

  return results.some(
    (result) =>
      Number(result.score) >=
      minimumScore
  );
}

/**
 * Get highest retrieval score.
 */
function getBestScore(results) {
  if (
    !Array.isArray(results) ||
    results.length === 0
  ) {
    return 0;
  }

  return Math.max(
    ...results.map(
      (result) =>
        Number(result.score) || 0
    )
  );
}

/**
 * Build retrieval summary.
 */
function buildRetrievalSummary(
  results
) {
  const safeResults =
    Array.isArray(results)
      ? results
      : [];

  return {
    count:
      safeResults.length,

    bestScore:
      getBestScore(
        safeResults
      ),

    documentIds: [
      ...new Set(
        safeResults
          .map(
            (result) =>
              result.documentId
          )
          .filter(Boolean)
      ),
    ],

    chunkIds: [
      ...new Set(
        safeResults
          .map(
            (result) =>
              result.chunkId
          )
          .filter(Boolean)
      ),
    ],
  };
}

/**
 * Prepare retrieved chunks as RAG evidence.
 */
function buildRetrievalEvidence(
  results
) {
  if (!Array.isArray(results)) {
    return [];
  }

  return results.map(
    (result) => ({
      evidenceType:
        "document_chunk",

      evidenceId:
        `retrieval-${result.rank}`,

      content:
        result.content,

      relevanceScore:
        result.score,

      source: {
        documentId:
          result.documentId,

        chunkId:
          result.chunkId,

        chunkIndex:
          result.chunkIndex,

        fileName:
          result.metadata
            ?.fileName || null,
      },

      metadata:
        result.metadata || {},
    })
  );
}

module.exports = {
  DEFAULT_TOP_K,

  DEFAULT_SCORE_THRESHOLD,

  normalizeOptions,

  validateUserId,

  validateQueryVector,

  buildUserFilter,

  normalizeResult,

  deduplicateResults,

  retrieve,

  retrieveInternal,

  retrieveFromDocument,

  hasRelevantResults,

  getBestScore,

  buildRetrievalSummary,

  buildRetrievalEvidence,
};