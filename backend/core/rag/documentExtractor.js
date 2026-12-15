const fs = require("fs");
const path = require("path");

/**
 * NEXORA AI
 * Document Extraction Layer
 *
 * Converts supported document files into plain text
 * that can later be cleaned, chunked, embedded, and retrieved.
 */

const SUPPORTED_EXTENSIONS = [".txt", ".docx", ".pdf"];

/**
 * Validate document path.
 */
function validateFilePath(filePath) {
  if (!filePath) {
    throw new Error("Document file path is required.");
  }

  const resolvedPath = path.resolve(filePath);

  if (!fs.existsSync(resolvedPath)) {
    throw new Error(`Document not found: ${resolvedPath}`);
  }

  const stats = fs.statSync(resolvedPath);

  if (!stats.isFile()) {
    throw new Error(`Path is not a file: ${resolvedPath}`);
  }

  return resolvedPath;
}

/**
 * Get file extension.
 */
function getExtension(filePath) {
  return path.extname(filePath).toLowerCase();
}

/**
 * Check whether a file type is supported.
 */
function isSupportedDocument(filePath) {
  const extension = getExtension(filePath);

  return SUPPORTED_EXTENSIONS.includes(extension);
}

/**
 * Read TXT document.
 */
async function extractTextFromTxt(filePath) {
  return fs.promises.readFile(filePath, "utf8");
}

/**
 * Read DOCX document.
 *
 * Uses mammoth because DOCX is a structured ZIP/XML format
 * and we want clean readable text instead of raw XML.
 */
async function extractTextFromDocx(filePath) {
  let mammoth;

  try {
    mammoth = require("mammoth");
  } catch (error) {
    throw new Error(
      "DOCX extraction requires the 'mammoth' package. Install it with: npm install mammoth"
    );
  }

  const result = await mammoth.extractRawText({
    path: filePath,
  });

  return result.value || "";
}

/**
 * Read PDF document.
 *
 * Uses pdf-parse.
 */
async function extractTextFromPdf(filePath) {
  let pdfParse;

  try {
    pdfParse = require("pdf-parse");
  } catch (error) {
    throw new Error(
      "PDF extraction requires the 'pdf-parse' package. Install it with: npm install pdf-parse"
    );
  }

  const buffer = await fs.promises.readFile(filePath);
  const result = await pdfParse(buffer);

  return result.text || "";
}

/**
 * Clean basic extraction artifacts.
 *
 * This is intentionally lightweight.
 * Advanced cleaning will be handled by textCleaner.js.
 */
function normalizeExtractedText(text) {
  if (typeof text !== "string") {
    return "";
  }

  return text
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/\u0000/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Extract text from a document.
 */
async function extractDocument(filePath) {
  const resolvedPath = validateFilePath(filePath);
  const extension = getExtension(resolvedPath);

  if (!isSupportedDocument(resolvedPath)) {
    throw new Error(
      `Unsupported document type: ${extension}. Supported types: ${SUPPORTED_EXTENSIONS.join(
        ", "
      )}`
    );
  }

  let text = "";

  switch (extension) {
    case ".txt":
      text = await extractTextFromTxt(resolvedPath);
      break;

    case ".docx":
      text = await extractTextFromDocx(resolvedPath);
      break;

    case ".pdf":
      text = await extractTextFromPdf(resolvedPath);
      break;

    default:
      throw new Error(`No extractor available for ${extension}`);
  }

  const normalizedText = normalizeExtractedText(text);

  return {
    text: normalizedText,

    metadata: {
      fileName: path.basename(resolvedPath),
      filePath: resolvedPath,
      extension,
      size: fs.statSync(resolvedPath).size,
      characterCount: normalizedText.length,
      extractedAt: new Date().toISOString(),
    },
  };
}

/**
 * Convenience helpers.
 */
async function extractText(filePath) {
  const result = await extractDocument(filePath);

  return result.text;
}

function getSupportedExtensions() {
  return [...SUPPORTED_EXTENSIONS];
}

module.exports = {
  extractDocument,
  extractText,
  extractTextFromTxt,
  extractTextFromDocx,
  extractTextFromPdf,
  normalizeExtractedText,
  isSupportedDocument,
  getSupportedExtensions,
};