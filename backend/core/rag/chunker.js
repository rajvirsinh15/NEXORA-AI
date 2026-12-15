/**
 * NEXORA AI
 * RAG Chunking Layer
 *
 * Converts cleaned document text into meaningful overlapping chunks.
 *
 * Pipeline:
 *
 * Document
 *   ↓
 * Extraction
 *   ↓
 * Cleaning
 *   ↓
 * Chunking  ← this file
 *   ↓
 * Embeddings
 *   ↓
 * Vector Store
 */

const DEFAULT_CHUNK_SIZE = 1000;
const DEFAULT_CHUNK_OVERLAP = 150;
const MIN_CHUNK_SIZE = 100;

/**
 * Normalize chunking options.
 */
function normalizeOptions(options = {}) {
  const chunkSize = Number(options.chunkSize) || DEFAULT_CHUNK_SIZE;
  const chunkOverlap =
    Number(options.chunkOverlap) || DEFAULT_CHUNK_OVERLAP;

  if (chunkSize < MIN_CHUNK_SIZE) {
    throw new Error(
      `chunkSize must be at least ${MIN_CHUNK_SIZE} characters.`
    );
  }

  if (chunkOverlap < 0) {
    throw new Error("chunkOverlap cannot be negative.");
  }

  if (chunkOverlap >= chunkSize) {
    throw new Error(
      "chunkOverlap must be smaller than chunkSize."
    );
  }

  return {
    chunkSize,
    chunkOverlap,
  };
}

/**
 * Split text into paragraphs.
 */
function splitIntoParagraphs(text) {
  return text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
}

/**
 * Split a long paragraph into sentences.
 *
 * This is intentionally lightweight and avoids requiring
 * an NLP library at this stage.
 */
function splitIntoSentences(text) {
  return text
    .match(/[^.!?]+[.!?]+|[^.!?]+$/g)
    ?.map((sentence) => sentence.trim())
    .filter(Boolean) || [];
}

/**
 * Split an oversized text block by words.
 */
function splitByWords(text, maxLength) {
  const words = text.split(/\s+/).filter(Boolean);

  const pieces = [];
  let current = "";

  for (const word of words) {
    const candidate = current
      ? `${current} ${word}`
      : word;

    if (candidate.length <= maxLength) {
      current = candidate;
    } else {
      if (current) {
        pieces.push(current);
      }

      current = word;
    }
  }

  if (current) {
    pieces.push(current);
  }

  return pieces;
}

/**
 * Split an oversized paragraph while trying to preserve sentences.
 */
function splitLargeParagraph(paragraph, chunkSize) {
  if (paragraph.length <= chunkSize) {
    return [paragraph];
  }

  const sentences = splitIntoSentences(paragraph);

  if (!sentences.length) {
    return splitByWords(paragraph, chunkSize);
  }

  const pieces = [];
  let current = "";

  for (const sentence of sentences) {
    const candidate = current
      ? `${current} ${sentence}`
      : sentence;

    if (candidate.length <= chunkSize) {
      current = candidate;
      continue;
    }

    if (current) {
      pieces.push(current);
    }

    if (sentence.length > chunkSize) {
      const wordPieces = splitByWords(sentence, chunkSize);
      pieces.push(...wordPieces);
      current = "";
    } else {
      current = sentence;
    }
  }

  if (current) {
    pieces.push(current);
  }

  return pieces;
}

/**
 * Build semantic-ish blocks from paragraphs.
 */
function buildTextBlocks(text, chunkSize) {
  const paragraphs = splitIntoParagraphs(text);
  const blocks = [];

  for (const paragraph of paragraphs) {
    const pieces = splitLargeParagraph(
      paragraph,
      chunkSize
    );

    blocks.push(...pieces);
  }

  return blocks;
}

/**
 * Create overlapping chunks from text blocks.
 */
function createChunks(text, options = {}) {
  const { chunkSize, chunkOverlap } =
    normalizeOptions(options);

  if (typeof text !== "string") {
    throw new TypeError("Text must be a string.");
  }

  const normalizedText = text.trim();

  if (!normalizedText) {
    return [];
  }

  const blocks = buildTextBlocks(
    normalizedText,
    chunkSize
  );

  const chunks = [];

  let currentChunk = "";

  for (const block of blocks) {
    const candidate = currentChunk
      ? `${currentChunk}\n\n${block}`
      : block;

    if (candidate.length <= chunkSize) {
      currentChunk = candidate;
      continue;
    }

    if (currentChunk) {
      chunks.push(currentChunk.trim());
    }

    /*
     * Preserve an overlap from the previous chunk.
     */
    const previousWords = currentChunk
      ? currentChunk.split(/\s+/)
      : [];

    let overlapText = "";

    if (previousWords.length > 0 && chunkOverlap > 0) {
      const overlapWords = [];

      for (
        let i = previousWords.length - 1;
        i >= 0;
        i--
      ) {
        const candidateOverlap = [
          previousWords[i],
          ...overlapWords,
        ].join(" ");

        if (candidateOverlap.length > chunkOverlap) {
          break;
        }

        overlapWords.unshift(previousWords[i]);
      }

      overlapText = overlapWords.join(" ");
    }

    currentChunk = overlapText
      ? `${overlapText}\n\n${block}`
      : block;

    /*
     * If the new chunk is still too large, split it
     * by words as a final safety mechanism.
     */
    if (currentChunk.length > chunkSize) {
      const pieces = splitByWords(
        currentChunk,
        chunkSize
      );

      if (pieces.length > 1) {
        chunks.push(
          ...pieces.slice(0, -1)
        );

        currentChunk = pieces[pieces.length - 1];
      }
    }
  }

  if (currentChunk.trim()) {
    chunks.push(currentChunk.trim());
  }

  return chunks;
}

/**
 * Add metadata to every chunk.
 */
function createChunkObjects(
  text,
  options = {},
  documentMetadata = {}
) {
  const chunks = createChunks(text, options);

  return chunks.map((content, index) => ({
    id: `chunk-${index + 1}`,

    index,

    content,

    metadata: {
      ...documentMetadata,

      chunkIndex: index,

      chunkNumber: index + 1,

      characterCount: content.length,

      wordCount: content
        .split(/\s+/)
        .filter(Boolean)
        .length,
    },
  }));
}

/**
 * Chunk a complete extracted/cleaned document.
 */
function chunkDocument(document, options = {}) {
  if (!document || typeof document !== "object") {
    throw new TypeError("Document object is required.");
  }

  const chunks = createChunkObjects(
    document.text || "",
    options,
    document.metadata || {}
  );

  return {
    chunks,

    metadata: {
      ...(document.metadata || {}),

      chunkCount: chunks.length,

      chunkSize:
        Number(options.chunkSize) ||
        DEFAULT_CHUNK_SIZE,

      chunkOverlap:
        Number(options.chunkOverlap) ||
        DEFAULT_CHUNK_OVERLAP,
    },
  };
}

/**
 * Get chunk statistics.
 */
function getChunkStatistics(chunks) {
  if (!Array.isArray(chunks)) {
    throw new TypeError("Chunks must be an array.");
  }

  if (chunks.length === 0) {
    return {
      count: 0,
      totalCharacters: 0,
      averageCharacters: 0,
      minCharacters: 0,
      maxCharacters: 0,
    };
  }

  const lengths = chunks.map((chunk) => {
    const content =
      typeof chunk === "string"
        ? chunk
        : chunk.content || "";

    return content.length;
  });

  const totalCharacters = lengths.reduce(
    (sum, length) => sum + length,
    0
  );

  return {
    count: chunks.length,

    totalCharacters,

    averageCharacters:
      Math.round(
        totalCharacters / chunks.length
      ),

    minCharacters: Math.min(...lengths),

    maxCharacters: Math.max(...lengths),
  };
}

module.exports = {
  DEFAULT_CHUNK_SIZE,
  DEFAULT_CHUNK_OVERLAP,
  MIN_CHUNK_SIZE,

  normalizeOptions,

  splitIntoParagraphs,

  splitIntoSentences,

  splitByWords,

  splitLargeParagraph,

  buildTextBlocks,

  createChunks,

  createChunkObjects,

  chunkDocument,

  getChunkStatistics,
};