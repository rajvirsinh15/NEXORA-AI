/**
 * NEXORA AI
 * RAG Ingestion Pipeline
 *
 * Complete document ingestion flow:
 *
 * File
 *  ↓
 * Extraction
 *  ↓
 * Cleaning
 *  ↓
 * Chunking
 *  ↓
 * Embeddings
 *  ↓
 * Qdrant
 *
 * This module coordinates the individual RAG services.
 */

const {
  extractDocument,
} = require("./documentExtractor");

const {
  cleanDocument,
} = require("./textCleaner");

const {
  chunkDocument,
} = require("./chunker");

const {
  embedChunks,
} = require("./embeddingService");

const {
  ensureCollection,
  upsertChunks,
  deleteDocumentVectors,
} = require("./vectorStore");

/**
 * Default ingestion configuration.
 */
const DEFAULT_OPTIONS = {
  chunkSize: 1000,

  chunkOverlap: 150,

  collection:
    process.env.QDRANT_COLLECTION ||
    "nexora_documents",
};

/**
 * Normalize ingestion options.
 */
function normalizeOptions(options = {}) {
  const chunkSize =
    Number(options.chunkSize) ||
    DEFAULT_OPTIONS.chunkSize;

  const chunkOverlap =
    Number(options.chunkOverlap) ||
    DEFAULT_OPTIONS.chunkOverlap;

  const collection =
    options.collection ||
    DEFAULT_OPTIONS.collection;

  if (chunkSize < 100) {
    throw new Error(
      "chunkSize must be at least 100."
    );
  }

  if (chunkOverlap < 0) {
    throw new Error(
      "chunkOverlap cannot be negative."
    );
  }

  if (chunkOverlap >= chunkSize) {
    throw new Error(
      "chunkOverlap must be smaller than chunkSize."
    );
  }

  return {
    chunkSize,
    chunkOverlap,
    collection,
  };
}

/**
 * Validate ingestion metadata.
 *
 * userId is required because RAG documents
 * must be isolated between users.
 */
function validateMetadata(metadata = {}) {
  if (!metadata.userId) {
    throw new Error(
      "userId is required for document ingestion."
    );
  }

  if (!metadata.documentId) {
    throw new Error(
      "documentId is required for document ingestion."
    );
  }

  return {
    ...metadata,

    userId: String(
      metadata.userId
    ),

    documentId: String(
      metadata.documentId
    ),
  };
}

/**
 * Add ingestion metadata to every chunk.
 */
function attachChunkMetadata(
  chunks,
  metadata
) {
  return chunks.map(
    (chunk) => ({
      ...chunk,

      metadata: {
        ...(chunk.metadata || {}),

        ...metadata,

        documentId:
          metadata.documentId,

        userId:
          metadata.userId,
      },
    })
  );
}

/**
 * Main document ingestion pipeline.
 */
async function ingestDocument(
  filePath,
  metadata = {},
  options = {}
) {
  const normalizedOptions =
    normalizeOptions(options);

  const normalizedMetadata =
    validateMetadata(metadata);

  /*
   * Step 1
   * Extract document text.
   */
  const extracted =
    await extractDocument(
      filePath
    );

  /*
   * Step 2
   * Clean extracted text.
   */
  const cleaned =
    cleanDocument(
      extracted
    );

  if (!cleaned.text) {
    throw new Error(
      "Document contains no extractable text."
    );
  }

  /*
   * Step 3
   * Chunk the document.
   */
  const chunked =
    chunkDocument(
      cleaned,
      {
        chunkSize:
          normalizedOptions.chunkSize,

        chunkOverlap:
          normalizedOptions.chunkOverlap,
      }
    );

  if (
    !chunked.chunks ||
    chunked.chunks.length === 0
  ) {
    throw new Error(
      "Document produced no chunks."
    );
  }

  /*
   * Step 4
   * Attach ownership metadata.
   */
  const chunks =
    attachChunkMetadata(
      chunked.chunks,
      {
        ...normalizedMetadata,

        fileName:
          extracted.metadata?.fileName ||
          null,

        filePath:
          extracted.metadata?.filePath ||
          null,

        extension:
          extracted.metadata?.extension ||
          null,
      }
    );

  /*
   * Step 5
   * Make sure the vector collection exists.
   *
   * We use the configured vector size.
   */
  await ensureCollection(
    normalizedOptions.collection
  );

  /*
   * Step 6
   * Generate embeddings.
   *
   * This is the first stage that calls the
   * configured embedding provider.
   */
  const embeddedChunks =
    await embedChunks(
      chunks
    );

  if (
    embeddedChunks.length === 0
  ) {
    throw new Error(
      "No embeddings were generated."
    );
  }

  /*
   * Step 7
   * Extract vectors from embedded chunks.
   */
  const embeddings =
    embeddedChunks.map(
      (chunk) =>
        chunk.embedding
    );

  /*
   * Step 8
   * Store chunks + embeddings in Qdrant.
   */
  const storageResult =
    await upsertChunks(
      embeddedChunks,
      embeddings,
      normalizedOptions.collection
    );

  /*
   * Step 9
   * Return ingestion summary.
   */
  return {
    success: true,

    document: {
      documentId:
        normalizedMetadata.documentId,

      userId:
        normalizedMetadata.userId,

      fileName:
        extracted.metadata?.fileName ||
        null,

      extension:
        extracted.metadata?.extension ||
        null,
    },

    extraction: {
      characters:
        cleaned.statistics.characters,

      words:
        cleaned.statistics.words,

      paragraphs:
        cleaned.statistics.paragraphs,
    },

    chunks: {
      count:
        chunks.length,

      chunkSize:
        normalizedOptions.chunkSize,

      chunkOverlap:
        normalizedOptions.chunkOverlap,
    },

    embeddings: {
      count:
        embeddedChunks.length,

      dimension:
        embeddings[0]?.length || 0,
    },

    storage: storageResult,

    metadata: {
      collection:
        normalizedOptions.collection,

      provider:
        embeddedChunks[0]
          ?.embeddingMetadata
          ?.provider || null,

      model:
        embeddedChunks[0]
          ?.embeddingMetadata
          ?.model || null,

      ingestedAt:
        new Date().toISOString(),
    },
  };
}

/**
 * Delete all vectors for a document.
 */
async function removeDocument(
  documentId,
  options = {}
) {
  if (!documentId) {
    throw new Error(
      "documentId is required."
    );
  }

  const collection =
    options.collection ||
    DEFAULT_OPTIONS.collection;

  return deleteDocumentVectors(
    String(documentId),
    collection
  );
}

/**
 * Run only the preprocessing portion.
 *
 * This is useful for testing extraction,
 * cleaning and chunking without calling
 * an embedding provider.
 */
async function prepareDocument(
  filePath,
  metadata = {},
  options = {}
) {
  const normalizedOptions =
    normalizeOptions(options);

  const normalizedMetadata =
    validateMetadata(metadata);

  const extracted =
    await extractDocument(
      filePath
    );

  const cleaned =
    cleanDocument(
      extracted
    );

  const chunked =
    chunkDocument(
      cleaned,
      {
        chunkSize:
          normalizedOptions.chunkSize,

        chunkOverlap:
          normalizedOptions.chunkOverlap,
      }
    );

  const chunks =
    attachChunkMetadata(
      chunked.chunks,
      {
        ...normalizedMetadata,

        fileName:
          extracted.metadata?.fileName ||
          null,

        filePath:
          extracted.metadata?.filePath ||
          null,

        extension:
          extracted.metadata?.extension ||
          null,
      }
    );

  return {
    extracted,

    cleaned,

    chunks,

    metadata:
      normalizedMetadata,
  };
}

/**
 * Get ingestion configuration.
 *
 * No external API calls.
 */
function getIngestionConfig(
  options = {}
) {
  const normalizedOptions =
    normalizeOptions(options);

  return {
    collection:
      normalizedOptions.collection,

    chunkSize:
      normalizedOptions.chunkSize,

    chunkOverlap:
      normalizedOptions.chunkOverlap,
  };
}

module.exports = {
  DEFAULT_OPTIONS,

  normalizeOptions,

  validateMetadata,

  attachChunkMetadata,

  ingestDocument,

  prepareDocument,

  removeDocument,

  getIngestionConfig,
};