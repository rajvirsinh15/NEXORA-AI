const {
    getEDAByDatasetId,
    getEDAByAnalysisId,
} = require("../services/edaService");

// =====================================================
// GET EDA BY DATASET
// =====================================================
//
// GET /api/eda/:datasetId
//
// Example:
// GET /api/eda/10
//
// =====================================================

async function getEDA(req, res) {
    try {
        // -------------------------------------------------
        // AUTHENTICATION
        // -------------------------------------------------

        if (!req.user || !req.user.id) {
            return res.status(401).json({
                success: false,
                message: "Authentication required.",
            });
        }

        const userId =
            Number(req.user.id);

        const datasetId =
            Number(req.params.datasetId);

        // -------------------------------------------------
        // VALIDATE DATASET ID
        // -------------------------------------------------

        if (
            !Number.isInteger(datasetId) ||
            datasetId <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid dataset ID.",
            });
        }

        // -------------------------------------------------
        // GET EDA FROM SERVICE
        // -------------------------------------------------

        const result =
            await getEDAByDatasetId(
                datasetId,
                userId
            );

        // -------------------------------------------------
        // DATASET NOT FOUND
        // -------------------------------------------------

        if (
            result.reason ===
            "dataset_not_found"
        ) {
            return res.status(404).json({
                success: false,
                message:
                    "Dataset not found or access denied.",
            });
        }

        // -------------------------------------------------
        // EDA NOT FOUND
        // -------------------------------------------------

        if (
            result.reason ===
            "eda_not_found"
        ) {
            return res.status(404).json({
                success: false,
                message:
                    "EDA results not found for this dataset.",

                dataset: result.dataset
                    ? {
                        id:
                            result.dataset.id,

                        name:
                            result.dataset.name,

                        analysis_id:
                            result.dataset.analysis_id,

                        analysis_name:
                            result.dataset.analysis_name,
                    }
                    : null,
            });
        }

        // -------------------------------------------------
        // SUCCESS
        // -------------------------------------------------

        return res.status(200).json({
            success: true,

            message:
                "EDA retrieved successfully.",

            dataset: {
                id:
                    result.dataset.id,

                user_id:
                    result.dataset.user_id,

                analysis_id:
                    result.dataset.analysis_id,

                analysis_name:
                    result.dataset.analysis_name,

                name:
                    result.dataset.name,

                original_filename:
                    result.dataset.original_filename,

                file_type:
                    result.dataset.file_type,

                row_count:
                    result.dataset.row_count,

                column_count:
                    result.dataset.column_count,

                status:
                    result.dataset.status,

                processing_stage:
                    result.dataset.processing_stage,

                created_at:
                    result.dataset.created_at,
            },

            eda_metadata:
                result.metadata,

            eda:
                result.eda,
        });

    } catch (error) {
        console.error(
            "❌ Get EDA Error:",
            error
        );

        return res.status(500).json({
            success: false,

            message:
                "Failed to retrieve EDA results.",

            error:
                process.env.NODE_ENV ===
                "development"
                    ? error.message
                    : undefined,
        });
    }
}


// =====================================================
// GET EDA BY ANALYSIS
// =====================================================
//
// GET /api/eda/analysis/:analysisId
//
// Example:
// GET /api/eda/analysis/3
//
// =====================================================

async function getEDAByAnalysis(req, res) {
    try {
        // -------------------------------------------------
        // AUTHENTICATION
        // -------------------------------------------------

        if (!req.user || !req.user.id) {
            return res.status(401).json({
                success: false,
                message: "Authentication required.",
            });
        }

        const userId =
            Number(req.user.id);

        const analysisId =
            Number(req.params.analysisId);

        // -------------------------------------------------
        // VALIDATE ANALYSIS ID
        // -------------------------------------------------

        if (
            !Number.isInteger(analysisId) ||
            analysisId <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid analysis ID.",
            });
        }

        // -------------------------------------------------
        // GET EDA FROM SERVICE
        // -------------------------------------------------

        const result =
            await getEDAByAnalysisId(
                analysisId,
                userId
            );

        // -------------------------------------------------
        // DATASET NOT FOUND
        // -------------------------------------------------

        if (
            result.reason ===
            "dataset_not_found"
        ) {
            return res.status(404).json({
                success: false,
                message:
                    "Analysis not found, access denied, or no dataset is linked to this analysis.",
            });
        }

        // -------------------------------------------------
        // EDA NOT FOUND
        // -------------------------------------------------

        if (
            result.reason ===
            "eda_not_found"
        ) {
            return res.status(404).json({
                success: false,
                message:
                    "EDA results not found for this analysis.",

                analysis: result.dataset
                    ? {
                        id:
                            result.dataset.analysis_id,

                        name:
                            result.dataset.analysis_name,

                        dataset_id:
                            result.dataset.id,

                        dataset_name:
                            result.dataset.name,
                    }
                    : null,
            });
        }

        // -------------------------------------------------
        // INVALID ID
        // -------------------------------------------------

        if (
            result.reason ===
            "invalid_id"
        ) {
            return res.status(400).json({
                success: false,
                message:
                    "Invalid analysis ID.",
            });
        }

        // -------------------------------------------------
        // SUCCESS
        // -------------------------------------------------

        return res.status(200).json({
            success: true,

            message:
                "EDA retrieved successfully.",

            analysis: {
                id:
                    result.dataset.analysis_id,

                name:
                    result.dataset.analysis_name,
            },

            dataset: {
                id:
                    result.dataset.id,

                user_id:
                    result.dataset.user_id,

                analysis_id:
                    result.dataset.analysis_id,

                analysis_name:
                    result.dataset.analysis_name,

                name:
                    result.dataset.name,

                original_filename:
                    result.dataset.original_filename,

                file_type:
                    result.dataset.file_type,

                row_count:
                    result.dataset.row_count,

                column_count:
                    result.dataset.column_count,

                status:
                    result.dataset.status,

                processing_stage:
                    result.dataset.processing_stage,

                created_at:
                    result.dataset.created_at,
            },

            eda_metadata:
                result.metadata,

            eda:
                result.eda,
        });

    } catch (error) {
        console.error(
            "❌ Get EDA By Analysis Error:",
            error
        );

        return res.status(500).json({
            success: false,

            message:
                "Failed to retrieve EDA results for this analysis.",

            error:
                process.env.NODE_ENV ===
                "development"
                    ? error.message
                    : undefined,
        });
    }
}


// =====================================================
// EXPORTS
// =====================================================

module.exports = {
    getEDA,
    getEDAByAnalysis,
};