/**
 * NEXORA AI
 * Embedding Service
 *
 * Converts text into numerical vectors for semantic retrieval.
 *
 * Local embeddings use Transformers.js and all-MiniLM-L6-v2 (384 dimensions).
 * Text generation remains independent and can continue using Groq.
 */

const PROVIDERS = {
  LOCAL: "local",
};

const DEFAULT_LOCAL_MODEL = "Xenova/all-MiniLM-L6-v2";
let extractorPromise;

/**
 * Embeddings are generated locally; no embedding API key is required.
 */
function getEmbeddingProvider() {
  return (process.env.EMBEDDING_PROVIDER || PROVIDERS.LOCAL).toLowerCase();
}

function getEmbeddingModel(provider = getEmbeddingProvider()) {
  if (provider === PROVIDERS.LOCAL) {
    return process.env.LOCAL_EMBEDDING_MODEL || DEFAULT_LOCAL_MODEL;
  }

  throw new Error(`Unsupported embedding provider: ${provider}`);
}

function validateInput(text) {
  if (typeof text !== "string") {
    throw new TypeError("Embedding input must be a string.");
  }

  const normalized = text.trim();
  if (!normalized) {
    throw new Error("Embedding input cannot be empty.");
  }

  return normalized;
}

function validateVector(vector) {
  if (!Array.isArray(vector) || vector.length === 0) {
    throw new Error("Embedding provider returned an invalid or empty vector.");
  }

  if (!vector.every((value) => typeof value === "number" && Number.isFinite(value))) {
    throw new Error("Embedding vector contains invalid values.");
  }

  return vector;
}

function getVectorDimension(vector) {
  return validateVector(vector).length;
}

function normalizeVector(vector) {
  validateVector(vector);

  const magnitude = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
  if (magnitude === 0) return vector.map(() => 0);

  return vector.map((value) => value / magnitude);
}

function cosineSimilarity(vectorA, vectorB) {
  validateVector(vectorA);
  validateVector(vectorB);

  if (vectorA.length !== vectorB.length) {
    throw new Error("Vectors must have the same dimension.");
  }

  let dotProduct = 0;
  let magnitudeA = 0;
  let magnitudeB = 0;

  for (let i = 0; i < vectorA.length; i++) {
    dotProduct += vectorA[i] * vectorB[i];
    magnitudeA += vectorA[i] * vectorA[i];
    magnitudeB += vectorB[i] * vectorB[i];
  }

  if (magnitudeA === 0 || magnitudeB === 0) return 0;

  return dotProduct / (Math.sqrt(magnitudeA) * Math.sqrt(magnitudeB));
}

/**
 * Lazily load the local sentence-embedding model once per Node process.
 * The first run may download the model files from the model repository.
 */
async function getLocalExtractor() {
  if (!extractorPromise) {
    extractorPromise = (async () => {
      let pipeline;

      try {
        ({ pipeline } = require("@xenova/transformers"));
      } catch (error) {
        throw new Error(
          "Local embeddings require '@xenova/transformers'. Install it in the backend with: npm install @xenova/transformers@2.17.2"
        );
      }

      return pipeline("feature-extraction", getEmbeddingModel(PROVIDERS.LOCAL));
    })().catch((error) => {
      // Allow a later retry if model loading/download fails.
      extractorPromise = undefined;
      throw error;
    });
  }

  return extractorPromise;
}

async function generateLocalEmbedding(text) {
  const input = validateInput(text);
  const extractor = await getLocalExtractor();

  const output = await extractor(input, {
    pooling: "mean",
    normalize: true,
  });

  // Transformers.js v2 returns a Tensor with tolist(); data is a fallback.
  let vector;
  if (output && typeof output.tolist === "function") {
    const values = output.tolist();
    vector = Array.isArray(values[0]) ? values[0] : values;
  } else if (output && output.data) {
    vector = Array.from(output.data);
  }

  const validated = validateVector(vector);
  const expectedDimension = Number(process.env.QDRANT_VECTOR_SIZE || 384);

  if (validated.length !== expectedDimension) {
    throw new Error(
      `Embedding dimension mismatch: model returned ${validated.length}, but QDRANT_VECTOR_SIZE is ${expectedDimension}. Use a matching model/collection configuration.`
    );
  }

  return validated;
}

async function generateEmbedding(text) {
  const provider = getEmbeddingProvider();

  switch (provider) {
    case PROVIDERS.LOCAL:
      return generateLocalEmbedding(text);
    default:
      throw new Error(`Unsupported embedding provider: ${provider}`);
  }
}

async function generateEmbeddings(texts) {
  if (!Array.isArray(texts)) {
    throw new TypeError("texts must be an array.");
  }

  const embeddings = [];
  for (const text of texts) {
    embeddings.push(await generateEmbedding(text));
  }
  return embeddings;
}

function createEmbeddingRecord(text, vector, metadata = {}) {
  const validatedVector = validateVector(vector);

  return {
    text,
    vector: validatedVector,
    dimension: validatedVector.length,
    metadata: {
      ...metadata,
      embeddingProvider: getEmbeddingProvider(),
      embeddingModel: getEmbeddingModel(),
      embeddedAt: new Date().toISOString(),
    },
  };
}

async function embedChunks(chunks) {
  if (!Array.isArray(chunks)) {
    throw new TypeError("chunks must be an array.");
  }

  const records = [];

  for (const chunk of chunks) {
    if (!chunk || typeof chunk !== "object") continue;

    const content = typeof chunk.content === "string" ? chunk.content.trim() : "";
    if (!content) continue;

    const vector = await generateEmbedding(content);

    records.push({
      ...chunk,
      embedding: vector,
      embeddingMetadata: {
        provider: getEmbeddingProvider(),
        model: getEmbeddingModel(),
        dimension: vector.length,
        embeddedAt: new Date().toISOString(),
      },
    });
  }

  return records;
}

function getEmbeddingConfig() {
  const provider = getEmbeddingProvider();
  return {
    provider,
    model: getEmbeddingModel(provider),
    dimension: Number(process.env.QDRANT_VECTOR_SIZE || 384),
  };
}

/**
 * Local embedding setup needs no API key. Model files are loaded on first use.
 */
function isEmbeddingConfigured() {
  return getEmbeddingProvider() === PROVIDERS.LOCAL;
}

module.exports = {
  PROVIDERS,
  getEmbeddingProvider,
  getEmbeddingModel,
  getEmbeddingConfig,
  isEmbeddingConfigured,
  validateInput,
  validateVector,
  getVectorDimension,
  normalizeVector,
  cosineSimilarity,
  generateEmbedding,
  generateLocalEmbedding,
  generateEmbeddings,
  createEmbeddingRecord,
  embedChunks,
};
