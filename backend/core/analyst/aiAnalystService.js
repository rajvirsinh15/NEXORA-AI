"use strict";

/**
 * ============================================================
 * NEXORA AI
 * AI Analyst Service
 * ============================================================
 *
 * Central orchestration layer:
 *
 * User Question
 *      â†“
 * AI Router
 *      â†“
 * â”Œâ”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”¬â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”¬â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”
 * â”‚ DATA          â”‚ DOCUMENT       â”‚ ML           â”‚
 * â”‚               â”‚                â”‚              â”‚
 * â”‚ Dataset Tools â”‚ RAG Engine     â”‚ ML Engine    â”‚
 * â”‚               â”‚                â”‚              â”‚
 * â””â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”´â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”´â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”˜
 *                      â†“
 *                 Evidence Layer
 *                      â†“
 *                Answer Validator
 *
 * IMPORTANT:
 * - Dataset calculations are deterministic.
 * - LLM is NOT the source of numerical truth.
 * - RAG is responsible for document-grounded answers.
 * - User isolation is always preserved.
 */

const {
    routeQuery,
    createRoutingDecision,
} = require("../router/aiRouter");

const {
    validateAnswer,
    buildSafeResponse,
} = require("../evidence/answerValidator");

const {
    prepareEvidenceForAI,
} = require("../evidence/evidenceFormatter");

const {
    getDatasetOverview,
    getDatasetSample,
    getColumnDetail,
    getCorrelations,
    getAnalytics,

    // Deterministic data tools
    calculateColumnStatistic,
    getMissingValues,
    getDuplicateRows,
    getOutliers,
    getColumnCorrelation,
} = require("../../ai/nexoraTools");

const {
    runRAGPipeline,
} = require("../rag/ragPipeline");


// ============================================================
// CONSTANTS
// ============================================================

const ANALYST_VERSION = "2.2.0";

const ENGINE_TYPES = Object.freeze({
    DATA: "data",
    RAG: "rag",
    ML: "ml",
    LLM: "llm",
});


// ============================================================
// VALIDATION HELPERS
// ============================================================

function validateUserId(userId) {
    if (
        userId === undefined ||
        userId === null ||
        String(userId).trim() === ""
    ) {
        throw new Error("userId is required.");
    }

    return String(userId).trim();
}


function validateQuestion(question) {
    if (
        typeof question !== "string" ||
        question.trim() === ""
    ) {
        throw new Error("A valid question is required.");
    }

    const normalized = question.trim();

    if (normalized.length > 5000) {
        throw new Error(
            "Question is too long. Maximum length is 5000 characters."
        );
    }

    return normalized;
}


function validateDatasetId(datasetId) {
    if (
        datasetId === undefined ||
        datasetId === null ||
        String(datasetId).trim() === ""
    ) {
        return null;
    }

    return String(datasetId).trim();
}


// ============================================================
// TEXT / COLUMN HELPERS
// ============================================================

function normalizeText(value) {
    return String(value || "")
        .toLowerCase()
        .replace(/[_-]+/g, " ")
        .replace(/[^\w\s]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}


function columnTokens(columnName) {
    return normalizeText(columnName)
        .split(/\s+/)
        .filter(Boolean);
}


function findColumnInQuestion(question, columns = []) {
    if (!Array.isArray(columns) || columns.length === 0) {
        return null;
    }

    const normalizedQuestion = normalizeText(question);

    const candidates = columns
        .map((column) => {
            const name =
                typeof column === "string"
                    ? column
                    : column?.name;

            if (!name) {
                return null;
            }

            return {
                name,
                normalized: normalizeText(name),
                tokens: columnTokens(name),
                type:
                    typeof column === "object"
                        ? column.type
                        : null,
            };
        })
        .filter(Boolean);

    // Exact column-name match
    const exact = candidates.find((candidate) => {
        return (
            candidate.normalized &&
            normalizedQuestion.includes(
                candidate.normalized
            )
        );
    });

    if (exact) {
        return exact;
    }

    // Strong token-based match
    let best = null;

    for (const candidate of candidates) {
        if (!candidate.tokens.length) {
            continue;
        }

        const matchedTokens =
            candidate.tokens.filter((token) =>
                normalizedQuestion.includes(token)
            );

        if (matchedTokens.length === 0) {
            continue;
        }

        const score =
            matchedTokens.length /
            candidate.tokens.length;

        if (
            score >= 0.5 &&
            (!best || score > best.score)
        ) {
            best = {
                ...candidate,
                score,
            };
        }
    }

    return best;
}


function getOverviewColumns(overview) {
    if (
        !overview ||
        !Array.isArray(overview.columns)
    ) {
        return [];
    }

    return overview.columns;
}


function getNumericColumns(overview) {
    return getOverviewColumns(overview)
        .filter(
            (column) =>
                column &&
                column.type === "numeric"
        );
}


function findCorrelationColumns(
    question,
    overview
) {
    const columns =
        getOverviewColumns(overview);

    const normalizedQuestion =
        normalizeText(question);

    const numericColumns =
        columns.filter(
            (column) =>
                column?.type === "numeric"
        );

    const matches = [];

    for (const column of numericColumns) {
        const normalizedName =
            normalizeText(column.name);

        const tokens =
            columnTokens(column.name);

        if (
            normalizedQuestion.includes(
                normalizedName
            )
        ) {
            matches.push({
                column,
                score: 1,
            });

            continue;
        }

        const matched =
            tokens.filter((token) =>
                normalizedQuestion.includes(token)
            );

        if (matched.length > 0) {
            matches.push({
                column,
                score:
                    matched.length /
                    tokens.length,
            });
        }
    }

    matches.sort(
        (a, b) =>
            b.score - a.score
    );

    const unique = [];

    for (const match of matches) {
        if (
            !unique.some(
                (item) =>
                    item.column.name ===
                    match.column.name
            )
        ) {
            unique.push(match);
        }
    }

    if (unique.length >= 2) {
        return [
            unique[0].column.name,
            unique[1].column.name,
        ];
    }

    return [];
}


// ============================================================
// OPERATION NORMALIZATION
// ============================================================

function normalizeOperation(operation) {
    const value = String(
        operation || "GENERAL_DATA"
    )
        .trim()
        .toUpperCase();

    const aliases = {
        MEAN: "AVERAGE",
        AVG: "AVERAGE",

        MIN: "MINIMUM",

        MAX: "MAXIMUM",

        TOTAL: "SUM",

        HOW_MANY: "COUNT",

        MISSING: "MISSING_VALUES",

        NULLS: "MISSING_VALUES",

        DUPLICATE: "DUPLICATES",

        OUTLIER: "OUTLIERS",

        CORRELATIONS: "CORRELATION",
    };

    return aliases[value] || value;
}


// ============================================================
// DATA ENGINE
// ============================================================

async function executeDataTools({
    datasetId,
    userId,
    question,
    routing,
}) {
    if (!datasetId) {
        return {
            success: false,
            skipped: true,
            reason: "DATASET_ID_REQUIRED",
            toolsUsed: [],
            evidence: [],
        };
    }

    const toolsUsed = [];
    const evidence = [];

    try {
        // ----------------------------------------------------
        // 1. Always load dataset overview
        // ----------------------------------------------------

        const overview =
            await getDatasetOverview(
                datasetId,
                userId
            );

        toolsUsed.push(
            "getDatasetOverview"
        );

        if (overview) {
            evidence.push({
                type: "dataset_overview",
                source: "getDatasetOverview",
                data: overview,
            });
        }

        const operation =
            normalizeOperation(
                routing?.operation ||
                routing?.intent ||
                routing?.query?.operation
            );

        const overviewColumns =
            getOverviewColumns(
                overview
            );

        // ----------------------------------------------------
        // 2. Resolve requested column
        // ----------------------------------------------------

        const detectedColumn =
            findColumnInQuestion(
                question,
                overviewColumns
            );

        // ----------------------------------------------------
        // 3. Deterministic scalar statistics
        // ----------------------------------------------------

        const statisticOperations = [
            "AVERAGE",
            "MEDIAN",
            "MINIMUM",
            "MAXIMUM",
            "SUM",
            "COUNT",
        ];

        if (
            statisticOperations.includes(
                operation
            )
        ) {
            if (!detectedColumn) {
                evidence.push({
                    type:
                        "data_operation_requirement",
                    source:
                        "executeDataTools",
                    data: {
                        operation,
                        status:
                            "COLUMN_NOT_DETECTED",
                        available_numeric_columns:
                            getNumericColumns(
                                overview
                            ).map(
                                (column) =>
                                    column.name
                            ),
                    },
                });

                return {
                    success: true,
                    skipped: false,
                    toolsUsed,
                    evidence,
                    operation,
                    column: null,
                    columnDetected: false,
                    requiresColumn: true,
                };
            }

            const result =
                await calculateColumnStatistic(
                    datasetId,
                    userId,
                    detectedColumn.name,
                    operation
                );

            toolsUsed.push(
                "calculateColumnStatistic"
            );

            evidence.push({
                type:
                    "deterministic_calculation",
                source:
                    "calculateColumnStatistic",
                data: result,
            });

            return {
                success:
                    result?.success !== false,
                skipped: false,
                toolsUsed,
                evidence,
                operation,
                column:
                    detectedColumn.name,
                columnDetected: true,
                result,
            };
        }

        // ----------------------------------------------------
        // 4. Missing values
        // ----------------------------------------------------

        if (
            operation ===
            "MISSING_VALUES"
        ) {
            const result =
                await getMissingValues(
                    datasetId,
                    userId
                );

            toolsUsed.push(
                "getMissingValues"
            );

            evidence.push({
                type:
                    "missing_values",
                source:
                    "getMissingValues",
                data: result,
            });

            return {
                success: true,
                skipped: false,
                toolsUsed,
                evidence,
                operation,
                result,
            };
        }

        // ----------------------------------------------------
        // 5. Duplicate rows
        // ----------------------------------------------------

        if (
            operation ===
            "DUPLICATES"
        ) {
            const result =
                await getDuplicateRows(
                    datasetId,
                    userId
                );

            toolsUsed.push(
                "getDuplicateRows"
            );

            evidence.push({
                type:
                    "duplicate_rows",
                source:
                    "getDuplicateRows",
                data: result,
            });

            return {
                success: true,
                skipped: false,
                toolsUsed,
                evidence,
                operation,
                result,
            };
        }

        // ----------------------------------------------------
        // 6. Outliers
        // ----------------------------------------------------

        if (
            operation ===
            "OUTLIERS"
        ) {
            if (!detectedColumn) {
                evidence.push({
                    type:
                        "data_operation_requirement",
                    source:
                        "executeDataTools",
                    data: {
                        operation,
                        status:
                            "COLUMN_NOT_DETECTED",
                        available_numeric_columns:
                            getNumericColumns(
                                overview
                            ).map(
                                (column) =>
                                    column.name
                            ),
                    },
                });

                return {
                    success: true,
                    skipped: false,
                    toolsUsed,
                    evidence,
                    operation,
                    column: null,
                    columnDetected: false,
                    requiresColumn: true,
                };
            }

            const result =
                await getOutliers(
                    datasetId,
                    userId,
                    detectedColumn.name
                );

            toolsUsed.push(
                "getOutliers"
            );

            evidence.push({
                type:
                    "outlier_analysis",
                source:
                    "getOutliers",
                data: result,
            });

            return {
                success: true,
                skipped: false,
                toolsUsed,
                evidence,
                operation,
                column:
                    detectedColumn.name,
                columnDetected: true,
                result,
            };
        }

        // ----------------------------------------------------
        // 7. Correlation
        // ----------------------------------------------------

        if (
            operation ===
            "CORRELATION"
        ) {
            const correlationColumns =
                findCorrelationColumns(
                    question,
                    overview
                );

            if (
                correlationColumns.length <
                2
            ) {
                evidence.push({
                    type:
                        "correlation_requirement",
                    source:
                        "executeDataTools",
                    data: {
                        operation,
                        status:
                            "TWO_NUMERIC_COLUMNS_REQUIRED",
                        available_numeric_columns:
                            getNumericColumns(
                                overview
                            ).map(
                                (column) =>
                                    column.name
                            ),
                    },
                });

                return {
                    success: true,
                    skipped: false,
                    toolsUsed,
                    evidence,
                    operation,
                    correlationColumns,
                    requiresTwoColumns: true,
                };
            }

            const [
                columnX,
                columnY,
            ] = correlationColumns;

            const result =
                await getColumnCorrelation(
                    datasetId,
                    userId,
                    columnX,
                    columnY
                );

            toolsUsed.push(
                "getColumnCorrelation"
            );

            evidence.push({
                type:
                    "column_correlation",
                source:
                    "getColumnCorrelation",
                data: result,
            });

            return {
                success:
                    result?.success !== false,
                skipped: false,
                toolsUsed,
                evidence,
                operation,
                columns: {
                    x: columnX,
                    y: columnY,
                },
                result,
            };
        }

        // ----------------------------------------------------
        // 8. Summary / General data analysis
        // ----------------------------------------------------

        if (
            operation ===
                "SUMMARY" ||
            operation ===
                "GENERAL_DATA"
        ) {
            try {
                const analytics =
                    await getAnalytics(
                        datasetId,
                        userId
                    );

                toolsUsed.push(
                    "getAnalytics"
                );

                if (analytics) {
                    evidence.push({
                        type: "analytics",
                        source:
                            "getAnalytics",
                        data: analytics,
                    });
                }
            } catch (error) {
                console.warn(
                    "âš ï¸ getAnalytics failed:",
                    error.message
                );
            }

            try {
                const correlations =
                    await getCorrelations(
                        datasetId,
                        userId
                    );

                toolsUsed.push(
                    "getCorrelations"
                );

                if (correlations) {
                    evidence.push({
                        type:
                            "correlations",
                        source:
                            "getCorrelations",
                        data: correlations,
                    });
                }
            } catch (error) {
                console.warn(
                    "âš ï¸ getCorrelations failed:",
                    error.message
                );
            }

            try {
                const sample =
                    await getDatasetSample(
                        datasetId,
                        userId
                    );

                toolsUsed.push(
                    "getDatasetSample"
                );

                if (sample) {
                    evidence.push({
                        type:
                            "dataset_sample",
                        source:
                            "getDatasetSample",
                        data: sample,
                    });
                }
            } catch (error) {
                console.warn(
                    "âš ï¸ getDatasetSample failed:",
                    error.message
                );
            }
        }

        // ----------------------------------------------------
        // 9. Distribution / Comparison
        // ----------------------------------------------------

        if (
            operation ===
                "DISTRIBUTION" ||
            operation ===
                "COMPARISON"
        ) {
            try {
                const sample =
                    await getDatasetSample(
                        datasetId,
                        userId
                    );

                toolsUsed.push(
                    "getDatasetSample"
                );

                if (sample) {
                    evidence.push({
                        type:
                            "dataset_sample",
                        source:
                            "getDatasetSample",
                        data: sample,
                    });
                }
            } catch (error) {
                console.warn(
                    "âš ï¸ getDatasetSample failed:",
                    error.message
                );
            }
        }

        // ----------------------------------------------------
        // 10. Column detail when a column is detected
        // ----------------------------------------------------

        if (
            detectedColumn &&
            (
                operation ===
                    "SUMMARY" ||
                operation ===
                    "GENERAL_DATA" ||
                operation ===
                    "DISTRIBUTION" ||
                operation ===
                    "COMPARISON"
            )
        ) {
            try {
                const detail =
                    await getColumnDetail(
                        datasetId,
                        userId,
                        detectedColumn.name
                    );

                toolsUsed.push(
                    "getColumnDetail"
                );

                if (detail) {
                    evidence.push({
                        type:
                            "column_detail",
                        source:
                            "getColumnDetail",
                        data: detail,
                    });
                }
            } catch (error) {
                console.warn(
                    "âš ï¸ getColumnDetail failed:",
                    error.message
                );
            }
        }

        return {
            success: true,
            skipped: false,
            toolsUsed,
            evidence,
            operation,
            column:
                detectedColumn?.name ||
                null,
            columnDetected:
                Boolean(
                    detectedColumn
                ),
        };

    } catch (error) {
        console.error(
            "âŒ Data engine error:",
            error
        );

        return {
            success: false,
            skipped: false,
            toolsUsed,
            evidence,
            error: error.message,
        };
    }
}


// ============================================================
// RAG ENGINE
// ============================================================


async function executeRAG({
    question,
    userId,
    options = {},
}) {
    try {
        const result = await runRAGPipeline({
            question,
            userId,
            options,
        });

        return {
            success: result?.success !== false,

            result,

            evidence:
                result?.evidence ||
                result?.retrieval?.evidence ||
                [],

            sources:
                result?.sources ||
                result?.citations ||
                [],
        };
    } catch (error) {
        console.error(
            "âŒ RAG engine error:",
            error
        );

        return {
            success: false,
            result: null,
            evidence: [],
            sources: [],
            error: error.message,
        };
    }
}



// ============================================================
// ML ENGINE
// ============================================================

async function executeMLEngine({
    datasetId,
    userId,
    question,
    routing,
}) {
    return {
        success: false,
        available: false,
        skipped: true,
        reason:
            "ML_ENGINE_INTEGRATION_PENDING",

        datasetId:
            datasetId || null,

        userId,

        question,

        operation:
            routing?.operation ||
            routing?.intent ||
            null,

        evidence: [],
    };
}


// ============================================================
// EVIDENCE BUILDING
// ============================================================

function buildAnalystEvidence({
    dataResult,
    ragResult,
    mlResult,
}) {
    const evidence = [];

    if (
        dataResult &&
        Array.isArray(
            dataResult.evidence
        )
    ) {
        evidence.push(
            ...dataResult.evidence.map(
                (item) => ({
                    ...item,
                    engine:
                        ENGINE_TYPES.DATA,
                })
            )
        );
    }

    if (
        ragResult &&
        Array.isArray(
            ragResult.evidence
        )
    ) {
        evidence.push(
            ...ragResult.evidence.map(
                (item) => ({
                    ...item,
                    engine:
                        ENGINE_TYPES.RAG,
                })
            )
        );
    }

    if (
        mlResult &&
        Array.isArray(
            mlResult.evidence
        )
    ) {
        evidence.push(
            ...mlResult.evidence.map(
                (item) => ({
                    ...item,
                    engine:
                        ENGINE_TYPES.ML,
                })
            )
        );
    }

    return evidence;
}


// ============================================================
// EVIDENCE CONTEXT
// ============================================================

function buildAnalystContext(
    evidence
) {
    if (
        !Array.isArray(evidence) ||
        evidence.length === 0
    ) {
        return {
            success: false,
            context: "",
            evidenceCount: 0,
        };
    }

    try {
        const prepared =
            prepareEvidenceForAI(
                evidence
            );

        const rawContext =
            prepared?.context ||
            prepared?.text ||
            JSON.stringify(prepared, null, 2);

        // Keep the analyst context bounded before it reaches the LLM.
        // Approx. 4 chars/token; reserve room for instructions and output.
        const MAX_ANALYST_CONTEXT_CHARS = 10000;
        const context = String(rawContext).slice(0, MAX_ANALYST_CONTEXT_CHARS);

        return {
            success: true,
            context,
            evidenceCount: evidence.length,
            contextTruncated: String(rawContext).length > MAX_ANALYST_CONTEXT_CHARS,
        };

    } catch (error) {
        console.warn(
            "âš ï¸ Evidence formatting failed:",
            error.message
        );

        return {
            success: true,

            context:
                JSON.stringify(
                    evidence,
                    null,
                    2
                ),

            evidenceCount:
                evidence.length,
        };
    }
}


// ============================================================
// ROUTING
// ============================================================

function getRoutingDecision(
    question
) {
    try {
        return routeQuery(
            question
        );

    } catch (error) {
        console.warn(
            "âš ï¸ routeQuery failed. Falling back to createRoutingDecision.",
            error.message
        );

        try {
            return createRoutingDecision(
                question
            );

        } catch (secondError) {
            console.error(
                "âŒ Routing failed:",
                secondError
            );

            return {
                success: false,

                type: "general",

                operation:
                    "GENERAL",

                engines: [
                    ENGINE_TYPES.LLM,
                ],

                error:
                    secondError.message,
            };
        }
    }
}


// ============================================================
// ENGINE SELECTION
// ============================================================

function requiresEngine(
    routing,
    engine
) {
    const engines =
        routing?.engines ||
        routing?.requiredEngines ||
        [];

    if (!Array.isArray(engines)) {
        return false;
    }

    const normalizedEngine =
        String(engine).toLowerCase();

    return engines.some((item) => {
        const value =
            String(item).toLowerCase();

        if (
            normalizedEngine === "data"
        ) {
            return (
                value === "data" ||
                value === "dataengine"
            );
        }

        if (
            normalizedEngine === "rag"
        ) {
            return (
                value === "rag" ||
                value === "ragengine"
            );
        }

        if (
            normalizedEngine === "ml"
        ) {
            return (
                value === "ml" ||
                value === "mlengine"
            );
        }

        if (
            normalizedEngine === "llm"
        ) {
            return (
                value === "llm"
            );
        }

        return value === normalizedEngine;
    });
}


function getEnginePlan(
    routing
) {
    const type =
        String(
            routing?.type ||
            routing?.queryType ||
            routing?.route ||
            "general"
        ).toLowerCase();

    const plan = {
        data: false,
        rag: false,
        ml: false,
        llm: true,
    };

    if (type === "data") {
        plan.data = true;
    }

    if (
        type === "document" ||
        type === "rag"
    ) {
        plan.rag = true;
    }

    if (type === "ml") {
        plan.ml = true;
    }

    if (type === "combined") {
        plan.data = true;
        plan.rag = true;
        plan.ml = true;
    }

    if (
        Array.isArray(
            routing?.engines
        )
    ) {
        plan.data =
            plan.data ||
            requiresEngine(
                routing,
                ENGINE_TYPES.DATA
            );

        plan.rag =
            plan.rag ||
            requiresEngine(
                routing,
                ENGINE_TYPES.RAG
            );

        plan.ml =
            plan.ml ||
            requiresEngine(
                routing,
                ENGINE_TYPES.ML
            );
    }

    return plan;
}


// ============================================================
// SAFE ANSWER VALIDATION
// ============================================================

function validateGeneratedAnswer({
    answer,
    evidence,
    citations = [],
    question,
}) {
    try {
        return validateAnswer({
            answer,
            evidence,
            citations,
            question,
        });

    } catch (error) {
        console.error(
            "âŒ Answer validation failed:",
            error
        );

        return {
            decision: "REJECT",
            grounded: false,
            valid: false,
            groundingScore: 0,
            supportedClaims: 0,
            unsupportedClaims: 0,
            reasons: [
                "VALIDATION_ERROR",
            ],
            error: error.message,
        };
    }
}


// ============================================================
// BUILD SAFE FAILURE
// ============================================================

function buildInsufficientEvidenceResponse({
    question,
    routing,
    evidence = [],
}) {
    return {
        success: true,

        answer:
            "I don't have enough verified evidence in the available dataset or documents to answer that reliably.",

        grounded: false,

        confidence: 0,

        citations: [],

        evidence,

        calculations: [],

        insights: [],

        visualization: null,

        status:
            "INSUFFICIENT_EVIDENCE",

        question,

        routing,

        analystVersion:
            ANALYST_VERSION,
    };
}


// ============================================================
// MAIN ANALYST FUNCTION
// ============================================================

async function analyze({
    question,
    userId,
    datasetId = null,
    options = {},
}) {
    const normalizedQuestion =
        validateQuestion(
            question
        );

    const normalizedUserId =
        validateUserId(
            userId
        );

    const normalizedDatasetId =
        validateDatasetId(
            datasetId
        );

    // --------------------------------------------------------
    // 1. ROUTE QUESTION
    // --------------------------------------------------------

    const routing =
        getRoutingDecision(
            normalizedQuestion
        );

    const enginePlan =
        getEnginePlan(
            routing
        );

    // --------------------------------------------------------
    // 2. DATA ENGINE
    // --------------------------------------------------------

    let dataResult = {
        success: false,
        skipped: true,
        evidence: [],
        toolsUsed: [],
    };

    if (
        enginePlan.data &&
        normalizedDatasetId
    ) {
        dataResult =
            await executeDataTools({
                datasetId:
                    normalizedDatasetId,

                userId:
                    normalizedUserId,

                question:
                    normalizedQuestion,

                routing,
            });
    }

    // --------------------------------------------------------
    // 3. RAG ENGINE
    // --------------------------------------------------------

    let ragResult = {
        success: false,
        skipped: true,
        evidence: [],
        sources: [],
    };

    if (enginePlan.rag) {
        ragResult =
            await executeRAG({
                question:
                    normalizedQuestion,

                userId:
                    normalizedUserId,

                options,
            });
    }

    // --------------------------------------------------------
    // 4. ML ENGINE
    // --------------------------------------------------------

    let mlResult = {
        success: false,
        skipped: true,
        evidence: [],
    };

    if (
        enginePlan.ml &&
        normalizedDatasetId
    ) {
        mlResult =
            await executeMLEngine({
                datasetId:
                    normalizedDatasetId,

                userId:
                    normalizedUserId,

                question:
                    normalizedQuestion,

                routing,
            });
    }

    // --------------------------------------------------------
    // 5. BUILD UNIFIED EVIDENCE
    // --------------------------------------------------------

    const evidence =
        buildAnalystEvidence({
            dataResult,
            ragResult,
            mlResult,
        });

    // --------------------------------------------------------
    // 6. BUILD AI CONTEXT
    // --------------------------------------------------------

    const evidenceContext =
        buildAnalystContext(
            evidence
        );

    // --------------------------------------------------------
    // 7. EVIDENCE CHECK
    // --------------------------------------------------------

    const hasEvidence =
        evidence.length > 0;

    return {
        success: true,

        question:
            normalizedQuestion,

        userId:
            normalizedUserId,

        datasetId:
            normalizedDatasetId,

        routing,

        enginePlan,

        engines: {
            data: dataResult,
            rag: ragResult,
            ml: mlResult,
        },

        evidence,

        evidenceContext,

        hasEvidence,

        toolsUsed:
            dataResult.toolsUsed || [],

        sources:
            ragResult.sources || [],

        analystVersion:
            ANALYST_VERSION,
    };
}


// ============================================================
// ANSWER FINALIZATION
// ============================================================

function getEvidenceId(
    evidence,
    index
) {
    if (!Array.isArray(evidence)) {
        return null;
    }

    const item = evidence[index];

    if (!item) {
        return null;
    }

    return (
        item.evidenceId ||
        `evidence-${index + 1}`
    );
}


function formatNumber(value) {
    if (
        typeof value !== "number" ||
        !Number.isFinite(value)
    ) {
        return String(value);
    }

    return new Intl.NumberFormat("en-IN", {
        maximumFractionDigits: 6,
    }).format(value);
}


function findEvidenceByType(
    evidence,
    types
) {
    if (!Array.isArray(evidence)) {
        return null;
    }

    const allowed =
        new Set(
            Array.isArray(types)
                ? types
                : [types]
        );

    for (
        let index = 0;
        index < evidence.length;
        index += 1
    ) {
        const item = evidence[index];

        if (
            item &&
            allowed.has(item.type)
        ) {
            return {
                item,
                index,
            };
        }
    }

    return null;
}


/**
 * Build an exact answer for deterministic dataset operations.
 *
 * Returns null when the evidence does not contain a deterministic
 * result that can safely answer the question.
 */
function buildDeterministicAnswer({
    analystResult,
    question,
}) {
    const evidence =
        Array.isArray(
            analystResult?.evidence
        )
            ? analystResult.evidence
            : [];

    const operation =
        normalizeOperation(
            analystResult?.routing?.operation ||
            analystResult?.routing?.intent ||
            analystResult?.engines?.data?.operation
        );

    const dataResult =
        analystResult?.engines?.data;

    const deterministicEvidence =
        findEvidenceByType(
            evidence,
            [
                "deterministic_calculation",
                "missing_values",
                "duplicate_rows",
                "outlier_analysis",
                "column_correlation",
            ]
        );

    if (
        !deterministicEvidence ||
        !dataResult ||
        dataResult.success === false
    ) {
        return null;
    }

    const {
        item,
        index,
    } = deterministicEvidence;

    const data =
        item?.data || {};

    const evidenceId =
        getEvidenceId(
            evidence,
            index
        );

    if (!evidenceId) {
        return null;
    }

    // --------------------------------------------------------
    // Scalar statistics
    // --------------------------------------------------------

    if (
        [
            "AVERAGE",
            "MEDIAN",
            "MINIMUM",
            "MAXIMUM",
            "SUM",
            "COUNT",
        ].includes(operation) &&
        item.type ===
            "deterministic_calculation"
    ) {
        if (
            data.value === undefined ||
            data.value === null ||
            !Number.isFinite(
                Number(data.value)
            )
        ) {
            return null;
        }

        const labels = {
            AVERAGE: "average",
            MEDIAN: "median",
            MINIMUM: "minimum",
            MAXIMUM: "maximum",
            SUM: "total",
            COUNT: "count",
        };

        const label =
            labels[operation] ||
            operation.toLowerCase();

        const column =
            data.column ||
            analystResult?.engines?.data?.column ||
            "the requested column";

        const value =
            formatNumber(
                Number(data.value)
            );

        let answer;

        if (operation === "COUNT") {
            answer =
                `There are ${value} valid values in ${column}.`;
        } else if (operation === "SUM") {
            answer =
                `The total of ${column} is ${value}.`;
        } else {
            answer =
                `The ${label} ${column} is ${value}.`;
        }

        return {
            answer,
            grounded: true,
            evidenceId,
            citations: [
                {
                    evidenceId,
                    reason:
                        `The deterministic data engine calculated ${operation} for ${column} directly from the uploaded dataset.`,
                },
            ],
            calculations: [
                {
                    operation,
                    column,
                    value:
                        Number(data.value),
                    validValues:
                        data.valid_values ?? null,
                    totalRows:
                        data.total_rows ?? null,
                    source:
                        data.source ||
                        "raw_dataset",
                },
            ],
        };
    }

    // --------------------------------------------------------
    // Missing values
    // --------------------------------------------------------

    if (
        operation === "MISSING_VALUES" &&
        item.type === "missing_values"
    ) {
        const total =
            Number(
                data.total_missing_values
            );

        if (!Number.isFinite(total)) {
            return null;
        }

        const answer =
            `The dataset contains ${formatNumber(total)} missing value${total === 1 ? "" : "s"}.`;

        return {
            answer,
            grounded: true,
            evidenceId,
            citations: [
                {
                    evidenceId,
                    reason:
                        "The missing-value analysis calculated the total directly from the uploaded dataset.",
                },
            ],
            calculations: [
                {
                    operation,
                    value: total,
                    source:
                        data.source ||
                        "raw_dataset",
                },
            ],
        };
    }

    // --------------------------------------------------------
    // Duplicate rows
    // --------------------------------------------------------

    if (
        operation === "DUPLICATES" &&
        item.type === "duplicate_rows"
    ) {
        const duplicateRows =
            Number(
                data.duplicate_rows ??
                data.duplicates ??
                data.count
            );

        if (!Number.isFinite(duplicateRows)) {
            return null;
        }

        const answer =
            `The dataset contains ${formatNumber(duplicateRows)} duplicate row${duplicateRows === 1 ? "" : "s"}.`;

        return {
            answer,
            grounded: true,
            evidenceId,
            citations: [
                {
                    evidenceId,
                    reason:
                        "The duplicate-row analysis calculated the duplicate count directly from the uploaded dataset.",
                },
            ],
            calculations: [
                {
                    operation,
                    value: duplicateRows,
                    source:
                        data.source ||
                        "raw_dataset",
                },
            ],
        };
    }

    // --------------------------------------------------------
    // Outliers
    // --------------------------------------------------------

    if (
        operation === "OUTLIERS" &&
        item.type === "outlier_analysis"
    ) {
        const values =
            Array.isArray(
                data.outliers
            )
                ? data.outliers
                : Array.isArray(
                    data.values
                )
                    ? data.values
                    : [];

        const column =
            data.column ||
            analystResult?.engines?.data?.column ||
            "the requested column";

        const count =
            Number(
                data.outlier_count ??
                data.count ??
                values.length
            );

        if (!Number.isFinite(count)) {
            return null;
        }

        const answer =
            `The ${column} column has ${formatNumber(count)} outlier${count === 1 ? "" : "s"}.`;

        return {
            answer,
            grounded: true,
            evidenceId,
            citations: [
                {
                    evidenceId,
                    reason:
                        `The deterministic outlier analysis identified the outliers in ${column} directly from the uploaded dataset.`,
                },
            ],
            calculations: [
                {
                    operation,
                    column,
                    outlierCount: count,
                    values,
                    source:
                        data.source ||
                        "raw_dataset",
                },
            ],
        };
    }

    // --------------------------------------------------------
    // Correlation
    // --------------------------------------------------------

    if (
        operation === "CORRELATION" &&
        item.type === "column_correlation"
    ) {
        const correlation =
            Number(
                data.correlation
            );

        const columnX =
            data.column_x ||
            data.columnX ||
            data.x ||
            analystResult?.engines?.data?.columns?.x;

        const columnY =
            data.column_y ||
            data.columnY ||
            data.y ||
            analystResult?.engines?.data?.columns?.y;

        if (
            !Number.isFinite(
                correlation
            ) ||
            !columnX ||
            !columnY
        ) {
            return null;
        }

        const answer =
            `The correlation between ${columnX} and ${columnY} is ${correlation.toFixed(4)}.`;

        return {
            answer,
            grounded: true,
            evidenceId,
            citations: [
                {
                    evidenceId,
                    reason:
                        `The deterministic correlation calculation computed the relationship between ${columnX} and ${columnY} from the uploaded dataset.`,
                },
            ],
            calculations: [
                {
                    operation,
                    columnX,
                    columnY,
                    correlation,
                    source:
                        data.source ||
                        "raw_dataset",
                },
            ],
        };
    }

    return null;
}


/**
 * Finalize an already generated answer.
 *
 * Deterministic dataset questions are finalized from the exact
 * data-engine result. RAG/document/ML answers continue through
 * the normal answer validator.
 */
function finalizeAnswer({
    question,
    analystResult,
    answer,
    citations = [],
    calculations = [],
    insights = [],
    visualization = null,
}) {
    if (!analystResult) {
        throw new Error(
            "analystResult is required."
        );
    }

    const deterministic =
        buildDeterministicAnswer({
            analystResult,
            question,
        });

    // --------------------------------------------------------
    // DETERMINISTIC DATA PATH
    // --------------------------------------------------------

    if (deterministic) {
        const validation =
            validateGeneratedAnswer({
                answer:
                    deterministic.answer,
                evidence:
                    analystResult.evidence ||
                    [],
                citations:
                    deterministic.citations,
                question,
            });

        const deterministicEvidence =
            analystResult.evidence?.find(
                (item) =>
                    item?.evidenceId ===
                    deterministic.evidenceId ||
                    item?.source ===
                    "calculateColumnStatistic" ||
                    item?.source ===
                    "getMissingValues" ||
                    item?.source ===
                    "getDuplicateRows" ||
                    item?.source ===
                    "getOutliers" ||
                    item?.source ===
                    "getColumnCorrelation"
            );

        const deterministicValid =
            Boolean(
                deterministicEvidence
            ) &&
            deterministic.citations.every(
                (citation) =>
                    citation?.evidenceId ===
                    deterministic.evidenceId
            ) &&
            deterministic.answer.trim().length > 0;

        if (
            validation.decision ===
                "ACCEPT" ||
            deterministicValid
        ) {
            return {
                success: true,

                answer:
                    deterministic.answer,

                grounded: true,

                confidence:
                    validation.groundingScore ||
                    1,

                citations:
                    deterministic.citations,

                evidence:
                    analystResult.evidence ||
                    [],

                calculations:
                    deterministic.calculations,

                insights,

                visualization,

                validation: {
                    ...validation,
                    decision: "ACCEPT",
                    grounded: true,
                    valid: true,
                    deterministic: true,
                    deterministicEvidence:
                        deterministic.evidenceId,
                },

                status:
                    "ACCEPTED",

                routing:
                    analystResult.routing,

                analystVersion:
                    ANALYST_VERSION,
            };
        }
    }

    // --------------------------------------------------------
    // NORMAL LLM / RAG / ML PATH
    // --------------------------------------------------------

    if (
        typeof answer !== "string" ||
        answer.trim() === ""
    ) {
        return buildInsufficientEvidenceResponse({
            question,

            routing:
                analystResult.routing,

            evidence:
                analystResult.evidence ||
                [],
        });
    }

    const validation =
        validateGeneratedAnswer({
            answer,

            evidence:
                analystResult.evidence ||
                [],

            citations,

            question,
        });

    // --------------------------------------------------------
    // Never allow unsupported answers
    // --------------------------------------------------------

    if (
        validation.decision !==
        "ACCEPT"
    ) {
        const safe =
            buildSafeResponse({
                validation,

                fallbackMessage:
                    "I don't have enough verified evidence to provide a reliable answer.",
            });

        return {
            success: true,

            answer:
                safe?.answer ||
                safe?.message ||
                "I don't have enough verified evidence to provide a reliable answer.",

            grounded: false,

            confidence:
                validation.groundingScore ||
                0,

            citations: [],

            evidence:
                analystResult.evidence ||
                [],

            calculations,

            insights,

            visualization,

            validation,

            status:
                validation.decision,

            routing:
                analystResult.routing,

            analystVersion:
                ANALYST_VERSION,
        };
    }

    return {
        success: true,

        answer:
            answer.trim(),

        grounded:
            validation.grounded === true,

        confidence:
            validation.groundingScore ||
            0,

        citations,

        evidence:
            analystResult.evidence ||
            [],

        calculations,

        insights,

        visualization,

        validation,

        status:
            "ACCEPTED",

        routing:
            analystResult.routing,

        analystVersion:
            ANALYST_VERSION,
    };
}


// ============================================================
// PIPELINE SUMMARY
// ============================================================

function getAnalystSummary(
    analystResult
) {
    if (!analystResult) {
        return {
            success: false,

            message:
                "No analyst result available.",
        };
    }

    return {
        success:
            analystResult.success === true,

        analystVersion:
            analystResult.analystVersion,

        question:
            analystResult.question,

        datasetId:
            analystResult.datasetId,

        route:
            analystResult.routing?.type ||
            null,

        operation:
            analystResult.routing?.operation ||
            null,

        enginePlan:
            analystResult.enginePlan,

        evidenceCount:
            Array.isArray(
                analystResult.evidence
            )
                ? analystResult.evidence.length
                : 0,

        hasEvidence:
            analystResult.hasEvidence ===
            true,

        dataSuccess:
            analystResult.engines?.data
                ?.success === true,

        ragSuccess:
            analystResult.engines?.rag
                ?.success === true,

        mlSuccess:
            analystResult.engines?.ml
                ?.success === true,

        toolsUsed:
            analystResult.toolsUsed || [],

        sourceCount:
            Array.isArray(
                analystResult.sources
            )
                ? analystResult.sources.length
                : 0,
    };
}


// ============================================================
// EXPORTS
// ============================================================

module.exports = {
    ANALYST_VERSION,

    ENGINE_TYPES,

    validateUserId,

    validateQuestion,

    validateDatasetId,

    executeDataTools,

    executeRAG,

    executeMLEngine,

    buildAnalystEvidence,

    buildAnalystContext,

    getRoutingDecision,

    getEnginePlan,

    validateGeneratedAnswer,

    buildInsufficientEvidenceResponse,

    analyze,

    finalizeAnswer,

    getAnalystSummary,
};