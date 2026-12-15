/**
 * NEXORA AI - Exploratory Data Analysis Engine
 *
 * Responsibility:
 * - Generate deterministic EDA results
 * - Reuse the existing Data Profiler
 * - Reuse the existing Data Quality engine
 * - Reuse the existing Correlation engine
 * - Summarize numeric and categorical columns
 * - Analyze missing values
 * - Analyze cardinality
 * - Analyze outliers
 * - Generate deterministic EDA insights
 *
 * This module does NOT:
 * - Read files
 * - Access MySQL
 * - Handle HTTP requests
 * - Generate AI responses
 *
 * EDA calculations must remain deterministic.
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


// =====================================================
// EMPTY EDA RESULT
// =====================================================

function getEmptyEDA() {
    return {
        summary: {
            rows: 0,
            columns: 0,
            numeric_columns: 0,
            categorical_columns: 0,
            text_columns: 0,
            identifier_columns: 0,
        },

        numeric_analysis: [],

        categorical_analysis: [],

        missing_analysis: {
            total_missing_values: 0,
            columns_with_missing_values: [],
            columns_without_missing_values: [],
        },

        cardinality_analysis: [],

        outlier_analysis: {
            total_outliers: 0,
            columns_with_outliers: [],
            columns_without_outliers: [],
        },

        correlations: {
            numeric_columns: [],
            matrix: {},
            pairs: [],
            strong_correlations: [],
            positive_correlations: [],
            negative_correlations: [],
            strongest_correlation: null,
        },

        insights: [],
    };
}


// =====================================================
// NUMERIC EDA
// =====================================================

function buildNumericAnalysis(profile) {
    return profile.columns
        .filter(
            column =>
                column.type === "numeric"
        )
        .map(column => {
            const statistics =
                column.statistics || {};

            const outliers =
                column.outliers || {};

            return {
                column:
                    column.name,

                type:
                    column.type,

                count:
                    column.valid_values || 0,

                missing_values:
                    column.missing_values || 0,

                unique_values:
                    column.unique_values || 0,

                mean:
                    statistics.mean ?? null,

                median:
                    statistics.median ?? null,

                minimum:
                    statistics.minimum ?? null,

                maximum:
                    statistics.maximum ?? null,

                standard_deviation:
                    statistics.standard_deviation ??
                    null,

                outliers: {
                    count:
                        outliers.count || 0,

                    lower_bound:
                        outliers.lower_bound ??
                        null,

                    upper_bound:
                        outliers.upper_bound ??
                        null,

                    values:
                        Array.isArray(
                            outliers.values
                        )
                            ? outliers.values
                            : [],
                },
            };
        });
}


// =====================================================
// CATEGORICAL EDA
// =====================================================

function buildCategoricalAnalysis(profile) {
    return profile.columns
        .filter(
            column =>
                column.type === "categorical"
        )
        .map(column => {
            const statistics =
                column.statistics || {};

            const topCategories =
                Array.isArray(
                    column.top_categories
                )
                    ? column.top_categories
                    : [];

            return {
                column:
                    column.name,

                type:
                    column.type,

                count:
                    column.valid_values || 0,

                missing_values:
                    column.missing_values || 0,

                unique_values:
                    column.unique_values || 0,

                mode:
                    statistics.mode ??
                    null,

                top_categories:
                    topCategories,
            };
        });
}


// =====================================================
// MISSING VALUE ANALYSIS
// =====================================================

function buildMissingAnalysis(profile) {
    const columns =
        Array.isArray(profile.columns)
            ? profile.columns
            : [];

    const columnsWithMissing =
        columns
            .filter(
                column =>
                    (column.missing_values || 0) > 0
            )
            .map(column => ({
                column:
                    column.name,

                missing_values:
                    column.missing_values,

                total_values:
                    column.total_values,

                missing_percentage:
                    column.total_values
                        ? Number(
                            (
                                column.missing_values /
                                column.total_values
                            ) *
                            100
                        ).toFixed(2)
                        : 0,
            }));

    const columnsWithoutMissing =
        columns
            .filter(
                column =>
                    (column.missing_values || 0) === 0
            )
            .map(
                column =>
                    column.name
            );

    const totalMissing =
        columns.reduce(
            (total, column) =>
                total +
                (column.missing_values || 0),
            0
        );

    return {
        total_missing_values:
            totalMissing,

        columns_with_missing_values:
            columnsWithMissing,

        columns_without_missing_values:
            columnsWithoutMissing,
    };
}


// =====================================================
// CARDINALITY ANALYSIS
// =====================================================

function buildCardinalityAnalysis(profile) {
    const columns =
        Array.isArray(profile.columns)
            ? profile.columns
            : [];

    return columns.map(column => {
        const total =
            column.total_values || 0;

        const unique =
            column.unique_values || 0;

        const cardinalityPercentage =
            total > 0
                ? Number(
                    (
                        (
                            unique /
                            total
                        ) *
                        100
                    ).toFixed(2)
                )
                : 0;

        return {
            column:
                column.name,

            type:
                column.type,

            total_values:
                total,

            unique_values:
                unique,

            cardinality_percentage:
                cardinalityPercentage,

            is_high_cardinality:
                total > 0 &&
                (
                    unique /
                    total
                ) >= 0.8,
        };
    });
}


// =====================================================
// OUTLIER ANALYSIS
// =====================================================

function buildOutlierAnalysis(profile) {
    const numericColumns =
        profile.columns.filter(
            column =>
                column.type === "numeric"
        );

    const columnsWithOutliers =
        numericColumns
            .filter(
                column =>
                    column.outliers &&
                    column.outliers.count > 0
            )
            .map(column => ({
                column:
                    column.name,

                outlier_count:
                    column.outliers.count,

                lower_bound:
                    column.outliers.lower_bound,

                upper_bound:
                    column.outliers.upper_bound,

                values:
                    Array.isArray(
                        column.outliers.values
                    )
                        ? column.outliers.values
                        : [],
            }));

    const columnsWithoutOutliers =
        numericColumns
            .filter(
                column =>
                    !column.outliers ||
                    column.outliers.count === 0
            )
            .map(
                column =>
                    column.name
            );

    const totalOutliers =
        columnsWithOutliers.reduce(
            (total, column) =>
                total +
                column.outlier_count,
            0
        );

    return {
        total_outliers:
            totalOutliers,

        columns_with_outliers:
            columnsWithOutliers,

        columns_without_outliers:
            columnsWithoutOutliers,
    };
}


// =====================================================
// EDA INSIGHTS
// =====================================================

function generateEDAInsights(
    profile,
    quality,
    missingAnalysis,
    cardinalityAnalysis,
    outlierAnalysis,
    correlations
) {
    const insights = [];

    const rows =
        profile.columns.length > 0
            ? profile.columns[0].total_values
            : 0;

    const numericCount =
        profile.numeric_columns.length;

    const categoricalCount =
        profile.categorical_columns.length;

    const textCount =
        profile.text_columns.length;

    const identifierCount =
        profile.identifier_columns.length;


    // -------------------------------------------------
    // Dataset size
    // -------------------------------------------------

    if (rows > 0) {
        insights.push({
            type: "dataset",

            severity: "info",

            message:
                `Dataset contains ${rows} rows and ${profile.columns.length} columns.`,
        });
    }


    // -------------------------------------------------
    // Numeric columns
    // -------------------------------------------------

    if (numericCount > 0) {
        insights.push({
            type: "numeric",

            severity: "info",

            message:
                `Dataset contains ${numericCount} numeric column${numericCount === 1 ? "" : "s"}.`,
        });
    }


    // -------------------------------------------------
    // Categorical columns
    // -------------------------------------------------

    if (categoricalCount > 0) {
        insights.push({
            type: "categorical",

            severity: "info",

            message:
                `Dataset contains ${categoricalCount} categorical column${categoricalCount === 1 ? "" : "s"}.`,
        });
    }


    // -------------------------------------------------
    // Missing values
    // -------------------------------------------------

    if (
        missingAnalysis.total_missing_values === 0
    ) {
        insights.push({
            type: "missing_values",

            severity: "positive",

            message:
                "No missing values were detected in the dataset.",
        });
    } else {
        insights.push({
            type: "missing_values",

            severity: "warning",

            message:
                `${missingAnalysis.total_missing_values} missing value${missingAnalysis.total_missing_values === 1 ? "" : "s"} detected across ${missingAnalysis.columns_with_missing_values.length} column${missingAnalysis.columns_with_missing_values.length === 1 ? "" : "s"}.`,
        });
    }


    // -------------------------------------------------
    // Duplicate rows
    // -------------------------------------------------

    if (
        quality.duplicate_rows === 0
    ) {
        insights.push({
            type: "duplicates",

            severity: "positive",

            message:
                "No duplicate rows were detected.",
        });
    } else {
        insights.push({
            type: "duplicates",

            severity: "warning",

            message:
                `${quality.duplicate_rows} duplicate row${quality.duplicate_rows === 1 ? "" : "s"} detected.`,
        });
    }


    // -------------------------------------------------
    // Outliers
    // -------------------------------------------------

    if (
        outlierAnalysis.total_outliers === 0
    ) {
        insights.push({
            type: "outliers",

            severity: "positive",

            message:
                "No statistical outliers were detected in numeric columns.",
        });
    } else {
        const columnNames =
            outlierAnalysis.columns_with_outliers
                .map(
                    column =>
                        column.column
                );

        insights.push({
            type: "outliers",

            severity: "warning",

            message:
                `${outlierAnalysis.total_outliers} outlier${outlierAnalysis.total_outliers === 1 ? "" : "s"} detected in numeric data.`,

            columns:
                columnNames,
        });
    }


    // -------------------------------------------------
    // High cardinality
    // -------------------------------------------------

    const highCardinalityColumns =
        cardinalityAnalysis.filter(
            column =>
                column.is_high_cardinality
        );

    if (
        highCardinalityColumns.length > 0
    ) {
        insights.push({
            type: "cardinality",

            severity: "info",

            message:
                `${highCardinalityColumns.length} column${highCardinalityColumns.length === 1 ? "" : "s"} have high cardinality.`,

            columns:
                highCardinalityColumns.map(
                    column =>
                        column.column
                ),
        });
    }


    // -------------------------------------------------
    // Identifiers
    // -------------------------------------------------

    if (identifierCount > 0) {
        insights.push({
            type: "identifier",

            severity: "info",

            message:
                `Detected ${identifierCount} identifier column${identifierCount === 1 ? "" : "s"}.`,

            columns:
                profile.identifier_columns,
        });
    }


    // -------------------------------------------------
    // Text columns
    // -------------------------------------------------

    if (textCount > 0) {
        insights.push({
            type: "text",

            severity: "info",

            message:
                `Detected ${textCount} text column${textCount === 1 ? "" : "s"}.`,

            columns:
                profile.text_columns,
        });
    }


    // -------------------------------------------------
    // Strong correlations
    // -------------------------------------------------

    if (
        correlations.strong_correlations &&
        correlations.strong_correlations.length > 0
    ) {
        const strongest =
            correlations.strongest_correlation;

        if (strongest) {
            insights.push({
                type: "correlation",

                severity: "info",

                message:
                    `Strongest correlation is between ${strongest.column_a} and ${strongest.column_b} with a correlation of ${strongest.correlation}.`,

                columns: [
                    strongest.column_a,
                    strongest.column_b,
                ],

                correlation:
                    strongest.correlation,
            });
        }
    }


    return insights;
}


// =====================================================
// MAIN EDA FUNCTION
// =====================================================

function analyzeEDA(records) {
    if (!Array.isArray(records)) {
        throw new Error(
            "analyzeEDA expects an array of records."
        );
    }

    if (records.length === 0) {
        return getEmptyEDA();
    }


    // -------------------------------------------------
    // Reuse existing deterministic engines
    // -------------------------------------------------

    const profile =
        profileDataset(records);

    const quality =
        analyzeDataQuality(records);

    const correlations =
        analyzeCorrelations(records);


    // -------------------------------------------------
    // Build EDA sections
    // -------------------------------------------------

    const numericAnalysis =
        buildNumericAnalysis(
            profile
        );

    const categoricalAnalysis =
        buildCategoricalAnalysis(
            profile
        );

    const missingAnalysis =
        buildMissingAnalysis(
            profile
        );

    const cardinalityAnalysis =
        buildCardinalityAnalysis(
            profile
        );

    const outlierAnalysis =
        buildOutlierAnalysis(
            profile
        );

    const insights =
        generateEDAInsights(
            profile,
            quality,
            missingAnalysis,
            cardinalityAnalysis,
            outlierAnalysis,
            correlations
        );


    // -------------------------------------------------
    // Return complete EDA result
    // -------------------------------------------------

    return {
        summary: {
            rows:
                records.length,

            columns:
                profile.columns.length,

            numeric_columns:
                profile.numeric_columns.length,

            categorical_columns:
                profile.categorical_columns.length,

            text_columns:
                profile.text_columns.length,

            identifier_columns:
                profile.identifier_columns.length,
        },

        numeric_analysis:
            numericAnalysis,

        categorical_analysis:
            categoricalAnalysis,

        missing_analysis:
            missingAnalysis,

        cardinality_analysis:
            cardinalityAnalysis,

        outlier_analysis:
            outlierAnalysis,

        correlations,

        insights,
    };
}


// =====================================================
// EXPORTS
// =====================================================

module.exports = {
    analyzeEDA,
    getEmptyEDA,
    buildNumericAnalysis,
    buildCategoricalAnalysis,
    buildMissingAnalysis,
    buildCardinalityAnalysis,
    buildOutlierAnalysis,
    generateEDAInsights,
};