/**
 * NEXORA AI - Data Insights Engine
 *
 * Responsibility:
 * - Generate deterministic dataset insights
 * - Identify data-quality warnings
 * - Identify important numeric/categorical patterns
 * - Identify strong correlations
 * - Identify outlier patterns
 *
 * This module does NOT:
 * - Read files
 * - Access MySQL
 * - Handle HTTP requests
 * - Call an LLM
 *
 * Important:
 * These insights are calculated from actual dataset values.
 * The LLM can later explain these insights, but should not
 * replace these calculations.
 */

const {
    profileDataset,
} = require("./dataProfiler");

const {
    analyzeDataQuality,
} = require("./dataQuality");

const {
    analyzeCorrelations,
} = require("./dataCorrelation");

/**
 * Generate basic dataset overview.
 */
function generateOverview(records) {
    if (!Array.isArray(records) || records.length === 0) {
        return {
            rows: 0,
            columns: 0,
            numeric_columns: 0,
            categorical_columns: 0,
            text_columns: 0,
            identifier_columns: 0,
        };
    }

    const profile = profileDataset(records);

    return {
        rows: records.length,
        columns: profile.columns.length,
        numeric_columns: profile.numeric_columns.length,
        categorical_columns:
            profile.categorical_columns.length,
        text_columns: profile.text_columns.length,
        identifier_columns:
            profile.identifier_columns.length,
        empty_columns:
            profile.empty_columns.length,
    };
}

/**
 * Generate data-quality insights.
 */
function generateQualityInsights(quality) {
    const insights = [];

    if (!quality) {
        return insights;
    }

    if (quality.missing_values > 0) {
        insights.push({
            type: "data_quality",
            severity:
                quality.missing_percentage >= 20
                    ? "high"
                    : "medium",
            title: "Missing values detected",
            message:
                `${quality.missing_values} missing values were detected ` +
                `(${quality.missing_percentage}% of all cells).`,
        });
    } else {
        insights.push({
            type: "data_quality",
            severity: "positive",
            title: "No missing values",
            message:
                "The dataset contains no detected missing values.",
        });
    }

    if (quality.duplicate_rows > 0) {
        insights.push({
            type: "data_quality",
            severity:
                quality.duplicate_percentage >= 10
                    ? "high"
                    : "medium",
            title: "Duplicate rows detected",
            message:
                `${quality.duplicate_rows} duplicate rows were detected ` +
                `(${quality.duplicate_percentage}% of rows).`,
        });
    } else {
        insights.push({
            type: "data_quality",
            severity: "positive",
            title: "No duplicate rows",
            message:
                "No duplicate rows were detected.",
        });
    }

    if (quality.quality_score >= 90) {
        insights.push({
            type: "data_quality",
            severity: "positive",
            title: "High data quality",
            message:
                `The calculated data quality score is ${quality.quality_score}/100.`,
        });
    } else if (quality.quality_score >= 70) {
        insights.push({
            type: "data_quality",
            severity: "medium",
            title: "Moderate data quality",
            message:
                `The calculated data quality score is ${quality.quality_score}/100. ` +
                "Review missing or duplicate data before advanced analysis.",
        });
    } else {
        insights.push({
            type: "data_quality",
            severity: "high",
            title: "Data quality requires attention",
            message:
                `The calculated data quality score is ${quality.quality_score}/100.`,
        });
    }

    return insights;
}

/**
 * Generate numeric-column insights.
 */
function generateNumericInsights(profile) {
    const insights = [];

    if (!profile || !Array.isArray(profile.columns)) {
        return insights;
    }

    profile.columns
        .filter(column => column.type === "numeric")
        .forEach(column => {
            if (
                typeof column.outlier_count === "number" &&
                column.outlier_count > 0
            ) {
                const percentage =
                    column.valid_values > 0
                        ? Number(
                              (
                                  (column.outlier_count /
                                      column.valid_values) *
                                  100
                              ).toFixed(2)
                          )
                        : 0;

                insights.push({
                    type: "outlier",
                    severity:
                        percentage >= 10
                            ? "high"
                            : "medium",
                    column: column.name,
                    title:
                        `Potential outliers in ${column.name}`,
                    message:
                        `${column.outlier_count} potential outliers ` +
                        `were detected in ${column.name} ` +
                        `(${percentage}% of valid values).`,
                    statistics: {
                        min: column.min,
                        max: column.max,
                        mean: column.mean,
                        median: column.median,
                    },
                });
            }
        });

    return insights;
}

/**
 * Generate categorical-column insights.
 */
function generateCategoricalInsights(profile) {
    const insights = [];

    if (!profile || !Array.isArray(profile.columns)) {
        return insights;
    }

    profile.columns
        .filter(
            column =>
                column.type === "categorical"
        )
        .forEach(column => {
            if (
                Array.isArray(column.frequency) &&
                column.frequency.length > 0
            ) {
                const topCategory =
                    column.frequency[0];

                if (topCategory) {
                    const percentage =
                        column.valid_values > 0
                            ? Number(
                                  (
                                      (topCategory.count /
                                          column.valid_values) *
                                      100
                                  ).toFixed(2)
                              )
                            : 0;

                    insights.push({
                        type: "categorical",
                        severity:
                            percentage >= 80
                                ? "medium"
                                : "info",
                        column: column.name,
                        title:
                            `Dominant category in ${column.name}`,
                        message:
                            `"${topCategory.value}" is the most frequent ` +
                            `category in ${column.name}, appearing ` +
                            `${topCategory.count} times (${percentage}% of valid values).`,
                    });
                }
            }
        });

    return insights;
}

/**
 * Generate correlation insights.
 */
function generateCorrelationInsights(
    correlationAnalysis
) {
    const insights = [];

    if (!correlationAnalysis) {
        return insights;
    }

    const strong =
        correlationAnalysis.strong_correlations || [];

    strong.forEach(pair => {
        let relationship;

        if (pair.correlation > 0) {
            relationship = "positive";
        } else {
            relationship = "negative";
        }

        insights.push({
            type: "correlation",
            severity: "info",
            columns: [
                pair.column_a,
                pair.column_b,
            ],
            title:
                `Strong ${relationship} correlation`,
            message:
                `${pair.column_a} and ${pair.column_b} ` +
                `have a ${relationship} correlation of ` +
                `${pair.correlation}.`,
            correlation: pair.correlation,
        });
    });

    if (
        strong.length === 0 &&
        correlationAnalysis.numeric_columns &&
        correlationAnalysis.numeric_columns.length >= 2
    ) {
        insights.push({
            type: "correlation",
            severity: "info",
            title: "No strong correlations detected",
            message:
                "No pair of numeric variables exceeded the default correlation threshold of 0.7.",
        });
    }

    return insights;
}

/**
 * Generate structural insights.
 */
function generateStructuralInsights(
    overview,
    profile
) {
    const insights = [];

    if (!overview || !profile) {
        return insights;
    }

    if (
        overview.rows > 0 &&
        overview.columns > 0
    ) {
        const rowsPerColumn =
            overview.rows / overview.columns;

        if (rowsPerColumn < 5) {
            insights.push({
                type: "structure",
                severity: "medium",
                title: "Small dataset",
                message:
                    `The dataset contains ${overview.rows} rows ` +
                    `across ${overview.columns} columns.`,
            });
        }
    }

    if (
        profile.identifier_columns &&
        profile.identifier_columns.length > 0
    ) {
        insights.push({
            type: "structure",
            severity: "info",
            title: "Identifier columns detected",
            message:
                `Potential identifier columns: ` +
                `${profile.identifier_columns.join(", ")}.`,
            columns:
                profile.identifier_columns,
        });
    }

    if (
        profile.empty_columns &&
        profile.empty_columns.length > 0
    ) {
        insights.push({
            type: "structure",
            severity: "high",
            title: "Empty columns detected",
            message:
                `The following columns contain no usable values: ` +
                `${profile.empty_columns.join(", ")}.`,
            columns:
                profile.empty_columns,
        });
    }

    return insights;
}

/**
 * Sort insights by severity.
 */
function sortInsights(insights) {
    const severityOrder = {
        high: 1,
        medium: 2,
        positive: 3,
        info: 4,
        low: 5,
    };

    return insights.sort((a, b) => {
        const aOrder =
            severityOrder[a.severity] || 99;

        const bOrder =
            severityOrder[b.severity] || 99;

        return aOrder - bOrder;
    });
}

/**
 * Generate all deterministic dataset insights.
 */
function generateInsights(records) {
    if (!Array.isArray(records) || records.length === 0) {
        return {
            overview: {
                rows: 0,
                columns: 0,
            },
            insights: [],
            quality: null,
            correlations: null,
        };
    }

    const overview =
        generateOverview(records);

    const profile =
        profileDataset(records);

    const quality =
        analyzeDataQuality(records);

    const correlations =
        analyzeCorrelations(records);

    const insights = [
        ...generateQualityInsights(
            quality
        ),

        ...generateNumericInsights(
            profile
        ),

        ...generateCategoricalInsights(
            profile
        ),

        ...generateCorrelationInsights(
            correlations
        ),

        ...generateStructuralInsights(
            overview,
            profile
        ),
    ];

    return {
        overview,
        insights: sortInsights(insights),
        quality,
        correlations,
    };
}

/**
 * Get only human-readable insight messages.
 */
function getInsightMessages(records) {
    const result =
        generateInsights(records);

    return result.insights.map(
        insight => insight.message
    );
}

/**
 * Get insights grouped by type.
 */
function getInsightsByType(records) {
    const result =
        generateInsights(records);

    const grouped = {};

    result.insights.forEach(insight => {
        const type =
            insight.type || "other";

        if (!grouped[type]) {
            grouped[type] = [];
        }

        grouped[type].push(insight);
    });

    return grouped;
}

module.exports = {
    generateOverview,
    generateQualityInsights,
    generateNumericInsights,
    generateCategoricalInsights,
    generateCorrelationInsights,
    generateStructuralInsights,
    sortInsights,
    generateInsights,
    getInsightMessages,
    getInsightsByType,
};