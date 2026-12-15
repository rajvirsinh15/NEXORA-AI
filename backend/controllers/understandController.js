/**
 * ============================================================
 * NEXORA AI - UNDERSTAND DATASET CONTROLLER
 * ============================================================
 *
 * Responsibility:
 *
 * - Authenticate analysis ownership
 * - Find datasets belonging to an analysis
 * - Read the original uploaded dataset
 * - Run the universal Data Intelligence Engine
 * - Persist deterministic understanding results
 * - Persist EDA results
 * - Update analysis stage
 * - Update dataset status
 * - Create activity records
 * - Return deterministic dataset understanding
 *
 * IMPORTANT:
 *
 * This controller does NOT calculate statistics itself.
 *
 * All deterministic calculations are delegated to:
 *
 * backend/core/data/dataReader.js
 * backend/core/data/dataEngine.js
 *
 * Persistence is delegated to:
 *
 * backend/services/understandingPersistenceService.js
 *
 * ============================================================
 */

const db = require("../config/db");

const {
    resolveFilePath,
    readDataset,
} = require("../core/data/dataReader");

const {
    analyzeDataset,
} = require("../core/data/dataEngine");

const {
    persistUnderstanding,
    persistEDA,
} = require("../services/understandingPersistenceService");

const {
    logActivity,
} = require("../services/activityService");


// ============================================================
// GET ANALYSIS
// ============================================================

async function getUserAnalysis(
    analysisId,
    userId
) {
    const [rows] = await db.query(
        `
        SELECT
            id,
            user_id,
            name,
            description,
            status,
            current_stage,
            selected_goal,
            detected_task,
            target_column,
            metadata,
            created_at,
            updated_at
        FROM analyses
        WHERE id = ?
        AND user_id = ?
        LIMIT 1
        `,
        [
            analysisId,
            userId,
        ]
    );

    return rows.length
        ? rows[0]
        : null;
}


// ============================================================
// GET DATASETS FOR ANALYSIS
// ============================================================

async function getAnalysisDatasets(
    analysisId,
    userId
) {
    const [rows] = await db.query(
        `
        SELECT
            d.*
        FROM datasets d
        INNER JOIN analyses a
            ON a.id = d.analysis_id
        WHERE d.analysis_id = ?
        AND d.user_id = ?
        AND a.user_id = ?
        ORDER BY d.created_at DESC
        `,
        [
            analysisId,
            userId,
            userId,
        ]
    );

    return rows;
}


// ============================================================
// SELECT PRIMARY DATASET
// ============================================================

function selectPrimaryDataset(
    datasets
) {
    if (
        !Array.isArray(datasets) ||
        datasets.length === 0
    ) {
        return null;
    }

    /*
     * For the current architecture the latest
     * dataset attached to the analysis is used.
     *
     * Future support can include:
     * - multiple datasets
     * - joins
     * - relationships
     * - multi-table analysis
     */

    return datasets[0];
}


// ============================================================
// SAFE INTEGER
// ============================================================

function toInteger(value) {
    const number =
        Number(value);

    if (
        !Number.isInteger(number) ||
        number <= 0
    ) {
        return null;
    }

    return number;
}


// ============================================================
// BUILD UNDERSTANDING SUMMARY
// ============================================================

function buildUnderstandingSummary(
    dataset,
    analysis
) {
    const overview =
        analysis?.overview || {};

    const profile =
        analysis?.profile || {};

    const quality =
        analysis?.quality || {};

    const correlations =
        analysis?.correlations || {};

    const visualization =
        analysis?.visualization || {};

    const eda =
        analysis?.eda || {};


    return {

        // ----------------------------------------------------
        // DATASET
        // ----------------------------------------------------

        dataset: {
            id:
                dataset.id,

            name:
                dataset.name,

            original_filename:
                dataset.original_filename,

            file_type:
                dataset.file_type,

            file_size:
                dataset.file_size,
        },


        // ----------------------------------------------------
        // OVERVIEW
        // ----------------------------------------------------

        overview: {
            rows:
                overview.rows || 0,

            columns:
                overview.columns || 0,

            numeric_columns:
                overview.numeric_columns || 0,

            categorical_columns:
                overview.categorical_columns || 0,

            text_columns:
                overview.text_columns || 0,

            identifier_columns:
                overview.identifier_columns || 0,

            empty_columns:
                overview.empty_columns || 0,
        },


        // ----------------------------------------------------
        // QUALITY
        // ----------------------------------------------------

        quality: {
            total_cells:
                quality.total_cells || 0,

            missing_values:
                quality.missing_values || 0,

            missing_percentage:
                quality.missing_percentage || 0,

            duplicate_rows:
                quality.duplicate_rows || 0,

            duplicate_percentage:
                quality.duplicate_percentage || 0,

            quality_score:
                quality.quality_score || 0,

            status:
                quality.status || "unknown",
        },


        // ----------------------------------------------------
        // COLUMNS
        // ----------------------------------------------------

        columns: {
            numeric:
                profile.numeric_columns || [],

            categorical:
                profile.categorical_columns || [],

            text:
                profile.text_columns || [],

            identifier:
                profile.identifier_columns || [],

            empty:
                profile.empty_columns || [],
        },


        // ----------------------------------------------------
        // CORRELATIONS
        // ----------------------------------------------------

        correlations: {
            strong:
                correlations.strong_correlations || [],

            strongest:
                correlations.strongest_correlation || null,
        },


        // ----------------------------------------------------
        // VISUALIZATION
        // ----------------------------------------------------

        visualization: {
            recommendations:
                visualization.top_recommendations || [],
        },


        // ----------------------------------------------------
        // EDA
        // ----------------------------------------------------

        eda: {
            summary:
                eda.summary || null,

            numeric_analysis:
                eda.numeric_analysis || [],

            categorical_analysis:
                eda.categorical_analysis || [],

            missing_analysis:
                eda.missing_analysis || null,

            cardinality_analysis:
                eda.cardinality_analysis || [],

            outlier_analysis:
                eda.outlier_analysis || null,

            insights:
                eda.insights || [],
        },


        // ----------------------------------------------------
        // INSIGHTS
        // ----------------------------------------------------

        insights:
            Array.isArray(
                analysis?.insights
            )
                ? analysis.insights
                : [],
    };
}


// ============================================================
// UNDERSTAND DATASET
// ============================================================
//
// POST /api/understand/:analysisId
//
// Example:
//
// POST /api/understand/3
//
// ============================================================

exports.understandDataset =
    async (
        req,
        res
    ) => {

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
            // ANALYSIS ID
            // =================================================

            const analysisId =
                toInteger(
                    req.params.analysisId
                );

            if (!analysisId) {
                return res.status(400).json({
                    success: false,
                    message:
                        "Valid analysis ID is required.",
                });
            }


            // =================================================
            // GET ANALYSIS
            // =================================================

            const analysis =
                await getUserAnalysis(
                    analysisId,
                    req.user.id
                );

            if (!analysis) {
                return res.status(404).json({
                    success: false,
                    message:
                        "Analysis not found.",
                });
            }


            // =================================================
            // GET DATASETS
            // =================================================

            const datasets =
                await getAnalysisDatasets(
                    analysisId,
                    req.user.id
                );

            if (
                !datasets ||
                datasets.length === 0
            ) {
                return res.status(400).json({
                    success: false,
                    message:
                        "No dataset is attached to this analysis.",
                });
            }


            // =================================================
            // PRIMARY DATASET
            // =================================================

            const dataset =
                selectPrimaryDataset(
                    datasets
                );

            if (!dataset) {
                return res.status(400).json({
                    success: false,
                    message:
                        "Unable to select a dataset for understanding.",
                });
            }


            // =================================================
            // RESOLVE FILE
            // =================================================

            const filePath =
                resolveFilePath(
                    dataset.storage_path
                );


            // =================================================
            // READ DATASET
            // =================================================
            //
            // Understanding happens BEFORE cleaning.
            //
            // Therefore the original uploaded dataset
            // is intentionally analyzed here.
            //
            // =================================================

            const records =
                readDataset(
                    filePath
                );

            if (
                !Array.isArray(records) ||
                records.length === 0
            ) {
                return res.status(400).json({
                    success: false,
                    message:
                        "Dataset contains no usable records.",
                });
            }


            // =================================================
            // RUN UNIVERSAL DATA ENGINE
            // =================================================

            console.log(
                `🔍 Understanding dataset #${dataset.id} for analysis #${analysisId}...`
            );

            const result =
                analyzeDataset(
                    records
                );


            // =================================================
            // VERIFY EDA RESULT
            // =================================================

            if (!result.eda) {
                throw new Error(
                    "EDA result was not generated by the Data Intelligence Engine."
                );
            }


            // =================================================
            // PERSIST UNDERSTANDING
            // =================================================
            //
            // Saves:
            //
            // - profile
            // - quality
            // - correlation
            // - ai_insight
            // - dataset columns
            // - quality summary
            // - visualization recommendations
            //
            // =================================================

            console.log(
                `💾 Persisting understanding for dataset #${dataset.id}...`
            );

            const understandingPersistence =
                await persistUnderstanding({
                    datasetId:
                        dataset.id,

                    understanding:
                        result,
                });


            // =================================================
            // PERSIST EDA
            // =================================================
            //
            // EDA is stored independently as:
            //
            // dataset_analysis.analysis_type = 'eda'
            //
            // This allows future:
            //
            // - ML
            // - statistics
            // - preprocessing
            // - experiments
            //
            // to coexist without overwriting EDA.
            //
            // =================================================

            console.log(
                `📊 Persisting EDA for dataset #${dataset.id}...`
            );

            const edaPersistence =
                await persistEDA({
                    datasetId:
                        dataset.id,

                    eda:
                        result.eda,
                });


            // =================================================
            // BUILD COMPACT SUMMARY
            // =================================================

            const summary =
                buildUnderstandingSummary(
                    dataset,
                    result
                );


            // =================================================
            // UPDATE ANALYSIS STAGE
            // =================================================

            try {

                await db.query(
                    `
                    UPDATE analyses
                    SET
                        current_stage = ?,
                        status = ?,
                        updated_at = CURRENT_TIMESTAMP
                    WHERE id = ?
                    AND user_id = ?
                    `,
                    [
                        "understood",
                        "active",
                        analysisId,
                        req.user.id,
                    ]
                );

            } catch (
                stageError
            ) {

                console.error(
                    "⚠️ Unable to update analysis stage:",
                    stageError.message
                );
            }


            // =================================================
            // UPDATE DATASET STATUS
            // =================================================

            try {

                await db.query(
                    `
                    UPDATE datasets
                    SET
                        status = ?,
                        processing_stage = ?
                    WHERE id = ?
                    AND user_id = ?
                    `,
                    [
                        "analyzed",
                        "understanding_completed",
                        dataset.id,
                        req.user.id,
                    ]
                );

            } catch (
                datasetUpdateError
            ) {

                console.error(
                    "⚠️ Unable to update dataset status:",
                    datasetUpdateError.message
                );
            }


            // =================================================
            // ACTIVITY
            // =================================================

            try {

                await logActivity({

                    userId:
                        req.user.id,

                    analysisId:
                        analysisId,

                    datasetId:
                        dataset.id,

                    activityType:
                        "dataset_understood",

                    title:
                        "Dataset understood",

                    description:
                        `NEXORA AI completed universal dataset understanding and EDA for ${dataset.name}.`,

                    metadata: {

                        rows:
                            result.overview?.rows || 0,

                        columns:
                            result.overview?.columns || 0,

                        quality_score:
                            result.quality?.quality_score || 0,

                        missing_values:
                            result.quality?.missing_values || 0,

                        duplicate_rows:
                            result.quality?.duplicate_rows || 0,

                        outliers:
                            result.eda
                                ?.outlier_analysis
                                ?.total_outliers || 0,

                        eda_persisted:
                            true,
                    },
                });

            } catch (
                activityError
            ) {

                console.error(
                    "⚠️ Unable to create understanding activity:",
                    activityError.message
                );
            }


            // =================================================
            // RESPONSE
            // =================================================

            return res.json({

                success: true,

                message:
                    "Dataset understanding and EDA completed successfully.",


                // ------------------------------------------------
                // ANALYSIS
                // ------------------------------------------------

                analysis: {

                    id:
                        analysis.id,

                    name:
                        analysis.name,

                    current_stage:
                        "understood",

                    status:
                        "active",
                },


                // ------------------------------------------------
                // DATASET
                // ------------------------------------------------

                dataset: {

                    id:
                        dataset.id,

                    name:
                        dataset.name,

                    original_filename:
                        dataset.original_filename,

                    file_type:
                        dataset.file_type,

                    row_count:
                        records.length,

                    column_count:
                        Object.keys(
                            records[0] || {}
                        ).length,
                },


                // ------------------------------------------------
                // PERSISTENCE
                // ------------------------------------------------

                persistence: {

                    understanding:
                        understandingPersistence,

                    eda:
                        edaPersistence,
                },


                // ------------------------------------------------
                // UNDERSTANDING
                // ------------------------------------------------

                understanding:
                    summary,


                // ------------------------------------------------
                // FULL ANALYSIS
                // ------------------------------------------------

                full_analysis:
                    result,
            });

        } catch (
            error
        ) {

            console.error(
                "❌ Understand Dataset Error:",
                error
            );

            return res.status(500).json({

                success: false,

                message:
                    error.message ||
                    "Failed to understand dataset.",
            });
        }
    };


// ============================================================
// END OF CONTROLLER
// ============================================================