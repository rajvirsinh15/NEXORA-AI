/**
 * NEXORA AI
 * Text Cleaning Layer
 *
 * Cleans extracted document text before:
 *   extraction → cleaning → chunking → embeddings → retrieval
 */

function normalizeLineEndings(text) {
  return text
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n");
}

function removeNullCharacters(text) {
  return text.replace(/\u0000/g, "");
}

function normalizeWhitespace(text) {
  return text
    .replace(/[ \t]+/g, " ")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/[ \t]+\n/g, "\n");
}

function normalizeBlankLines(text) {
  return text.replace(/\n{3,}/g, "\n\n");
}

function normalizeUnicode(text) {
  return text.normalize("NFKC");
}

/**
 * Fix common PDF extraction problems.
 *
 * Example:
 *   "employ-\nment"
 * becomes:
 *   "employment"
 */
function fixBrokenWords(text) {
  return text.replace(/(\w)-\n(\w)/g, "$1$2");
}

/**
 * Convert lines containing only whitespace into empty lines.
 */
function cleanEmptyLines(text) {
  return text
    .split("\n")
    .map((line) => line.trim())
    .join("\n");
}

/**
 * Remove excessive punctuation noise.
 *
 * This intentionally does NOT aggressively remove punctuation
 * because punctuation can be important for meaning and retrieval.
 */
function cleanPunctuationNoise(text) {
  return text
    .replace(/[ \t]{2,}/g, " ")
    .replace(/([.!?,:;])\1{2,}/g, "$1");
}

/**
 * Main text cleaning function.
 */
function cleanText(text) {
  if (typeof text !== "string") {
    throw new TypeError("Text must be a string.");
  }

  let cleaned = text;

  cleaned = normalizeLineEndings(cleaned);
  cleaned = removeNullCharacters(cleaned);
  cleaned = normalizeUnicode(cleaned);
  cleaned = fixBrokenWords(cleaned);
  cleaned = cleanEmptyLines(cleaned);
  cleaned = normalizeWhitespace(cleaned);
  cleaned = cleanPunctuationNoise(cleaned);
  cleaned = normalizeBlankLines(cleaned);

  return cleaned.trim();
}

/**
 * Create basic text statistics.
 */
function getTextStatistics(text) {
  const cleaned = cleanText(text);

  const words = cleaned
    .split(/\s+/)
    .filter(Boolean);

  const lines = cleaned
    .split("\n")
    .filter((line) => line.trim());

  const paragraphs = cleaned
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);

  return {
    characters: cleaned.length,
    words: words.length,
    lines: lines.length,
    paragraphs: paragraphs.length,
  };
}

/**
 * Clean extracted document result while preserving metadata.
 */
function cleanDocument(document) {
  if (!document || typeof document !== "object") {
    throw new TypeError("Document object is required.");
  }

  const cleanedText = cleanText(document.text || "");

  return {
    text: cleanedText,

    metadata: {
      ...(document.metadata || {}),

      characterCount: cleanedText.length,
      cleanedAt: new Date().toISOString(),
    },

    statistics: getTextStatistics(cleanedText),
  };
}

/**
 * Check whether meaningful text exists.
 */
function hasMeaningfulText(text, minimumCharacters = 20) {
  if (typeof text !== "string") {
    return false;
  }

  const cleaned = cleanText(text);

  return cleaned.length >= minimumCharacters;
}

module.exports = {
  cleanText,
  cleanDocument,
  getTextStatistics,
  hasMeaningfulText,
  normalizeLineEndings,
  removeNullCharacters,
  normalizeWhitespace,
  normalizeBlankLines,
  normalizeUnicode,
  fixBrokenWords,
  cleanEmptyLines,
  cleanPunctuationNoise,
};