const db = require("../config/db");

// =====================================================
// NEXORA AI - DATASET VERSION HISTORY CONTROLLER
// =====================================================

// GET /api/preprocessing/:id/versions
//
// Returns all saved versions for a dataset owned
// by the authenticated user.
//
// Uses the existing dataset_versions table.
// =====================================================

exports.getDatasetVersions = async (req, res) => {
    try {
        const datasetId = Number(req.params.id);
        const userId = Number(
            req.user?.id ?? req.user?.userId
        );

        if (
            !Number.isSafeInteger(datasetId) ||
            datasetId <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: "A valid dataset ID is required.",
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

        // Verify dataset ownership.
        const [datasets] = await db.query(
            `SELECT id, user_id, name, original_filename
             FROM datasets
             WHERE id = ? AND user_id = ?
             LIMIT 1`,
            [datasetId, userId]
        );

        if (!datasets.length) {
            return res.status(404).json({
                success: false,
                message: "Dataset not found or access denied.",
            });
        }

        // Retrieve version history, newest first.
        const [versions] = await db.query(
            `SELECT
                id,
                dataset_id,
                user_id,
                version_number,
                version_type,
                filename,
                file_size,
                row_count,
                column_count,
                missing_values,
                duplicate_rows,
                processing_report,
                created_at
             FROM dataset_versions
             WHERE dataset_id = ?
               AND user_id = ?
             ORDER BY version_number DESC`,
            [datasetId, userId]
        );

        const formattedVersions = versions.map((version) => {
            let processingReport = version.processing_report;

            if (typeof processingReport === "string") {
                try {
                    processingReport = JSON.parse(
                        processingReport
                    );
                } catch (_) {
                    processingReport = null;
                }
            }

            return {
                id: version.id,
                version_number: version.version_number,
                version_type: version.version_type,
                filename: version.filename,
                file_size: Number(version.file_size || 0),
                row_count: Number(version.row_count || 0),
                column_count: Number(version.column_count || 0),
                missing_values: Number(
                    version.missing_values || 0
                ),
                duplicate_rows: Number(
                    version.duplicate_rows || 0
                ),
                created_at: version.created_at,
                processing_report: processingReport,
            };
        });

        return res.status(200).json({
            success: true,
            message: "Dataset version history retrieved successfully.",
            dataset: {
                id: datasets[0].id,
                name: datasets[0].name,
                original_filename:
                    datasets[0].original_filename,
            },
            total_versions: formattedVersions.length,
            versions: formattedVersions,
        });
    } catch (error) {
        console.error(
            "[Dataset Version History Error]",
            error
        );

        return res.status(500).json({
            success: false,
            message:
                "Failed to retrieve dataset version history.",
        });
    }
};