const db = require("../config/db");

// =====================================================
// EDA SERVICE
// =====================================================
//
// Responsibility:
// - Verify dataset ownership
// - Retrieve persisted EDA results
// - Parse persisted JSON safely
// - Return consistent EDA data
//
// This service does NOT:
// - Handle HTTP requests
// - Send HTTP responses
// - Run EDA calculations
// - Read dataset files
//
// =====================================================


// =====================================================
// VALIDATE POSITIVE INTEGER
// =====================================================

function isPositiveInteger(value) {
    return (
        Number.isInteger(value) &&
        value > 0
    );
}


// =====================================================
// GET DATASET WITH OWNERSHIP CHECK
// =====================================================

async function getDatasetForUser(
    datasetId,
    userId
) {
    if (
        !isPositiveInteger(datasetId) ||
        !isPositiveInteger(userId)
    ) {
        return null;
    }

    const [rows] = await db.execute(
        `
        SELECT
            d.id,
            d.user_id,
            d.analysis_id,
            d.name,
            d.original_filename,
            d.file_type,
            d.row_count,
            d.column_count,
            d.status,
            d.processing_stage,
            d.created_at,

            a.name AS analysis_name

        FROM datasets d

        LEFT JOIN analyses a
            ON a.id = d.analysis_id

        WHERE d.id = ?
          AND d.user_id = ?

        LIMIT 1
        `,
        [
            datasetId,
            userId,
        ]
    );

    if (
        !rows ||
        rows.length === 0
    ) {
        return null;
    }

    return rows[0];
}


// =====================================================
// PARSE PERSISTED EDA
// =====================================================

function parseEDAResult(result) {
    if (
        result === null ||
        result === undefined
    ) {
        return null;
    }

    if (
        typeof result === "object"
    ) {
        return result;
    }

    if (
        typeof result === "string"
    ) {
        try {
            return JSON.parse(result);
        } catch (error) {
            console.error(
                "❌ Failed to parse persisted EDA JSON:",
                error.message
            );

            throw new Error(
                "Stored EDA result is invalid JSON."
            );
        }
    }

    throw new Error(
        "Stored EDA result has an unsupported format."
    );
}


// =====================================================
// GET LATEST EDA BY DATASET
// =====================================================

async function getEDAByDatasetId(
    datasetId,
    userId
) {
    const dataset =
        await getDatasetForUser(
            datasetId,
            userId
        );

    if (!dataset) {
        return {
            success: false,
            reason: "dataset_not_found",
            dataset: null,
            eda: null,
            metadata: null,
        };
    }

    const [results] = await db.execute(
        `
        SELECT
            id,
            dataset_id,
            analysis_type,
            result,
            created_at,
            updated_at

        FROM dataset_analysis

        WHERE dataset_id = ?
          AND analysis_type = 'eda'

        ORDER BY id DESC

        LIMIT 1
        `,
        [datasetId]
    );

    if (
        !results ||
        results.length === 0
    ) {
        return {
            success: false,
            reason: "eda_not_found",
            dataset,
            eda: null,
            metadata: null,
        };
    }

    const record =
        results[0];

    const eda =
        parseEDAResult(
            record.result
        );

    return {
        success: true,

        reason: null,

        dataset,

        eda,

        metadata: {
            id:
                record.id,

            dataset_id:
                record.dataset_id,

            analysis_type:
                record.analysis_type,

            created_at:
                record.created_at,

            updated_at:
                record.updated_at,
        },
    };
}


// =====================================================
// GET LATEST EDA BY ANALYSIS
// =====================================================

async function getEDAByAnalysisId(
    analysisId,
    userId
) {
    if (
        !isPositiveInteger(analysisId) ||
        !isPositiveInteger(userId)
    ) {
        return {
            success: false,
            reason: "invalid_id",
            dataset: null,
            eda: null,
            metadata: null,
        };
    }

    const [datasets] = await db.execute(
        `
        SELECT
            d.id,
            d.user_id,
            d.analysis_id,
            d.name,
            d.original_filename,
            d.file_type,
            d.row_count,
            d.column_count,
            d.status,
            d.processing_stage,
            d.created_at,

            a.name AS analysis_name

        FROM datasets d

        LEFT JOIN analyses a
            ON a.id = d.analysis_id

        WHERE d.analysis_id = ?
          AND d.user_id = ?

        ORDER BY d.id DESC

        LIMIT 1
        `,
        [
            analysisId,
            userId,
        ]
    );

    if (
        !datasets ||
        datasets.length === 0
    ) {
        return {
            success: false,
            reason: "dataset_not_found",
            dataset: null,
            eda: null,
            metadata: null,
        };
    }

    const dataset =
        datasets[0];

    const [results] = await db.execute(
        `
        SELECT
            id,
            dataset_id,
            analysis_type,
            result,
            created_at,
            updated_at

        FROM dataset_analysis

        WHERE dataset_id = ?
          AND analysis_type = 'eda'

        ORDER BY id DESC

        LIMIT 1
        `,
        [dataset.id]
    );

    if (
        !results ||
        results.length === 0
    ) {
        return {
            success: false,
            reason: "eda_not_found",
            dataset,
            eda: null,
            metadata: null,
        };
    }

    const record =
        results[0];

    const eda =
        parseEDAResult(
            record.result
        );

    return {
        success: true,

        reason: null,

        dataset,

        eda,

        metadata: {
            id:
                record.id,

            dataset_id:
                record.dataset_id,

            analysis_type:
                record.analysis_type,

            created_at:
                record.created_at,

            updated_at:
                record.updated_at,
        },
    };
}


// =====================================================
// GET EDA SUMMARY
// =====================================================
//
// Useful later for:
// - Dashboard
// - AI Analyst
// - RAG
// - Reports
//
// =====================================================

function getEDASummary(eda) {
    if (
        !eda ||
        typeof eda !== "object"
    ) {
        return null;
    }

    return {
        summary:
            eda.summary || null,

        missing_analysis:
            eda.missing_analysis || null,

        outlier_analysis:
            eda.outlier_analysis || null,

        cardinality_analysis:
            eda.cardinality_analysis || null,

        correlations:
            eda.correlations || null,

        insights:
            Array.isArray(eda.insights)
                ? eda.insights
                : [],
    };
}


// =====================================================
// EXPORTS
// =====================================================

module.exports = {
    getDatasetForUser,
    parseEDAResult,
    getEDAByDatasetId,
    getEDAByAnalysisId,
    getEDASummary,
};