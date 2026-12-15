"use strict";

const {
  QUERY_TYPES,
  analyzeQuery,
} = require("./queryClassifier");

/* =========================================================
   DEFAULT EXECUTION PLAN
========================================================= */

function createExecutionPlan() {
  return {
    dataEngine: false,
    rag: false,
    mlEngine: false,
    llm: true,
  };
}

/* =========================================================
   OPERATION NORMALIZATION
========================================================= */

/**
 * The classifier can sometimes detect a generic COUNT operation
 * because phrases such as:
 *
 * "How many missing values..."
 * "How many duplicate rows..."
 *
 * contain generic count language.
 *
 * Specific data-analysis intents must take priority.
 */
function normalizeDataOperation(query, detectedOperation) {
  const text = String(query || "")
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/[^\w\s%]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const operation =
    String(detectedOperation || "")
      .trim()
      .toUpperCase();

  /* ---------------------------------------------------------
     MISSING VALUES
  --------------------------------------------------------- */

  const missingPatterns = [
    "missing value",
    "missing values",
    "missing data",
    "null value",
    "null values",
    "null data",
    "nulls",
    "empty value",
    "empty values",
    "empty cells",
    "blank value",
    "blank values",
  ];

  if (
    missingPatterns.some((pattern) =>
      text.includes(pattern)
    )
  ) {
    return "MISSING_VALUES";
  }

  /* ---------------------------------------------------------
     DUPLICATES
  --------------------------------------------------------- */

  const duplicatePatterns = [
    "duplicate",
    "duplicates",
    "duplicate row",
    "duplicate rows",
    "duplicate record",
    "duplicate records",
    "repeated rows",
    "repeated records",
  ];

  if (
    duplicatePatterns.some((pattern) =>
      text.includes(pattern)
    )
  ) {
    return "DUPLICATES";
  }

  /* ---------------------------------------------------------
     OUTLIERS
  --------------------------------------------------------- */

  const outlierPatterns = [
    "outlier",
    "outliers",
    "outlier value",
    "outlier values",
    "unusual values",
    "extreme values",
  ];

  if (
    outlierPatterns.some((pattern) =>
      text.includes(pattern)
    )
  ) {
    return "OUTLIERS";
  }

  /* ---------------------------------------------------------
     CORRELATION
  --------------------------------------------------------- */

  const correlationPatterns = [
    "correlation",
    "correlation between",
    "correlated",
    "correlation of",
    "relationship between",
  ];

  if (
    correlationPatterns.some((pattern) =>
      text.includes(pattern)
    )
  ) {
    return "CORRELATION";
  }

  /* ---------------------------------------------------------
     AVERAGE
  --------------------------------------------------------- */

  const averagePatterns = [
    "average",
    "mean",
    "avg",
  ];

  if (
    averagePatterns.some((pattern) =>
      text.includes(pattern)
    )
  ) {
    return "AVERAGE";
  }

  /* ---------------------------------------------------------
     MEDIAN
  --------------------------------------------------------- */

  if (text.includes("median")) {
    return "MEDIAN";
  }

  /* ---------------------------------------------------------
     MINIMUM
  --------------------------------------------------------- */

  const minimumPatterns = [
    "minimum",
    "min value",
    "min value",
    "lowest",
    "smallest",
  ];

  if (
    minimumPatterns.some((pattern) =>
      text.includes(pattern)
    )
  ) {
    return "MINIMUM";
  }

  /* ---------------------------------------------------------
     MAXIMUM
  --------------------------------------------------------- */

  const maximumPatterns = [
    "maximum",
    "max value",
    "highest",
    "largest",
  ];

  if (
    maximumPatterns.some((pattern) =>
      text.includes(pattern)
    )
  ) {
    return "MAXIMUM";
  }

  /* ---------------------------------------------------------
     SUM
  --------------------------------------------------------- */

  const sumPatterns = [
    "sum",
    "total",
    "total value",
    "total amount",
    "overall total",
  ];

  if (
    sumPatterns.some((pattern) =>
      text.includes(pattern)
    )
  ) {
    return "SUM";
  }

  /* ---------------------------------------------------------
     COUNT
  --------------------------------------------------------- */

  const countPatterns = [
    "how many",
    "number of",
    "count",
    "how much",
  ];

  if (
    countPatterns.some((pattern) =>
      text.includes(pattern)
    )
  ) {
    return "COUNT";
  }

  /*
   * If the classifier already found a valid operation,
   * preserve it.
   */
  return operation || "GENERAL_DATA";
}


/* =========================================================
   BUILD EXECUTION PLAN
========================================================= */

function buildExecutionPlan(classification) {
  const plan = createExecutionPlan();

  if (!classification) {
    return plan;
  }

  plan.dataEngine =
    Boolean(
      classification.requiresDataEngine
    );

  plan.rag =
    Boolean(
      classification.requiresRAG
    );

  plan.mlEngine =
    Boolean(
      classification.requiresMLEngine
    );

  return plan;
}


/* =========================================================
   BUILD QUERY CONTEXT
========================================================= */

function buildQueryContext(query) {
  const analysis =
    analyzeQuery(query);

  const normalizedOperation =
    normalizeDataOperation(
      query,
      analysis.operation
    );

  const execution =
    buildExecutionPlan(
      analysis
    );

  /*
   * Specific data operations always require
   * the deterministic data engine.
   */
  const deterministicOperations = [
    "AVERAGE",
    "MEDIAN",
    "MINIMUM",
    "MAXIMUM",
    "SUM",
    "COUNT",
    "MISSING_VALUES",
    "DUPLICATES",
    "OUTLIERS",
    "CORRELATION",
    "DISTRIBUTION",
    "COMPARISON",
    "SUMMARY",
    "TREND",
  ];

  if (
    deterministicOperations.includes(
      normalizedOperation
    )
  ) {
    execution.dataEngine = true;
  }

  return {
    query:
      analysis.query,

    normalizedQuery:
      analysis.normalizedQuery,

    classification: {
      type:
        analysis.type,

      confidence:
        analysis.confidence,

      reasons:
        analysis.reasons || [],

      intents:
        analysis.intents || {
          data: false,
          document: false,
          ml: false,
        },
    },

    /*
     * Use our normalized operation rather than
     * blindly trusting the generic classifier.
     */
    operation:
      normalizedOperation,

    execution,

    requirements: {
      requiresData:
        execution.dataEngine,

      requiresDocuments:
        execution.rag,

      requiresML:
        execution.mlEngine,

      requiresLLM:
        execution.llm,
    },

    metadata: {
      classifier:
        "queryClassifier",

      contextBuilder:
        "queryContextBuilder",

      version:
        "1.1",
    },
  };
}


/* =========================================================
   QUERY TYPE HELPERS
========================================================= */

function isDataQuery(context) {
  return (
    context?.classification?.type ===
    QUERY_TYPES.DATA
  );
}

function isDocumentQuery(context) {
  return (
    context?.classification?.type ===
    QUERY_TYPES.DOCUMENT
  );
}

function isMLQuery(context) {
  return (
    context?.classification?.type ===
    QUERY_TYPES.ML
  );
}

function isCombinedQuery(context) {
  return (
    context?.classification?.type ===
    QUERY_TYPES.COMBINED
  );
}

function isGeneralQuery(context) {
  return (
    context?.classification?.type ===
    QUERY_TYPES.GENERAL
  );
}


/* =========================================================
   EXECUTION REQUIREMENT HELPERS
========================================================= */

function requiresData(context) {
  return Boolean(
    context?.execution?.dataEngine
  );
}

function requiresRAG(context) {
  return Boolean(
    context?.execution?.rag
  );
}

function requiresML(context) {
  return Boolean(
    context?.execution?.mlEngine
  );
}

function requiresLLM(context) {
  return Boolean(
    context?.execution?.llm
  );
}


/* =========================================================
   ROUTING SUMMARY
========================================================= */

function getRoutingSummary(context) {
  if (!context) {
    return {
      type:
        QUERY_TYPES.GENERAL,

      operation: null,

      execution:
        createExecutionPlan(),
    };
  }

  return {
    type:
      context.classification?.type ||
      QUERY_TYPES.GENERAL,

    operation:
      context.operation || null,

    execution: {
      dataEngine:
        requiresData(context),

      rag:
        requiresRAG(context),

      mlEngine:
        requiresML(context),

      llm:
        requiresLLM(context),
    },
  };
}


/* =========================================================
   VALIDATION
========================================================= */

function validateQueryContext(context) {
  const errors = [];

  if (
    !context ||
    typeof context !== "object"
  ) {
    return {
      valid: false,
      errors: [
        "Query context must be an object",
      ],
    };
  }

  if (!context.query) {
    errors.push(
      "Query is required"
    );
  }

  if (!context.classification) {
    errors.push(
      "Classification is required"
    );
  }

  if (!context.execution) {
    errors.push(
      "Execution plan is required"
    );
  }

  if (
    context.classification &&
    !Object.values(
      QUERY_TYPES
    ).includes(
      context.classification.type
    )
  ) {
    errors.push(
      "Invalid query type"
    );
  }

  if (
    context.operation ===
    undefined
  ) {
    errors.push(
      "Operation is required"
    );
  }

  return {
    valid:
      errors.length === 0,

    errors,
  };
}


/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
  createExecutionPlan,

  buildExecutionPlan,

  buildQueryContext,

  normalizeDataOperation,

  isDataQuery,

  isDocumentQuery,

  isMLQuery,

  isCombinedQuery,

  isGeneralQuery,

  requiresData,

  requiresRAG,

  requiresML,

  requiresLLM,

  getRoutingSummary,

  validateQueryContext,
};