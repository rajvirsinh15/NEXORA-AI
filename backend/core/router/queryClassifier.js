const QUERY_TYPES = {
  DATA: "data",
  DOCUMENT: "document",
  ML: "ml",
  COMBINED: "combined",
  GENERAL: "general",
};

/* =========================================================
   NORMALIZATION
========================================================= */

function normalizeQuery(query) {
  if (typeof query !== "string") {
    return "";
  }

  return query
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

/* =========================================================
   KEYWORD HELPERS
========================================================= */

function containsAny(query, keywords) {
  return keywords.some((keyword) => query.includes(keyword));
}

/* =========================================================
   DATA INTENT
========================================================= */

const DATA_KEYWORDS = [
  "dataset",
  "data",
  "column",
  "row",
  "records",
  "average",
  "mean",
  "median",
  "minimum",
  "maximum",
  "max",
  "min",
  "sum",
  "total",
  "count",
  "percentage",
  "percent",
  "correlation",
  "distribution",
  "missing",
  "null",
  "duplicate",
  "duplicates",
  "outlier",
  "outliers",
  "trend",
  "compare",
  "comparison",
  "highest",
  "lowest",
  "largest",
  "smallest",
  "statistics",
  "statistical",
  "numeric",
  "categorical",
  "values",
  "records",
];

/* =========================================================
   DOCUMENT INTENT
========================================================= */

const DOCUMENT_KEYWORDS = [
  "document",
  "documents",
  "pdf",
  "report",
  "reports",
  "file",
  "files",
  "text",
  "txt",
  "docx",
  "word",
  "page",
  "pages",
  "section",
  "sections",
  "chapter",
  "chapters",
  "paragraph",
  "paragraphs",
  "according to",
  "mentioned in",
  "written in",
  "stated in",
  "explain the document",
  "summarize the document",
  "summarize this",
  "what does the document",
  "what does the report",
];

/* =========================================================
   ML INTENT
========================================================= */

const ML_KEYWORDS = [
  "machine learning",
  "ml model",
  "model",
  "prediction",
  "predict",
  "predictive",
  "forecast",
  "forecasting",
  "train",
  "training",
  "trained",
  "classification",
  "classifier",
  "regression",
  "clustering",
  "cluster",
  "kmeans",
  "k-means",
  "random forest",
  "decision tree",
  "knn",
  "k nearest",
  "svm",
  "support vector",
  "logistic regression",
  "linear regression",
  "accuracy",
  "precision",
  "recall",
  "f1 score",
  "confusion matrix",
  "roc",
  "auc",
  "feature importance",
  "model performance",
  "cross validation",
  "cross-validation",
  "hyperparameter",
];

/* =========================================================
   GENERAL / AI INTENT
========================================================= */

const GENERAL_KEYWORDS = [
  "hello",
  "hi",
  "hey",
  "who are you",
  "what can you do",
  "help",
  "nexora",
  "explain",
  "define",
];

/* =========================================================
   INTENT DETECTORS
========================================================= */

function detectDataIntent(query) {
  return containsAny(query, DATA_KEYWORDS);
}

function detectDocumentIntent(query) {
  return containsAny(query, DOCUMENT_KEYWORDS);
}

function detectMLIntent(query) {
  return containsAny(query, ML_KEYWORDS);
}

function detectGeneralIntent(query) {
  return containsAny(query, GENERAL_KEYWORDS);
}

/* =========================================================
   DATA OPERATION
========================================================= */

function detectDataOperation(query) {
  if (
    containsAny(query, [
      "average",
      "mean",
      "avg",
    ])
  ) {
    return "AVERAGE";
  }

  if (containsAny(query, ["median"])) {
    return "MEDIAN";
  }

  if (
    containsAny(query, [
      "minimum",
      "minimum value",
      "min value",
      "smallest",
      "lowest",
    ])
  ) {
    return "MINIMUM";
  }

  if (
    containsAny(query, [
      "maximum",
      "maximum value",
      "max value",
      "largest",
      "highest",
    ])
  ) {
    return "MAXIMUM";
  }

  if (
    containsAny(query, [
      "sum",
      "total",
    ])
  ) {
    return "SUM";
  }

  if (
    containsAny(query, [
      "count",
      "how many",
      "number of",
    ])
  ) {
    return "COUNT";
  }

  if (
    containsAny(query, [
      "percentage",
      "percent",
      "%",
    ])
  ) {
    return "PERCENTAGE";
  }

  if (
    containsAny(query, [
      "correlation",
      "correlated",
      "relationship between",
    ])
  ) {
    return "CORRELATION";
  }

  if (
    containsAny(query, [
      "distribution",
      "distributed",
      "histogram",
    ])
  ) {
    return "DISTRIBUTION";
  }

  if (
    containsAny(query, [
      "missing",
      "null",
      "empty",
      "missing values",
    ])
  ) {
    return "MISSING_VALUES";
  }

  if (
    containsAny(query, [
      "duplicate",
      "duplicates",
      "duplicated",
    ])
  ) {
    return "DUPLICATES";
  }

  if (
    containsAny(query, [
      "outlier",
      "outliers",
      "anomaly",
      "anomalies",
    ])
  ) {
    return "OUTLIERS";
  }

  if (
    containsAny(query, [
      "trend",
      "over time",
      "growth",
      "change over time",
    ])
  ) {
    return "TREND";
  }

  if (
    containsAny(query, [
      "compare",
      "comparison",
      "difference between",
      "versus",
      "vs",
    ])
  ) {
    return "COMPARISON";
  }

  if (
    containsAny(query, [
      "summary",
      "summarize",
      "overview",
      "describe the data",
    ])
  ) {
    return "SUMMARY";
  }

  return "GENERAL_DATA";
}

/* =========================================================
   DOCUMENT OPERATION
========================================================= */

function detectDocumentOperation(query) {
  if (
    containsAny(query, [
      "summarize",
      "summary",
      "overview",
      "summarise",
    ])
  ) {
    return "SUMMARY";
  }

  if (
    containsAny(query, [
      "according to",
      "mentioned",
      "stated",
      "written",
      "what does",
      "where does",
    ])
  ) {
    return "QUESTION_ANSWERING";
  }

  if (
    containsAny(query, [
      "explain",
      "describe",
      "elaborate",
    ])
  ) {
    return "EXPLANATION";
  }

  if (
    containsAny(query, [
      "find",
      "search",
      "locate",
      "where",
    ])
  ) {
    return "RETRIEVAL";
  }

  return "GENERAL_DOCUMENT";
}

/* =========================================================
   ML OPERATION
========================================================= */

function detectMLOperation(query) {
  if (
    containsAny(query, [
      "predict",
      "prediction",
      "forecast",
      "forecasting",
    ])
  ) {
    return "PREDICTION";
  }

  if (
    containsAny(query, [
      "train",
      "training",
      "build model",
      "create model",
    ])
  ) {
    return "TRAINING";
  }

  if (
    containsAny(query, [
      "accuracy",
      "precision",
      "recall",
      "f1",
      "auc",
      "roc",
      "performance",
      "metrics",
    ])
  ) {
    return "EVALUATION";
  }

  if (
    containsAny(query, [
      "classification",
      "classify",
      "classifier",
    ])
  ) {
    return "CLASSIFICATION";
  }

  if (
    containsAny(query, [
      "regression",
      "linear regression",
      "logistic regression",
    ])
  ) {
    return "REGRESSION";
  }

  if (
    containsAny(query, [
      "clustering",
      "cluster",
      "kmeans",
      "k-means",
    ])
  ) {
    return "CLUSTERING";
  }

  if (
    containsAny(query, [
      "feature importance",
      "important features",
      "important feature",
    ])
  ) {
    return "FEATURE_IMPORTANCE";
  }

  if (
    containsAny(query, [
      "cross validation",
      "cross-validation",
      "hyperparameter",
    ])
  ) {
    return "MODEL_OPTIMIZATION";
  }

  return "GENERAL_ML";
}

/* =========================================================
   MAIN CLASSIFIER
========================================================= */

function classifyQuery(query) {
  const normalizedQuery = normalizeQuery(query);

  if (!normalizedQuery) {
    return {
      type: QUERY_TYPES.GENERAL,
      confidence: 0,
      reasons: ["Empty query"],
    };
  }

  const hasDataIntent = detectDataIntent(normalizedQuery);
  const hasDocumentIntent = detectDocumentIntent(normalizedQuery);
  const hasMLIntent = detectMLIntent(normalizedQuery);
  const hasGeneralIntent = detectGeneralIntent(normalizedQuery);

  const reasons = [];

  if (hasDataIntent) {
    reasons.push("Data-related keywords detected");
  }

  if (hasDocumentIntent) {
    reasons.push("Document-related keywords detected");
  }

  if (hasMLIntent) {
    reasons.push("Machine-learning-related keywords detected");
  }

  if (hasGeneralIntent) {
    reasons.push("General conversational keywords detected");
  }

  /*
   * Combined query
   *
   * Example:
   * "What does the report say about employee salary
   *  and what is the average salary in the dataset?"
   */

  const intentCount = [
    hasDataIntent,
    hasDocumentIntent,
    hasMLIntent,
  ].filter(Boolean).length;

  if (intentCount >= 2) {
    return {
      type: QUERY_TYPES.COMBINED,
      confidence: 0.9,
      reasons,
      intents: {
        data: hasDataIntent,
        document: hasDocumentIntent,
        ml: hasMLIntent,
      },
    };
  }

  if (hasDataIntent) {
    return {
      type: QUERY_TYPES.DATA,
      confidence: 0.9,
      reasons,
      intents: {
        data: true,
        document: false,
        ml: false,
      },
    };
  }

  if (hasDocumentIntent) {
    return {
      type: QUERY_TYPES.DOCUMENT,
      confidence: 0.9,
      reasons,
      intents: {
        data: false,
        document: true,
        ml: false,
      },
    };
  }

  if (hasMLIntent) {
    return {
      type: QUERY_TYPES.ML,
      confidence: 0.9,
      reasons,
      intents: {
        data: false,
        document: false,
        ml: true,
      },
    };
  }

  return {
    type: QUERY_TYPES.GENERAL,
    confidence: hasGeneralIntent ? 0.8 : 0.5,
    reasons: hasGeneralIntent
      ? reasons
      : ["No specific NEXORA intent detected"],
    intents: {
      data: false,
      document: false,
      ml: false,
    },
  };
}

/* =========================================================
   COMPLETE QUERY ANALYSIS
========================================================= */

function analyzeQuery(query) {
  const normalizedQuery = normalizeQuery(query);
  const classification = classifyQuery(normalizedQuery);

  const result = {
    query,
    normalizedQuery,
    ...classification,
    operation: null,
    requiresDataEngine: false,
    requiresRAG: false,
    requiresMLEngine: false,
  };

  switch (classification.type) {
    case QUERY_TYPES.DATA:
      result.operation = detectDataOperation(normalizedQuery);
      result.requiresDataEngine = true;
      break;

    case QUERY_TYPES.DOCUMENT:
      result.operation = detectDocumentOperation(normalizedQuery);
      result.requiresRAG = true;
      break;

    case QUERY_TYPES.ML:
      result.operation = detectMLOperation(normalizedQuery);
      result.requiresMLEngine = true;
      break;

    case QUERY_TYPES.COMBINED:
      if (classification.intents?.data) {
        result.requiresDataEngine = true;
      }

      if (classification.intents?.document) {
        result.requiresRAG = true;
      }

      if (classification.intents?.ml) {
        result.requiresMLEngine = true;
      }

      if (classification.intents?.data) {
        result.operation = detectDataOperation(normalizedQuery);
      } else if (classification.intents?.document) {
        result.operation = detectDocumentOperation(normalizedQuery);
      } else if (classification.intents?.ml) {
        result.operation = detectMLOperation(normalizedQuery);
      }

      break;

    default:
      break;
  }

  return result;
}

/* =========================================================
   ROUTING HELPERS
========================================================= */

function requiresDataEngine(queryOrAnalysis) {
  if (
    typeof queryOrAnalysis === "object" &&
    queryOrAnalysis !== null
  ) {
    return Boolean(queryOrAnalysis.requiresDataEngine);
  }

  return analyzeQuery(queryOrAnalysis).requiresDataEngine;
}

function requiresRAG(queryOrAnalysis) {
  if (
    typeof queryOrAnalysis === "object" &&
    queryOrAnalysis !== null
  ) {
    return Boolean(queryOrAnalysis.requiresRAG);
  }

  return analyzeQuery(queryOrAnalysis).requiresRAG;
}

function requiresMLEngine(queryOrAnalysis) {
  if (
    typeof queryOrAnalysis === "object" &&
    queryOrAnalysis !== null
  ) {
    return Boolean(queryOrAnalysis.requiresMLEngine);
  }

  return analyzeQuery(queryOrAnalysis).requiresMLEngine;
}

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
  QUERY_TYPES,

  normalizeQuery,
  containsAny,

  detectDataIntent,
  detectDocumentIntent,
  detectMLIntent,
  detectGeneralIntent,

  classifyQuery,
  analyzeQuery,

  detectDataOperation,
  detectDocumentOperation,
  detectMLOperation,

  requiresDataEngine,
  requiresRAG,
  requiresMLEngine,
};