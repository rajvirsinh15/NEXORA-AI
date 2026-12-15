/**
 * NEXORA AI
 * Vector Store Layer
 *
 * Qdrant-backed storage for RAG document chunks.
 *
 * Architecture:
 *
 * Document chunks
 *      ↓
 * Embeddings
 *      ↓
 * Vector Store
 *      ↓
 * Similarity Search
 *      ↓
 * Retriever
 */

const crypto = require("crypto");

const DEFAULT_COLLECTION =
  process.env.QDRANT_COLLECTION ||
  "nexora_documents_openai_v1";

const DEFAULT_URL =
  process.env.QDRANT_URL ||
  "http://localhost:6333";

const DEFAULT_VECTOR_SIZE = Number(
  process.env.QDRANT_VECTOR_SIZE || 3072
);

const DEFAULT_DISTANCE =
  process.env.QDRANT_DISTANCE || "Cosine";

/**
 * Lazy-load Qdrant client.
 */
function getQdrantClient() {
  let QdrantClient;

  try {
    ({ QdrantClient } = require(
      "@qdrant/js-client-rest"
    ));
  } catch (error) {
    throw new Error(
      "Qdrant client is not installed. Run: npm install @qdrant/js-client-rest"
    );
  }

  const url =
    process.env.QDRANT_URL ||
    DEFAULT_URL;

  const apiKey =
    process.env.QDRANT_API_KEY;

  const options = {
    url,
  };

  if (apiKey) {
    options.apiKey = apiKey;
  }

  return new QdrantClient(options);
}

/**
 * Get vector store configuration.
 *
 * No network request is made.
 */
function getVectorStoreConfig() {
  return {
    provider: "qdrant",

    url:
      process.env.QDRANT_URL ||
      DEFAULT_URL,

    collection:
      process.env.QDRANT_COLLECTION ||
      DEFAULT_COLLECTION,

    vectorSize: Number(
      process.env.QDRANT_VECTOR_SIZE ||
      DEFAULT_VECTOR_SIZE
    ),

    distance:
      process.env.QDRANT_DISTANCE ||
      DEFAULT_DISTANCE,

    configured: true,
  };
}

/**
 * Validate vector.
 */
function validateVector(vector) {
  if (!Array.isArray(vector)) {
    throw new TypeError(
      "Vector must be an array."
    );
  }

  if (vector.length === 0) {
    throw new Error(
      "Vector cannot be empty."
    );
  }

  const valid = vector.every(
    (value) =>
      typeof value === "number" &&
      Number.isFinite(value)
  );

  if (!valid) {
    throw new Error(
      "Vector contains invalid values."
    );
  }

  return vector;
}

/**
 * Validate collection name.
 */
function validateCollectionName(
  collectionName
) {
  const collection =
    collectionName ||
    DEFAULT_COLLECTION;

  if (
    typeof collection !== "string" ||
    !collection.trim()
  ) {
    throw new Error(
      "Collection name is required."
    );
  }

  return collection.trim();
}

/**
 * Create deterministic Qdrant point ID.
 */
function createPointId(
  documentId,
  chunkId
) {
  const source =
    `${documentId || "document"}:${chunkId || crypto.randomUUID()}`;

  const hash =
    crypto
      .createHash("sha256")
      .update(source)
      .digest("hex");

  return [
    hash.substring(0, 8),
    hash.substring(8, 12),
    "4" + hash.substring(13, 16),
    (
      (
        parseInt(
          hash.substring(16, 18),
          16
        ) &
        0x3f
      ) |
      0x80
    )
      .toString(16)
      .padStart(2, "0") +
      hash.substring(18, 20),
    hash.substring(20, 32),
  ].join("-");
}

/**
 * Create Qdrant collection if it does not exist.
 */
async function ensureCollection(
  collectionName,
  vectorSize
) {
  const client =
    getQdrantClient();

  const collection =
    validateCollectionName(
      collectionName
    );

  const size =
    Number(vectorSize) ||
    DEFAULT_VECTOR_SIZE;

  const collections =
    await client.getCollections();

  const exists =
    collections.collections?.some(
      (item) =>
        item.name === collection
    );

  if (exists) {
    return {
      created: false,
      collection,
    };
  }

  await client.createCollection(
    collection,
    {
      vectors: {
        size,
        distance:
          DEFAULT_DISTANCE,
      },
    }
  );

  return {
    created: true,
    collection,
  };
}

/**
 * Check whether collection exists.
 */
async function collectionExists(
  collectionName
) {
  const client =
    getQdrantClient();

  const collection =
    validateCollectionName(
      collectionName
    );

  const collections =
    await client.getCollections();

  return Boolean(
    collections.collections?.some(
      (item) =>
        item.name === collection
    )
  );
}

/**
 * Delete collection.
 */
async function deleteCollection(
  collectionName
) {
  const client =
    getQdrantClient();

  const collection =
    validateCollectionName(
      collectionName
    );

  const exists =
    await collectionExists(
      collection
    );

  if (!exists) {
    return {
      deleted: false,
      collection,
    };
  }

  await client.deleteCollection(
    collection
  );

  return {
    deleted: true,
    collection,
  };
}

/**
 * Convert chunk + embedding into Qdrant point.
 */
function chunkToPoint(
  chunk,
  embedding
) {
  if (!chunk || typeof chunk !== "object") {
    throw new TypeError(
      "Chunk must be an object."
    );
  }

  const vector =
    validateVector(embedding);

  const metadata =
    chunk.metadata || {};

  const documentId =
    metadata.documentId ||
    metadata.document_id ||
    chunk.documentId ||
    "unknown-document";

  const chunkId =
    chunk.id ||
    metadata.chunkId ||
    metadata.chunk_id;

  const pointId =
    chunk.pointId ||
    createPointId(
      documentId,
      chunkId
    );

  return {
    id: pointId,

    vector,

    payload: {
      documentId,

      chunkId:
        chunkId || null,

      content:
        chunk.content || "",

      metadata,

      chunkIndex:
        chunk.index ??
        metadata.chunkIndex ??
        null,

      chunkNumber:
        metadata.chunkNumber ??
        null,

      characterCount:
        metadata.characterCount ??
        null,

      wordCount:
        metadata.wordCount ??
        null,
    },
  };
}

/**
 * Upsert one vector.
 */
async function upsertPoint(
  point,
  collectionName
) {
  const client =
    getQdrantClient();

  const collection =
    validateCollectionName(
      collectionName
    );

  if (!point) {
    throw new Error(
      "Point is required."
    );
  }

  await client.upsert(
    collection,
    {
      wait: true,

      points: [point],
    }
  );

  return {
    success: true,

    collection,

    pointId: point.id,
  };
}

/**
 * Upsert multiple chunk embeddings.
 */
async function upsertChunks(
  chunks,
  embeddings,
  collectionName
) {
  if (!Array.isArray(chunks)) {
    throw new TypeError(
      "chunks must be an array."
    );
  }

  if (!Array.isArray(embeddings)) {
    throw new TypeError(
      "embeddings must be an array."
    );
  }

  if (
    chunks.length !==
    embeddings.length
  ) {
    throw new Error(
      "chunks and embeddings must have the same length."
    );
  }

  const client =
    getQdrantClient();

  const collection =
    validateCollectionName(
      collectionName
    );

  const points =
    chunks.map(
      (chunk, index) =>
        chunkToPoint(
          chunk,
          embeddings[index]
        )
    );

  if (points.length === 0) {
    return {
      success: true,
      collection,
      count: 0,
      pointIds: [],
    };
  }

  await client.upsert(
    collection,
    {
      wait: true,
      points,
    }
  );

  return {
    success: true,

    collection,

    count: points.length,

    pointIds:
      points.map(
        (point) => point.id
      ),
  };
}

/**
 * Search vectors by similarity.
 *
 * Uses the current Qdrant JS client query API.
 */
async function searchSimilar(
  queryVector,
  options = {}
) {
  const vector =
    validateVector(queryVector);

  const client =
    getQdrantClient();

  const collection =
    validateCollectionName(
      options.collection
    );

  const limit =
    Number(options.limit) || 5;

  const scoreThreshold =
    options.scoreThreshold !== undefined
      ? Number(options.scoreThreshold)
      : undefined;

  const filter =
    options.filter || undefined;

  const queryOptions = {
    query: vector,

    limit,

    with_payload: true,

    with_vector: false,
  };

  if (filter) {
    queryOptions.filter =
      filter;
  }

  if (
    Number.isFinite(
      scoreThreshold
    )
  ) {
    queryOptions.score_threshold =
      scoreThreshold;
  }

  const response =
    await client.query(
      collection,
      queryOptions
    );

  const results =
    Array.isArray(response)
      ? response
      : response?.points || [];

  return results.map(
    (result) => ({
      id: result.id,

      score: result.score,

      content:
        result.payload?.content ||
        "",

      documentId:
        result.payload?.documentId ||
        null,

      chunkId:
        result.payload?.chunkId ||
        null,

      metadata:
        result.payload?.metadata ||
        {},

      chunkIndex:
        result.payload?.chunkIndex ??
        null,
    })
  );
}

/**
 * Delete all vectors belonging to a document.
 */
async function deleteDocumentVectors(
  documentId,
  collectionName
) {
  if (!documentId) {
    throw new Error(
      "documentId is required."
    );
  }

  const client =
    getQdrantClient();

  const collection =
    validateCollectionName(
      collectionName
    );

  await client.delete(
    collection,
    {
      wait: true,

      filter: {
        must: [
          {
            key: "documentId",

            match: {
              value: documentId,
            },
          },
        ],
      },
    }
  );

  return {
    success: true,

    collection,

    documentId,
  };
}

/**
 * Get collection information.
 */
async function getCollectionInfo(
  collectionName
) {
  const client =
    getQdrantClient();

  const collection =
    validateCollectionName(
      collectionName
    );

  return client.getCollection(
    collection
  );
}

/**
 * Qdrant health check.
 */
async function healthCheck() {
  try {
    const client =
      getQdrantClient();

    const collections =
      await client.getCollections();

    return {
      healthy: true,

      provider: "qdrant",

      collectionCount:
        collections.collections?.length ||
        0,
    };
  } catch (error) {
    return {
      healthy: false,

      provider: "qdrant",

      error: error.message,
    };
  }
}

module.exports = {
  getQdrantClient,

  getVectorStoreConfig,

  validateVector,

  validateCollectionName,

  createPointId,

  ensureCollection,

  collectionExists,

  deleteCollection,

  chunkToPoint,

  upsertPoint,

  upsertChunks,

  searchSimilar,

  deleteDocumentVectors,

  getCollectionInfo,

  healthCheck,
};