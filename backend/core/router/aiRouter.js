const {
  QUERY_TYPES,
  analyzeQuery,
} = require("./queryClassifier");

const {
  buildQueryContext,
  validateQueryContext,
  getRoutingSummary,
} = require("./queryContextBuilder");

/* =========================================================
   ROUTER VERSION
========================================================= */

const ROUTER_VERSION = "1.0";

/* =========================================================
   ROUTE TYPES
========================================================= */

const ROUTES = {
  DATA: "data",
  DOCUMENT: "document",
  ML: "ml",
  COMBINED: "combined",
  GENERAL: "general",
};

/* =========================================================
   BUILD ROUTE
========================================================= */

function buildRoute(context) {
  if (!context) {
    return {
      route: ROUTES.GENERAL,
      engines: [],
    };
  }

  const type = context.classification?.type;

  const engines = [];

  if (context.execution?.dataEngine) {
    engines.push("dataEngine");
  }

  if (context.execution?.rag) {
    engines.push("rag");
  }

  if (context.execution?.mlEngine) {
    engines.push("mlEngine");
  }

  if (context.execution?.llm) {
    engines.push("llm");
  }

  return {
    route: type || ROUTES.GENERAL,
    engines,
  };
}

/* =========================================================
   ROUTE PRIORITY
========================================================= */

function getRoutePriority(type) {
  switch (type) {
    case QUERY_TYPES.COMBINED:
      return 5;

    case QUERY_TYPES.ML:
      return 4;

    case QUERY_TYPES.DOCUMENT:
      return 3;

    case QUERY_TYPES.DATA:
      return 2;

    case QUERY_TYPES.GENERAL:
    default:
      return 1;
  }
}

/* =========================================================
   ROUTE DESCRIPTION
========================================================= */

function getRouteDescription(context) {
  if (!context) {
    return "General query";
  }

  const type = context.classification?.type;

  switch (type) {
    case QUERY_TYPES.DATA:
      return "Query requires deterministic dataset analysis.";

    case QUERY_TYPES.DOCUMENT:
      return "Query requires document retrieval and evidence.";

    case QUERY_TYPES.ML:
      return "Query requires machine-learning execution.";

    case QUERY_TYPES.COMBINED:
      return "Query requires multiple intelligence engines.";

    case QUERY_TYPES.GENERAL:
    default:
      return "Query can be handled as a general conversational request.";
  }
}

/* =========================================================
   CREATE ROUTING DECISION
========================================================= */

function createRoutingDecision(context) {
  const validation = validateQueryContext(context);

  if (!validation.valid) {
    return {
      success: false,
      error: "Invalid query context",
      validation,
    };
  }

  const route = buildRoute(context);

  return {
    success: true,

    query: context.query,

    route: route.route,

    operation: context.operation,

    engines: route.engines,

    priority: getRoutePriority(route.route),

    description: getRouteDescription(context),

    execution: context.execution,

    requirements: context.requirements,

    classification: context.classification,

    metadata: {
      router: "aiRouter",
      version: ROUTER_VERSION,
      classifier: "queryClassifier",
      contextBuilder: "queryContextBuilder",
    },
  };
}

/* =========================================================
   ROUTE QUERY
========================================================= */

function routeQuery(query) {
  const context = buildQueryContext(query);

  return createRoutingDecision(context);
}

/* =========================================================
   ANALYZE ROUTE
========================================================= */

function analyzeRoute(query) {
  const analysis = analyzeQuery(query);

  const context = buildQueryContext(query);

  const routing = createRoutingDecision(context);

  return {
    query,

    analysis,

    context,

    routing,
  };
}

/* =========================================================
   ENGINE CHECKS
========================================================= */

function needsDataEngine(routingDecision) {
  return Boolean(
    routingDecision?.engines?.includes("dataEngine")
  );
}

function needsRAG(routingDecision) {
  return Boolean(
    routingDecision?.engines?.includes("rag")
  );
}

function needsMLEngine(routingDecision) {
  return Boolean(
    routingDecision?.engines?.includes("mlEngine")
  );
}

function needsLLM(routingDecision) {
  return Boolean(
    routingDecision?.engines?.includes("llm")
  );
}

/* =========================================================
   ROUTE TYPE CHECKS
========================================================= */

function isDataRoute(routingDecision) {
  return routingDecision?.route === ROUTES.DATA;
}

function isDocumentRoute(routingDecision) {
  return routingDecision?.route === ROUTES.DOCUMENT;
}

function isMLRoute(routingDecision) {
  return routingDecision?.route === ROUTES.ML;
}

function isCombinedRoute(routingDecision) {
  return routingDecision?.route === ROUTES.COMBINED;
}

function isGeneralRoute(routingDecision) {
  return routingDecision?.route === ROUTES.GENERAL;
}

/* =========================================================
   ROUTING SUMMARY
========================================================= */

function getRouteSummary(query) {
  const context = buildQueryContext(query);

  const routing = createRoutingDecision(context);

  if (!routing.success) {
    return routing;
  }

  return {
    query: routing.query,

    route: routing.route,

    operation: routing.operation,

    engines: routing.engines,

    priority: routing.priority,

    description: routing.description,
  };
}

/* =========================================================
   VALIDATE ROUTING
========================================================= */

function validateRoutingDecision(routingDecision) {
  const errors = [];

  if (
    !routingDecision ||
    typeof routingDecision !== "object"
  ) {
    errors.push("Routing decision must be an object");

    return {
      valid: false,
      errors,
    };
  }

  if (!routingDecision.route) {
    errors.push("Route is required");
  }

  if (!Array.isArray(routingDecision.engines)) {
    errors.push("Engines must be an array");
  }

  if (
    routingDecision.route &&
    !Object.values(ROUTES).includes(
      routingDecision.route
    )
  ) {
    errors.push("Invalid route");
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
  ROUTER_VERSION,
  ROUTES,

  buildRoute,
  getRoutePriority,
  getRouteDescription,

  createRoutingDecision,
  routeQuery,
  analyzeRoute,

  needsDataEngine,
  needsRAG,
  needsMLEngine,
  needsLLM,

  isDataRoute,
  isDocumentRoute,
  isMLRoute,
  isCombinedRoute,
  isGeneralRoute,

  getRouteSummary,
  validateRoutingDecision,
};