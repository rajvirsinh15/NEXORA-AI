"use strict";

/**
 * NEXORA AI - Answer Validator
 *
 * Purpose:
 * Validate an AI-generated answer against retrieved evidence
 * before the answer is returned to the user.
 *
 * Responsibilities:
 * 1. Validate citations
 * 2. Detect unsupported claims
 * 3. Check evidence sufficiency
 * 4. Detect missing citations
 * 5. Calculate grounding score
 * 6. Decide ACCEPT / INSUFFICIENT / REJECT
 *
 * Important:
 * This module does NOT use an LLM.
 * It is deterministic by design.
 */

const DECISIONS = Object.freeze({
  ACCEPT: "ACCEPT",
  INSUFFICIENT: "INSUFFICIENT",
  REJECT: "REJECT",
});

const DEFAULT_OPTIONS = Object.freeze({
  minimumEvidenceScore: 0.20,
  minimumGroundingScore: 0.55,
  strongGroundingScore: 0.75,
  requireCitations: true,
  allowCitationlessShortAnswers: true,
  shortAnswerMaxLength: 180,
  minimumEvidenceForAcceptance: 1,
  maxUnsupportedRatio: 0.35,
});

const STOP_WORDS = new Set([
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
  "were",
  "with",
  "what",
  "which",
  "who",
  "how",
  "why",
  "does",
  "do",
  "did",
  "can",
  "may",
  "will",
]);

/* -------------------------------------------------------------------------- */
/* Basic helpers                                                              */
/* -------------------------------------------------------------------------- */

function normalizeText(value) {
  if (value === null || value === undefined) {
    return "";
  }

  return String(value)
    .replace(/\s+/g, " ")
    .trim();
}

function tokenize(value) {
  const text = normalizeText(value).toLowerCase();

  if (!text) {
    return [];
  }

  return text
    .replace(/[^\p{L}\p{N}%.-]+/gu, " ")
    .split(/\s+/)
    .map((token) => token.trim())
    .filter(Boolean)
    .filter((token) => !STOP_WORDS.has(token));
}

function unique(values) {
  return [...new Set(values)];
}

function clamp(value, min = 0, max = 1) {
  const number = Number(value);

  if (!Number.isFinite(number)) {
    return min;
  }

  return Math.max(min, Math.min(max, number));
}

/* -------------------------------------------------------------------------- */
/* Answer normalization                                                       */
/* -------------------------------------------------------------------------- */

function normalizeAnswer(answer) {
  if (typeof answer === "string") {
    return {
      text: normalizeText(answer),
      citations: [],
      structured: false,
    };
  }

  if (!answer || typeof answer !== "object") {
    return {
      text: "",
      citations: [],
      structured: false,
    };
  }

  return {
    text: normalizeText(
      answer.answer ||
        answer.text ||
        answer.response ||
        answer.content ||
        ""
    ),
    citations: Array.isArray(answer.citations)
      ? answer.citations
      : [],
    structured: true,
    raw: answer,
  };
}

/* -------------------------------------------------------------------------- */
/* Evidence normalization                                                     */
/* -------------------------------------------------------------------------- */

function normalizeEvidenceItem(item, index = 0) {
  if (!item || typeof item !== "object") {
    return {
      evidenceId: `evidence-${index + 1}`,
      content: "",
      score: 0,
      valid: false,
    };
  }

  return {
    evidenceId:
      item.evidenceId ||
      item.id ||
      item.chunkId ||
      `evidence-${index + 1}`,

    content: normalizeText(
      item.content ||
        item.text ||
        item.pageContent ||
        ""
    ),

    score: clamp(
      item.rerankScore ??
        item.score ??
        item.relevanceScore ??
        0
    ),

    documentId: item.documentId || null,
    chunkId: item.chunkId || null,
    metadata: item.metadata || {},
    retrievalSources: Array.isArray(item.retrievalSources)
      ? item.retrievalSources
      : [],
  };
}

function normalizeEvidence(evidence = []) {
  if (!Array.isArray(evidence)) {
    return [];
  }

  return evidence.map(normalizeEvidenceItem);
}

/* -------------------------------------------------------------------------- */
/* Citation handling                                                          */
/* -------------------------------------------------------------------------- */

function extractCitationIds(answer) {
  const normalized = normalizeAnswer(answer);

  const ids = [];

  if (Array.isArray(normalized.citations)) {
    for (const citation of normalized.citations) {
      if (typeof citation === "string") {
        ids.push(citation);
        continue;
      }

      if (citation && typeof citation === "object") {
        const id =
          citation.evidenceId ||
          citation.id ||
          citation.sourceId ||
          citation.chunkId;

        if (id) {
          ids.push(String(id));
        }
      }
    }
  }

  /*
   * Also detect explicit citation markers in answer text.
   *
   * Examples:
   * [evidence-1]
   * [evidence-2]
   */
  const matches = normalized.text.match(
    /\[(evidence[-_][\w-]+|source[-_][\w-]+|chunk[-_][\w-]+)\]/gi
  );

  if (matches) {
    for (const match of matches) {
      const cleaned = match.slice(1, -1);
      ids.push(cleaned);
    }
  }

  return unique(ids);
}

function buildEvidenceMap(evidence) {
  const map = new Map();

  for (const item of evidence) {
    if (!item.evidenceId) {
      continue;
    }

    map.set(String(item.evidenceId), item);
  }

  return map;
}

function validateCitations(answer, evidence) {
  const citationIds = extractCitationIds(answer);
  const evidenceMap = buildEvidenceMap(evidence);

  const validCitations = [];
  const invalidCitations = [];

  for (const citationId of citationIds) {
    if (evidenceMap.has(citationId)) {
      validCitations.push(citationId);
    } else {
      invalidCitations.push(citationId);
    }
  }

  return {
    citationIds,
    validCitations,
    invalidCitations,
    citationCount: citationIds.length,
    validCitationCount: validCitations.length,
    invalidCitationCount: invalidCitations.length,
    valid: invalidCitations.length === 0,
  };
}

/* -------------------------------------------------------------------------- */
/* Evidence matching                                                          */
/* -------------------------------------------------------------------------- */

function calculateTokenOverlap(answerText, evidenceText) {
  const answerTokens = unique(tokenize(answerText));
  const evidenceTokens = new Set(tokenize(evidenceText));

  if (answerTokens.length === 0 || evidenceTokens.size === 0) {
    return 0;
  }

  let matched = 0;

  for (const token of answerTokens) {
    if (evidenceTokens.has(token)) {
      matched += 1;
    }
  }

  return matched / answerTokens.length;
}

function calculatePhraseMatch(answerText, evidenceText) {
  const answer = normalizeText(answerText).toLowerCase();
  const evidence = normalizeText(evidenceText).toLowerCase();

  if (!answer || !evidence) {
    return 0;
  }

  if (evidence.includes(answer)) {
    return 1;
  }

  const answerTokens = tokenize(answer);

  if (answerTokens.length < 3) {
    return 0;
  }

  /*
   * Check meaningful 3-token phrases.
   */
  let matches = 0;
  let total = 0;

  for (let i = 0; i <= answerTokens.length - 3; i += 1) {
    const phrase = answerTokens.slice(i, i + 3).join(" ");

    if (!phrase) {
      continue;
    }

    total += 1;

    if (evidence.includes(phrase)) {
      matches += 1;
    }
  }

  return total === 0 ? 0 : matches / total;
}

function calculateEvidenceSupport(answerText, evidenceItem) {
  if (!evidenceItem || !evidenceItem.content) {
    return 0;
  }

  const tokenOverlap = calculateTokenOverlap(
    answerText,
    evidenceItem.content
  );

  const phraseMatch = calculatePhraseMatch(
    answerText,
    evidenceItem.content
  );

  const evidenceScore = clamp(evidenceItem.score);

  return clamp(
    tokenOverlap * 0.50 +
      phraseMatch * 0.25 +
      evidenceScore * 0.25
  );
}

/* -------------------------------------------------------------------------- */
/* Sentence analysis                                                          */
/* -------------------------------------------------------------------------- */

function splitSentences(text) {
  const normalized = normalizeText(text);

  if (!normalized) {
    return [];
  }

  return normalized
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

function isFactualSentence(sentence) {
  const text = normalizeText(sentence).toLowerCase();

  if (!text) {
    return false;
  }

  /*
   * Questions and conversational fragments are not treated
   * as factual claims.
   */
  if (text.endsWith("?")) {
    return false;
  }

  const conversationalStarts = [
    "i think",
    "i believe",
    "in my opinion",
    "based on the question",
    "sure",
    "yes",
    "no",
    "here is",
    "here's",
  ];

  if (
    conversationalStarts.some((prefix) =>
      text.startsWith(prefix)
    )
  ) {
    return false;
  }

  return true;
}

function analyzeClaims(answerText, evidence) {
  const sentences = splitSentences(answerText);
  const factualSentences = sentences.filter(isFactualSentence);

  const claims = factualSentences.map((sentence, index) => {
    let bestSupport = 0;
    let bestEvidence = null;

    for (const item of evidence) {
      const support = calculateEvidenceSupport(
        sentence,
        item
      );

      if (support > bestSupport) {
        bestSupport = support;
        bestEvidence = item;
      }
    }

    return {
      claimId: `claim-${index + 1}`,
      text: sentence,
      supported: bestSupport >= 0.35,
      supportScore: Number(bestSupport.toFixed(4)),
      evidenceId: bestEvidence
        ? bestEvidence.evidenceId
        : null,
    };
  });

  const supportedClaims = claims.filter(
    (claim) => claim.supported
  );

  const unsupportedClaims = claims.filter(
    (claim) => !claim.supported
  );

  const unsupportedRatio =
    claims.length === 0
      ? 0
      : unsupportedClaims.length / claims.length;

  return {
    claims,
    claimCount: claims.length,
    supportedClaims,
    unsupportedClaims,
    supportedClaimCount: supportedClaims.length,
    unsupportedClaimCount: unsupportedClaims.length,
    unsupportedRatio,
  };
}

/* -------------------------------------------------------------------------- */
/* Grounding score                                                            */
/* -------------------------------------------------------------------------- */

function calculateGroundingScore({
  citationValidation,
  claimAnalysis,
  evidence,
}) {
  const evidenceCount = evidence.length;

  if (evidenceCount === 0) {
    return 0;
  }

  const citationScore =
    citationValidation.citationCount === 0
      ? 0
      : citationValidation.validCitationCount /
        citationValidation.citationCount;

  const claimScore =
    claimAnalysis.claimCount === 0
      ? 1
      : claimAnalysis.supportedClaimCount /
        claimAnalysis.claimCount;

  const averageEvidenceScore =
    evidence.reduce(
      (sum, item) => sum + clamp(item.score),
      0
    ) / evidence.length;

  const groundingScore = clamp(
    citationScore * 0.30 +
      claimScore * 0.45 +
      averageEvidenceScore * 0.25
  );

  return Number(groundingScore.toFixed(4));
}

/* -------------------------------------------------------------------------- */
/* Evidence sufficiency                                                       */
/* -------------------------------------------------------------------------- */

function checkEvidenceSufficiency(
  evidence,
  options = DEFAULT_OPTIONS
) {
  const validEvidence = evidence.filter(
    (item) => item.content
  );

  if (
    validEvidence.length <
    options.minimumEvidenceForAcceptance
  ) {
    return {
      sufficient: false,
      reason: "NO_SUFFICIENT_EVIDENCE",
      evidenceCount: validEvidence.length,
    };
  }

  const bestScore = Math.max(
    ...validEvidence.map((item) =>
      clamp(item.score)
    )
  );

  if (bestScore < options.minimumEvidenceScore) {
    return {
      sufficient: false,
      reason: "WEAK_EVIDENCE",
      evidenceCount: validEvidence.length,
      bestEvidenceScore: bestScore,
    };
  }

  return {
    sufficient: true,
    reason: "SUFFICIENT_EVIDENCE",
    evidenceCount: validEvidence.length,
    bestEvidenceScore: bestScore,
  };
}

/* -------------------------------------------------------------------------- */
/* Citation requirement                                                       */
/* -------------------------------------------------------------------------- */

function checkCitationRequirement(
  answer,
  citationValidation,
  options = DEFAULT_OPTIONS
) {
  const normalized = normalizeAnswer(answer);

  if (!options.requireCitations) {
    return {
      required: false,
      satisfied: true,
      reason: "CITATIONS_NOT_REQUIRED",
    };
  }

  if (
    options.allowCitationlessShortAnswers &&
    normalized.text.length <=
      options.shortAnswerMaxLength
  ) {
    /*
     * We still validate any citations that exist.
     * We simply don't reject a very short answer solely
     * because it contains no citation.
     */
    return {
      required: false,
      satisfied: true,
      reason: "SHORT_ANSWER_CITATION_OPTIONAL",
    };
  }

  if (citationValidation.citationCount === 0) {
    return {
      required: true,
      satisfied: false,
      reason: "MISSING_CITATIONS",
    };
  }

  if (citationValidation.invalidCitationCount > 0) {
    return {
      required: true,
      satisfied: false,
      reason: "INVALID_CITATIONS",
    };
  }

  return {
    required: true,
    satisfied: true,
    reason: "CITATIONS_VALID",
  };
}

/* -------------------------------------------------------------------------- */
/* Decision engine                                                            */
/* -------------------------------------------------------------------------- */

function makeDecision({
  answer,
  evidence,
  citationValidation,
  claimAnalysis,
  groundingScore,
  evidenceSufficiency,
  citationRequirement,
  options,
}) {
  const normalized = normalizeAnswer(answer);

  if (!normalized.text) {
    return {
      decision: DECISIONS.REJECT,
      reason: "EMPTY_ANSWER",
    };
  }

  if (!evidenceSufficiency.sufficient) {
    return {
      decision: DECISIONS.INSUFFICIENT,
      reason: evidenceSufficiency.reason,
    };
  }

  if (
    citationValidation.invalidCitationCount > 0
  ) {
    return {
      decision: DECISIONS.REJECT,
      reason: "INVALID_CITATIONS",
    };
  }

  if (!citationRequirement.satisfied) {
    return {
      decision: DECISIONS.REJECT,
      reason: citationRequirement.reason,
    };
  }

  if (
    claimAnalysis.unsupportedRatio >
    options.maxUnsupportedRatio
  ) {
    return {
      decision: DECISIONS.REJECT,
      reason: "UNSUPPORTED_CLAIMS",
    };
  }

  if (
    groundingScore <
    options.minimumGroundingScore
  ) {
    return {
      decision: DECISIONS.INSUFFICIENT,
      reason: "LOW_GROUNDING_SCORE",
    };
  }

  return {
    decision: DECISIONS.ACCEPT,
    reason:
      groundingScore >= options.strongGroundingScore
        ? "STRONGLY_GROUNDED"
        : "GROUNDED",
  };
}

/* -------------------------------------------------------------------------- */
/* Main validator                                                             */
/* -------------------------------------------------------------------------- */

function validateAnswer({
  answer,
  evidence = [],
  options = {},
} = {}) {
  const normalizedOptions = {
    ...DEFAULT_OPTIONS,
    ...options,
  };

  const normalizedAnswer = normalizeAnswer(answer);
  const normalizedEvidence = normalizeEvidence(
    evidence
  );

  const citationValidation = validateCitations(
    normalizedAnswer,
    normalizedEvidence
  );

  const claimAnalysis = analyzeClaims(
    normalizedAnswer.text,
    normalizedEvidence
  );

  const evidenceSufficiency =
    checkEvidenceSufficiency(
      normalizedEvidence,
      normalizedOptions
    );

  const citationRequirement =
    checkCitationRequirement(
      normalizedAnswer,
      citationValidation,
      normalizedOptions
    );

  const groundingScore = calculateGroundingScore({
    citationValidation,
    claimAnalysis,
    evidence: normalizedEvidence,
  });

  const decision = makeDecision({
    answer: normalizedAnswer,
    evidence: normalizedEvidence,
    citationValidation,
    claimAnalysis,
    groundingScore,
    evidenceSufficiency,
    citationRequirement,
    options: normalizedOptions,
  });

  return {
    valid:
      decision.decision === DECISIONS.ACCEPT,

    grounded:
      decision.decision === DECISIONS.ACCEPT,

    decision: decision.decision,
    reason: decision.reason,

    answer: normalizedAnswer.text,

    groundingScore,

    evidence: {
      count: normalizedEvidence.length,
      sufficient:
        evidenceSufficiency.sufficient,
      bestScore:
        evidenceSufficiency.bestEvidenceScore ||
        0,
    },

    citations: citationValidation,

    claims: {
      count: claimAnalysis.claimCount,
      supported:
        claimAnalysis.supportedClaimCount,
      unsupported:
        claimAnalysis.unsupportedClaimCount,
      unsupportedRatio:
        Number(
          claimAnalysis.unsupportedRatio.toFixed(4)
        ),
      details: claimAnalysis.claims,
    },

    citationRequirement,

    thresholds: {
      minimumGroundingScore:
        normalizedOptions.minimumGroundingScore,

      strongGroundingScore:
        normalizedOptions.strongGroundingScore,

      minimumEvidenceScore:
        normalizedOptions.minimumEvidenceScore,

      maxUnsupportedRatio:
        normalizedOptions.maxUnsupportedRatio,
    },
  };
}

/* -------------------------------------------------------------------------- */
/* Convenience helpers                                                        */
/* -------------------------------------------------------------------------- */

function isAnswerGrounded(result) {
  return Boolean(
    result &&
      result.decision === DECISIONS.ACCEPT &&
      result.grounded === true
  );
}

function isAnswerInsufficient(result) {
  return Boolean(
    result &&
      result.decision === DECISIONS.INSUFFICIENT
  );
}

function isAnswerRejected(result) {
  return Boolean(
    result &&
      result.decision === DECISIONS.REJECT
  );
}

function getValidationSummary(result) {
  if (!result) {
    return {
      decision: DECISIONS.REJECT,
      reason: "NO_VALIDATION_RESULT",
      grounded: false,
    };
  }

  return {
    decision: result.decision,
    reason: result.reason,
    grounded: result.grounded,
    valid: result.valid,
    groundingScore: result.groundingScore || 0,
    evidenceCount:
      result.evidence?.count || 0,
    supportedClaims:
      result.claims?.supported || 0,
    unsupportedClaims:
      result.claims?.unsupported || 0,
    invalidCitations:
      result.citations?.invalidCitationCount || 0,
  };
}

function buildSafeResponse(result) {
  if (!result) {
    return {
      success: false,
      grounded: false,
      answer:
        "I don't have enough verified information to answer that question.",
      reason: "NO_VALIDATION_RESULT",
    };
  }

  if (
    result.decision === DECISIONS.ACCEPT
  ) {
    return {
      success: true,
      grounded: true,
      answer: result.answer,
      citations:
        result.citations.validCitations,
      groundingScore:
        result.groundingScore,
    };
  }

  if (
    result.decision ===
    DECISIONS.INSUFFICIENT
  ) {
    return {
      success: false,
      grounded: false,
      answer:
        "I don't have enough verified information in the available documents to answer that question reliably.",
      citations:
        result.citations.validCitations,
      reason: result.reason,
    };
  }

  return {
    success: false,
    grounded: false,
    answer:
      "I couldn't verify the generated answer against the available evidence.",
    citations: [],
    reason: result.reason,
  };
}

/* -------------------------------------------------------------------------- */
/* Exports                                                                    */
/* -------------------------------------------------------------------------- */

module.exports = {
  DECISIONS,
  DEFAULT_OPTIONS,

  normalizeText,
  tokenize,
  normalizeAnswer,
  normalizeEvidence,
  normalizeEvidenceItem,

  extractCitationIds,
  buildEvidenceMap,
  validateCitations,

  calculateTokenOverlap,
  calculatePhraseMatch,
  calculateEvidenceSupport,

  splitSentences,
  isFactualSentence,
  analyzeClaims,

  calculateGroundingScore,
  checkEvidenceSufficiency,
  checkCitationRequirement,

  validateAnswer,

  isAnswerGrounded,
  isAnswerInsufficient,
  isAnswerRejected,

  getValidationSummary,
  buildSafeResponse,
};