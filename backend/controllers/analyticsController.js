const workspaceSource = require("../services/workspaceSource");
/**
 * NEXORA AI - Analytics Controller
 *
 * Responsibility:
 * - Authenticate the request
 * - Load the authenticated user's dataset
 * - Resolve the latest processed dataset version
 * - Delegate data analysis to the Data Intelligence Engine
 * - Return a stable API response
 *
 * Business/data calculations remain in backend/core/data/.
 *
 * Compatibility:
 * - Uses dataset_versions.storage_path when a saved version exists.
 * - Falls back to the legacy processed file only when
 *   no dataset_versions record exists.
 * - Never modifies the original uploaded dataset.
 */

const db = require("../config/db");
const path = require("path");

const {
    readDataset,
} = require("../core/data/dataReader");

const {
    analyzeDataset,
} = require("../core/data/dataEngine");


// =====================================================
// GET USER DATASET
// =====================================================

async function getUserDataset(id, userId) {
    const [rows] = await db.query(
        `
            SELECT *
            FROM datasets
            WHERE id = ?
              AND user_id = ?
            LIMIT 1
        `,
        [id, userId]
    );

    return rows.length ? rows[0] : null;
}


// =====================================================
// GET ANALYTICS
// =====================================================

exports.getAnalytics = async (req, res) => {

    try {

        // =================================================
        // AUTHENTICATION
        // =================================================

        if (!req.user) {

            return res.status(401).json({
                success: false,

                message:
                    "Authentication required.",
            });
        }


        // =================================================
        // DATASET ID
        // =================================================

        const datasetId = Number(req.params.id);

        const userId = Number(
            req.user.id ?? req.user.userId
        );


        if (
            !Number.isSafeInteger(datasetId) ||
            datasetId <= 0
        ) {

            return res.status(400).json({
                success: false,

                message:
                    "A valid dataset ID is required.",
            });
        }


        if (
            !Number.isSafeInteger(userId) ||
            userId <= 0
        ) {

            return res.status(401).json({
                success: false,

                message:
                    "Authenticated user information is missing.",
            });
        }


        // =================================================
        // GET USER DATASET
        // =================================================

        const dataset = await getUserDataset(
            datasetId,
            userId
        );


        if (!dataset) {

            return res.status(404).json({
                success: false,

                message:
                    "Dataset not found.",
            });
        }


        // =================================================
        // RESOLVE LATEST PROCESSED DATASET
        // =================================================

        const processedDataset =
            await workspaceSource(
                dataset,
                userId
            );


        // =================================================
        // READ PROCESSED DATASET
        // =================================================

        const records = readDataset(
            processedDataset.filePath
        );


        if (
            !Array.isArray(records) ||
            records.length === 0
        ) {

            return res.status(400).json({
                success: false,

                message:
                    "Processed dataset contains no records.",
            });
        }


        // =================================================
        // RUN DATA INTELLIGENCE ENGINE
        // =================================================

        const analysis = analyzeDataset(records);


        // =================================================
        // DATASET INFORMATION
        // =================================================

        const columns = Object.keys(
            records[0] || {}
        );

        const version = processedDataset.version;


        // =================================================
        // RESPONSE
        // =================================================

        return res.json({

            success: true,


            // =================================================
            // DATASET
            // =================================================

            dataset: {

                id:
                    dataset.id,

                name:
                    dataset.name,

                original_filename:
                    dataset.original_filename,

                processed_filename:
                    path.basename(
                        processedDataset.filePath
                    ),

                source: processedDataset.source,
                source_key: processedDataset.sourceKey,
                source_label: processedDataset.label,

                // Additional version information

                version_id:
                    version ? version.id : null,

                version_number:
                    version
                        ? version.version_number
                        : null,

                version_type:
                    version
                        ? version.version_type
                        : null,

                version_created_at:
                    version
                        ? version.created_at
                        : null,
            },


            // =================================================
            // OVERVIEW
            // =================================================

            overview: {

                rows:
                    analysis.overview.rows,

                columns:
                    analysis.overview.columns,

                numeric_columns:
                    analysis.overview.numeric_columns,

                categorical_columns:
                    analysis.overview.categorical_columns,

                text_columns:
                    analysis.overview.text_columns,

                identifier_columns:
                    analysis.overview.identifier_columns,

                empty_columns:
                    analysis.overview.empty_columns,

                quality_score:
                    analysis.quality.quality_score,
            },


            // =================================================
            // DATA QUALITY
            // =================================================

            data_quality: {

                total_cells:
                    analysis.quality.total_cells,

                missing_values:
                    analysis.quality.missing_values,

                missing_percentage:
                    analysis.quality.missing_percentage,

                duplicate_rows:
                    analysis.quality.duplicate_rows,

                duplicate_percentage:
                    analysis.quality.duplicate_percentage,

                quality_score:
                    analysis.quality.quality_score,

                status:
                    analysis.quality.status,

                missing_by_column:
                    analysis.quality.missing_by_column,
            },


            // =================================================
            // COLUMN TYPES
            // =================================================

            column_types: {

                numeric:
                    analysis.profile.numeric_columns,

                categorical:
                    analysis.profile.categorical_columns,

                text:
                    analysis.profile.text_columns,

                identifiers:
                    analysis.profile.identifier_columns,

                empty:
                    analysis.profile.empty_columns,
            },


            // =================================================
            // COLUMN ANALYSIS
            // =================================================

            columns:
                analysis.profile.columns,


            // =================================================
            // CORRELATIONS
            // =================================================

            correlations: {

                numeric_columns:
                    analysis.correlations.numeric_columns,

                matrix:
                    analysis.correlations.matrix,

                pairs:
                    analysis.correlations.pairs,

                strong_correlations:
                    analysis.correlations.strong_correlations,

                positive_correlations:
                    analysis.correlations.positive_correlations,

                negative_correlations:
                    analysis.correlations.negative_correlations,

                strongest_correlation:
                    analysis.correlations.strongest_correlation,
            },


            // =================================================
            // EXPLORATORY DATA ANALYSIS
            // =================================================

            eda: {

                summary:
                    analysis.eda.summary,

                numeric_analysis:
                    analysis.eda.numeric_analysis,

                categorical_analysis:
                    analysis.eda.categorical_analysis,

                missing_analysis:
                    analysis.eda.missing_analysis,

                cardinality_analysis:
                    analysis.eda.cardinality_analysis,

                outlier_analysis:
                    analysis.eda.outlier_analysis,

                correlations:
                    analysis.eda.correlations,

                insights:
                    analysis.eda.insights,
            },


            // =================================================
            // CHART RECOMMENDATIONS
            // =================================================

            charts:
                analysis.visualization.recommendations,


            // =================================================
            // VISUALIZATION INFORMATION
            // =================================================

            visualization: {

                numeric_columns:
                    analysis.visualization.numeric_columns,

                categorical_columns:
                    analysis.visualization.categorical_columns,

                date_columns:
                    analysis.visualization.date_columns,

                recommendations:
                    analysis.visualization.recommendations,

                top_recommendations:
                    analysis.visualization.top_recommendations,
            },


            // =================================================
            // DETERMINISTIC INSIGHTS
            // =================================================

            insights:
                analysis.insights,


            // =================================================
            // STATUS
            // =================================================

            analytics_status:
                "completed",

        });

    } catch (error) {

        console.error(
            "ANALYTICS ERROR:",
            error
        );


        const statusCode =
            Number.isInteger(error.statusCode)
                ? error.statusCode
                : 500;


        return res.status(statusCode).json({

            success: false,

            message:
                statusCode === 400 ||
                statusCode === 404
                    ? error.message
                    : "Dataset analytics failed.",

            ...(statusCode === 500
                ? {
                    error: error.message
                }
                : {}),
        });
    }
};


// =====================================================
// GENERATE ANALYTICS
// =====================================================

// Kept for compatibility with the existing route/API.
// Delegates to the same analytics pipeline.

exports.generateAnalytics = async (req, res) => {

    return exports.getAnalytics(
        req,
        res
    );
};