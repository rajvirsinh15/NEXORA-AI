
/**
 * ============================================================
 * NEXORA AI - DATA INTELLIGENCE ENGINE
 * ============================================================
 *
 * Central entry point for deterministic dataset analysis.
 *
 * Responsibilities:
 * - Read dataset files
 * - Profile dataset structure and column types
 * - Analyze data quality
 * - Calculate descriptive statistics
 * - Analyze correlations
 * - Recommend visualizations
 * - Generate deterministic insights
 * - Run exploratory data analysis (EDA)
 * - Build compact, evidence-based analysis summaries
 *
 * Design principles:
 * - Dataset-agnostic
 * - Reusable by controllers, AI services and future RAG tools
 * - No database access
 * - No HTTP request handling
 * - No direct LLM calls
 * - Existing analysis functions remain available
 * ============================================================
 */

// ============================================================
// CORE DATA READER
// ============================================================

const {
    readDataset,
    getFileMetadata,
} = require("./dataReader");

// ============================================================
// DATA PROFILER
// ============================================================

const {
    profileDataset,
    getColumnProfile,
    getNumericProfiles,
    getCategoricalProfiles,
} = require("./dataProfiler");

// ============================================================
// DATA QUALITY
// ============================================================

const {
    analyzeDataQuality,
} = require("./dataQuality");

// ============================================================
// STATISTICS ENGINE
// ============================================================

const {
    analyzeStatistics,
} = require("./dataStatistics");

// ============================================================
// CORRELATION ENGINE
// ============================================================

const {
    analyzeCorrelations,
} = require("./dataCorrelation");

// ============================================================
// VISUALIZATION RECOMMENDATIONS
// ============================================================

const {
    analyzeVisualizationOptions,
} = require("./chartRecommendations");

// ============================================================
// DETERMINISTIC INSIGHTS
// ============================================================

const {
    generateInsights,
} = require("./dataInsights");

// ============================================================
// EXPLORATORY DATA ANALYSIS
// ============================================================

const {
    analyzeEDA,
} = require("./dataEDA");

// ============================================================
// EMPTY ANALYSIS RESULT
// Keep the response structure consistent for empty datasets.
// ============================================================

function getEmptyAnalysis() {
    return {
        overview: {
            rows: 0,
            columns: 0,
        },

        profile: {
            columns: [],
            numeric_columns: [],
            categorical_columns: [],
            text_columns: [],
            identifier_columns: [],
            empty_columns: [],
        },

        quality: {
            total_cells: 0,
            missing_values: 0,
            missing_percentage: 0,
            duplicate_rows: 0,
            duplicate_percentage: 0,
            quality_score: 0,
            status: "empty",
            missing_by_column: {},
        },

        statistics: {
            summary: {
                rows: 0,
                columns: 0,
                numeric_columns: 0,
                categorical_columns: 0,
            },
            numeric_analysis: [],
            categorical_analysis: [],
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

        visualization: {
            columns: [],
            numeric_columns: [],
            categorical_columns: [],
            date_columns: [],
            recommendations: [],
            top_recommendations: [],
        },

        insights: [],

        eda: analyzeEDA([]),
    };
}

// ============================================================
// VALIDATE DATA RECORDS
// ============================================================

function validateRecords(records) {
    if (!Array.isArray(records)) {
        throw new Error(
            "analyzeDataset expects an array of records."
        );
    }

    for (const record of records) {
        if (
            record === null ||
            typeof record !== "object" ||
            Array.isArray(record)
        ) {
            throw new Error(
                "Every dataset record must be a non-null object."
            );
        }
    }
}

// ============================================================
// ANALYZE DATASET
//
// Main entry point for all deterministic dataset analysis.
// ============================================================

function analyzeDataset(records) {
    validateRecords(records);

    if (records.length === 0) {
        return getEmptyAnalysis();
    }

    // 1. Understand the dataset structure and column types.
    const profile = profileDataset(records);

    // 2. Inspect missing values, duplicates and quality.
    const quality = analyzeDataQuality(records);

    // 3. Calculate descriptive and distribution statistics.
    const statistics = analyzeStatistics(records, profile);

    // 4. Calculate relationships between numeric columns.
    const correlations = analyzeCorrelations(records);

    // 5. Recommend suitable visualizations.
    const visualization = analyzeVisualizationOptions(records);

    // 6. Generate deterministic, data-backed insights.
    const insightAnalysis = generateInsights(records);

    // 7. Run the full exploratory data analysis engine.
    const eda = analyzeEDA(records);

    return {
        overview: insightAnalysis.overview,

        profile,

        quality,

        statistics,

        correlations,

        visualization,

        insights: insightAnalysis.insights,

        eda,
    };
}

// ============================================================
// ANALYZE DATASET FROM A FILE
// ============================================================

function analyzeDatasetFile(filePath) {
    const records = readDataset(filePath);

    const analysis = analyzeDataset(records);

    const metadata = getFileMetadata(filePath);

    return {
        file: metadata,
        ...analysis,
    };
}

// ============================================================
// PROFILE
// ============================================================

function getDatasetProfile(records) {
    validateRecords(records);
    return profileDataset(records);
}

// ============================================================
// DATA QUALITY
// ============================================================

function getDatasetQuality(records) {
    validateRecords(records);
    return analyzeDataQuality(records);
}

// ============================================================
// STATISTICS
// ============================================================

function getDatasetStatistics(records) {
    validateRecords(records);
    return analyzeStatistics(records);
}

// ============================================================
// CORRELATIONS
// ============================================================

function getDatasetCorrelations(records) {
    validateRecords(records);
    return analyzeCorrelations(records);
}

// ============================================================
// VISUALIZATION RECOMMENDATIONS
// ============================================================

function getDatasetVisualizations(records) {
    validateRecords(records);
    return analyzeVisualizationOptions(records);
}

// ============================================================
// INSIGHTS
// ============================================================

function getDatasetInsights(records) {
    validateRecords(records);
    return generateInsights(records);
}

// ============================================================
// EXPLORATORY DATA ANALYSIS
// ============================================================

function getDatasetEDA(records) {
    validateRecords(records);
    return analyzeEDA(records);
}

// ============================================================
// COLUMN ANALYSIS
// ============================================================

function getColumnAnalysis(records, column) {
    validateRecords(records);
    return getColumnProfile(records, column);
}

// ============================================================
// NUMERIC COLUMN PROFILES
// ============================================================

function getNumericAnalysis(records) {
    validateRecords(records);
    return getNumericProfiles(records);
}

// ============================================================
// CATEGORICAL COLUMN PROFILES
// ============================================================

function getCategoricalAnalysis(records) {
    validateRecords(records);
    return getCategoricalProfiles(records);
}

// ============================================================
// COMPACT ANALYSIS SUMMARY
//
// Useful for AI tools and retrieval-grounded workflows.
// Returns deterministic evidence rather than asking an LLM
// to calculate statistics itself.
// ============================================================

function buildAnalysisSummary(records) {
    const analysis = analyzeDataset(records);

    return {
        overview: analysis.overview,

        quality: {
            score: analysis.quality.quality_score,
            status: analysis.quality.status,
            missing_values: analysis.quality.missing_values,
            missing_percentage: analysis.quality.missing_percentage,
            duplicate_rows: analysis.quality.duplicate_rows,
            duplicate_percentage: analysis.quality.duplicate_percentage,
        },

        numeric_columns: analysis.profile.numeric_columns,

        categorical_columns: analysis.profile.categorical_columns,

        text_columns: analysis.profile.text_columns,

        statistics: analysis.statistics,

        strongest_correlations: (
            analysis.correlations.strong_correlations || []
        ).slice(0, 10),

        insights: analysis.insights.slice(0, 20),

        recommended_charts: (
            analysis.visualization.top_recommendations || []
        ).slice(0, 10),

        eda: analysis.eda,
    };
}

// ============================================================
// PUBLIC API
//
// Preserve existing exports and expose the new capabilities.
// ============================================================

module.exports = {
    analyzeDataset,
    analyzeDatasetFile,

    getDatasetProfile,
    getDatasetQuality,
    getDatasetStatistics,
    getDatasetCorrelations,
    getDatasetVisualizations,
    getDatasetInsights,
    getDatasetEDA,

    getColumnAnalysis,
    getNumericAnalysis,
    getCategoricalAnalysis,

    buildAnalysisSummary,
};
