/**
 * NEXORA AI - Evidence Builder
 *
 * Responsibility:
 * - Convert deterministic Data Engine results into evidence
 * - Preserve the source of every calculated fact
 * - Separate facts, calculations, correlations and insights
 * - Prepare structured evidence for the AI layer
 *
 * IMPORTANT:
 * The LLM should reason from this evidence instead of
 * independently calculating dataset values.
 */

const {
    analyzeDataset,
} = require("../data/dataEngine");


/**
 * Build overview evidence.
 */
function buildOverviewEvidence(analysis) {
    if (!analysis || !analysis.overview) {
        return [];
    }

    const overview = analysis.overview;

    return [
        {
            type: "dataset_overview",
            source: "data_engine",
            fact: `Dataset contains ${overview.rows} rows and ${overview.columns} columns.`,
            data: {
                rows: overview.rows,
                columns: overview.columns,
                numeric_columns:
                    overview.numeric_columns,
                categorical_columns:
                    overview.categorical_columns,
                text_columns:
                    overview.text_columns,
                identifier_columns:
                    overview.identifier_columns,
            },
        },
    ];
}


/**
 * Build data-quality evidence.
 */
function buildQualityEvidence(analysis) {
    if (!analysis || !analysis.quality) {
        return [];
    }

    const quality = analysis.quality;

    const evidence = [];

    evidence.push({
        type: "data_quality",
        source: "data_engine",
        fact:
            `Data quality score is ${quality.quality_score}/100.`,
        data: {
            quality_score:
                quality.quality_score,
            status:
                quality.status,
            missing_values:
                quality.missing_values,
            missing_percentage:
                quality.missing_percentage,
            duplicate_rows:
                quality.duplicate_rows,
            duplicate_percentage:
                quality.duplicate_percentage,
        },
    });

    if (
        quality.missing_by_column &&
        typeof quality.missing_by_column === "object"
    ) {
        Object.entries(
            quality.missing_by_column
        ).forEach(
            ([column, details]) => {
                if (
                    details.missing_values > 0
                ) {
                    evidence.push({
                        type: "missing_values",
                        source: "data_engine",
                        column,
                        fact:
                            `${column} contains ${details.missing_values} missing values (${details.missing_percentage}%).`,
                        data: details,
                    });
                }
            }
        );
    }

    return evidence;
}


/**
 * Build column-level statistical evidence.
 */
function buildColumnEvidence(analysis) {
    if (
        !analysis ||
        !analysis.profile ||
        !Array.isArray(
            analysis.profile.columns
        )
    ) {
        return [];
    }

    const evidence = [];

    analysis.profile.columns.forEach(
        column => {

            if (
                column.type === "numeric" &&
                column.statistics
            ) {
                evidence.push({
                    type: "numeric_statistics",
                    source: "data_engine",
                    column:
                        column.name,
                    fact:
                        `${column.name}: mean ${column.statistics.mean}, median ${column.statistics.median}, minimum ${column.statistics.minimum}, maximum ${column.statistics.maximum}.`,
                    data: {
                        column:
                            column.name,
                        type:
                            column.type,
                        total_values:
                            column.total_values,
                        valid_values:
                            column.valid_values,
                        missing_values:
                            column.missing_values,
                        unique_values:
                            column.unique_values,
                        statistics:
                            column.statistics,
                    },
                });

                if (
                    column.outliers &&
                    column.outliers.count > 0
                ) {
                    evidence.push({
                        type: "outliers",
                        source:
                            "data_engine",
                        column:
                            column.name,
                        fact:
                            `${column.name} contains ${column.outliers.count} potential outliers.`,
                        data: {
                            count:
                                column.outliers.count,
                            lower_bound:
                                column.outliers
                                    .lower_bound,
                            upper_bound:
                                column.outliers
                                    .upper_bound,
                            values:
                                column.outliers
                                    .values,
                        },
                    });
                }
            }


            if (
                column.type ===
                    "categorical" &&
                column.statistics
            ) {
                evidence.push({
                    type:
                        "categorical_statistics",
                    source:
                        "data_engine",
                    column:
                        column.name,
                    fact:
                        `${column.name} has ${column.unique_values} unique categories and its most frequent value is ${column.statistics.mode}.`,
                    data: {
                        column:
                            column.name,
                        type:
                            column.type,
                        total_values:
                            column.total_values,
                        valid_values:
                            column.valid_values,
                        missing_values:
                            column.missing_values,
                        unique_values:
                            column.unique_values,
                        mode:
                            column.statistics.mode,
                        top_categories:
                            column.top_categories,
                    },
                });
            }
        }
    );

    return evidence;
}


/**
 * Build correlation evidence.
 */
function buildCorrelationEvidence(
    analysis
) {
    if (
        !analysis ||
        !analysis.correlations
    ) {
        return [];
    }

    const correlations =
        analysis.correlations;

    const evidence = [];

    const pairs =
        Array.isArray(
            correlations.pairs
        )
            ? correlations.pairs
            : [];

    pairs.forEach(pair => {
        evidence.push({
            type: "correlation",
            source: "data_engine",
            columns: [
                pair.column_a,
                pair.column_b,
            ],
            fact:
                `${pair.column_a} and ${pair.column_b} have a correlation of ${pair.correlation}.`,
            data: {
                column_a:
                    pair.column_a,
                column_b:
                    pair.column_b,
                correlation:
                    pair.correlation,
                absolute_correlation:
                    pair.absolute_correlation,
            },
        });
    });

    return evidence;
}


/**
 * Build deterministic insight evidence.
 */
function buildInsightEvidence(
    analysis
) {
    if (
        !analysis ||
        !Array.isArray(
            analysis.insights
        )
    ) {
        return [];
    }

    return analysis.insights.map(
        insight => ({
            type:
                "deterministic_insight",
            source:
                "data_engine",
            fact:
                insight.message,
            data:
                insight,
        })
    );
}


/**
 * Build chart recommendation evidence.
 */
function buildVisualizationEvidence(
    analysis
) {
    if (
        !analysis ||
        !analysis.visualization
    ) {
        return [];
    }

    return [
        {
            type:
                "visualization_recommendations",
            source:
                "data_engine",
            fact:
                "The data engine generated visualization recommendations based on the detected column types and relationships.",
            data: {
                numeric_columns:
                    analysis.visualization
                        .numeric_columns,
                categorical_columns:
                    analysis.visualization
                        .categorical_columns,
                date_columns:
                    analysis.visualization
                        .date_columns,
                recommendations:
                    analysis.visualization
                        .recommendations,
            },
        },
    ];
}


/**
 * Build the complete evidence package
 * from an already calculated analysis.
 */
function buildEvidenceFromAnalysis(
    analysis
) {
    if (!analysis) {
        return {
            version: "1.0",
            source: "nexora_data_engine",
            evidence: [],
            evidence_count: 0,
        };
    }

    const evidence = [
        ...buildOverviewEvidence(
            analysis
        ),

        ...buildQualityEvidence(
            analysis
        ),

        ...buildColumnEvidence(
            analysis
        ),

        ...buildCorrelationEvidence(
            analysis
        ),

        ...buildInsightEvidence(
            analysis
        ),

        ...buildVisualizationEvidence(
            analysis
        ),
    ];

    return {
        version: "1.0",
        source: "nexora_data_engine",

        evidence,

        evidence_count:
            evidence.length,
    };
}


/**
 * Analyze a dataset and immediately
 * create its evidence package.
 */
function buildEvidence(records) {
    if (!Array.isArray(records)) {
        throw new Error(
            "buildEvidence expects an array of dataset records."
        );
    }

    const analysis =
        analyzeDataset(records);

    return {
        analysis,
        evidence:
            buildEvidenceFromAnalysis(
                analysis
            ),
    };
}


/**
 * Find evidence matching a specific column.
 */
function getEvidenceForColumn(
    evidencePackage,
    column
) {
    if (
        !evidencePackage ||
        !evidencePackage.evidence ||
        !column
    ) {
        return [];
    }

    return evidencePackage.evidence.filter(
        evidence => {

            if (
                evidence.column ===
                column
            ) {
                return true;
            }

            if (
                Array.isArray(
                    evidence.columns
                ) &&
                evidence.columns.includes(
                    column
                )
            ) {
                return true;
            }

            return false;
        }
    );
}


/**
 * Find evidence by type.
 */
function getEvidenceByType(
    evidencePackage,
    type
) {
    if (
        !evidencePackage ||
        !Array.isArray(
            evidencePackage.evidence
        )
    ) {
        return [];
    }

    return evidencePackage.evidence.filter(
        evidence =>
            evidence.type === type
    );
}


/**
 * Create a compact evidence package
 * for sending to an LLM.
 *
 * We deliberately avoid sending the
 * complete raw dataset.
 */
function buildLLMEvidence(
    evidencePackage,
    maxItems = 50
) {
    if (
        !evidencePackage ||
        !Array.isArray(
            evidencePackage.evidence
        )
    ) {
        return [];
    }

    return evidencePackage.evidence
        .slice(0, maxItems)
        .map(evidence => ({
            type:
                evidence.type,

            source:
                evidence.source,

            column:
                evidence.column,

            columns:
                evidence.columns,

            fact:
                evidence.fact,

            data:
                evidence.data,
        }));
}


module.exports = {
    buildOverviewEvidence,
    buildQualityEvidence,
    buildColumnEvidence,
    buildCorrelationEvidence,
    buildInsightEvidence,
    buildVisualizationEvidence,
    buildEvidenceFromAnalysis,
    buildEvidence,
    getEvidenceForColumn,
    getEvidenceByType,
    buildLLMEvidence,
};