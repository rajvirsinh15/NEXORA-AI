const db = require("../config/db");

const {
    logActivity,
} = require("../services/activityService");

// =====================================================
// HELPERS
// =====================================================

function toNullableInteger(value) {
    if (
        value === undefined ||
        value === null ||
        value === ""
    ) {
        return null;
    }

    const parsed =
        Number.parseInt(
            String(value),
            10
        );

    return Number.isInteger(parsed)
        ? parsed
        : null;
}

function normalizeString(value) {
    if (
        value === undefined ||
        value === null
    ) {
        return null;
    }

    const valueString =
        String(value).trim();

    return valueString === ""
        ? null
        : valueString;
}

function normalizeMetadata(
    metadata
) {
    if (
        metadata === undefined ||
        metadata === null
    ) {
        return null;
    }

    if (
        typeof metadata === "string"
    ) {
        try {
            JSON.parse(metadata);
            return metadata;
        } catch {
            return JSON.stringify({
                value: metadata,
            });
        }
    }

    try {
        return JSON.stringify(
            metadata
        );
    } catch {
        return JSON.stringify({
            value: String(metadata),
        });
    }
}

// =====================================================
// CREATE ANALYSIS
// =====================================================

exports.createAnalysis =
    async (req, res) => {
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

            const userId =
                toNullableInteger(
                    req.user.id
                );

            if (!userId) {
                return res.status(401).json({
                    success: false,
                    message:
                        "Invalid authenticated user.",
                });
            }

            // =================================================
            // REQUEST BODY
            // =================================================

            const {
                name,
                description,
                selected_goal,
                target_column,
                metadata,
            } = req.body || {};

            // =================================================
            // VALIDATE NAME
            // =================================================

            const analysisName =
                normalizeString(name);

            if (!analysisName) {
                return res.status(400).json({
                    success: false,
                    message:
                        "Analysis name is required.",
                });
            }

            // =================================================
            // PREPARE VALUES
            // =================================================

            const analysisDescription =
                normalizeString(
                    description
                );

            const selectedGoal =
                normalizeString(
                    selected_goal
                );

            const targetColumn =
                normalizeString(
                    target_column
                );

            const normalizedMetadata =
                normalizeMetadata(
                    metadata
                );

            // =================================================
            // CREATE ANALYSIS
            // =================================================

            const [result] =
                await db.query(
                    `
                    INSERT INTO analyses
                    (
                        user_id,
                        name,
                        description,
                        status,
                        current_stage,
                        selected_goal,
                        detected_task,
                        target_column,
                        metadata
                    )
                    VALUES
                    (
                        ?,
                        ?,
                        ?,
                        'created',
                        'created',
                        ?,
                        NULL,
                        ?,
                        ?
                    )
                    `,
                    [
                        userId,
                        analysisName,
                        analysisDescription,
                        selectedGoal,
                        targetColumn,
                        normalizedMetadata,
                    ]
                );

            const analysisId =
                result.insertId;

            // =================================================
            // FETCH CREATED ANALYSIS
            // =================================================

            const [rows] =
                await db.query(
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

            if (
                !rows ||
                rows.length === 0
            ) {
                throw new Error(
                    "Analysis was created but could not be retrieved."
                );
            }

            const analysis =
                rows[0];

            // =================================================
            // ACTIVITY LOG
            // =================================================

            try {
                await logActivity({
                    userId,
                    analysisId,
                    activityType:
                        "analysis_created",
                    title:
                        "Analysis created",
                    description:
                        `Analysis "${analysisName}" was created.`,
                    metadata: {
                        selected_goal:
                            selectedGoal,
                        target_column:
                            targetColumn,
                    },
                });
            } catch (
                activityError
            ) {
                // Activity logging must not
                // make analysis creation fail.
                console.error(
                    "⚠️ Analysis activity logging failed:",
                    activityError
                );
            }

            // =================================================
            // SUCCESS
            // =================================================

            return res.status(201).json({
                success: true,

                message:
                    "Analysis created successfully.",

                analysis: {
                    id:
                        analysis.id,

                    user_id:
                        analysis.user_id,

                    name:
                        analysis.name,

                    description:
                        analysis.description,

                    status:
                        analysis.status,

                    current_stage:
                        analysis.current_stage,

                    selected_goal:
                        analysis.selected_goal,

                    detected_task:
                        analysis.detected_task,

                    target_column:
                        analysis.target_column,

                    metadata:
                        parseMetadata(
                            analysis.metadata
                        ),

                    created_at:
                        analysis.created_at,

                    updated_at:
                        analysis.updated_at,
                },
            });
        } catch (error) {
            console.error(
                "❌ CREATE ANALYSIS ERROR:",
                error
            );

            return res.status(500).json({
                success: false,

                message:
                    "Failed to create analysis.",

                error:
                    process.env.NODE_ENV ===
                    "development"
                        ? error.message
                        : undefined,
            });
        }
    };

// =====================================================
// GET USER ANALYSES
// =====================================================

exports.getAnalyses =
    async (req, res) => {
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

            const userId =
                toNullableInteger(
                    req.user.id
                );

            if (!userId) {
                return res.status(401).json({
                    success: false,
                    message:
                        "Invalid authenticated user.",
                });
            }

            // =================================================
            // FETCH ANALYSES
            // =================================================

            const [analyses] =
                await db.query(
                    `
                    SELECT
                        a.id,
                        a.user_id,
                        a.name,
                        a.description,
                        a.status,
                        a.current_stage,
                        a.selected_goal,
                        a.detected_task,
                        a.target_column,
                        a.metadata,
                        a.created_at,
                        a.updated_at,
                        COUNT(d.id) AS dataset_count
                    FROM analyses a
                    LEFT JOIN datasets d
                        ON d.analysis_id = a.id
                    WHERE a.user_id = ?
                    GROUP BY
                        a.id,
                        a.user_id,
                        a.name,
                        a.description,
                        a.status,
                        a.current_stage,
                        a.selected_goal,
                        a.detected_task,
                        a.target_column,
                        a.metadata,
                        a.created_at,
                        a.updated_at
                    ORDER BY
                        a.updated_at DESC,
                        a.created_at DESC
                    `,
                    [userId]
                );

            const normalizedAnalyses =
                analyses.map(
                    (analysis) => ({
                        id:
                            analysis.id,

                        user_id:
                            analysis.user_id,

                        name:
                            analysis.name,

                        description:
                            analysis.description,

                        status:
                            analysis.status,

                        current_stage:
                            analysis.current_stage,

                        selected_goal:
                            analysis.selected_goal,

                        detected_task:
                            analysis.detected_task,

                        target_column:
                            analysis.target_column,

                        metadata:
                            parseMetadata(
                                analysis.metadata
                            ),

                        dataset_count:
                            Number(
                                analysis.dataset_count ||
                                0
                            ),

                        created_at:
                            analysis.created_at,

                        updated_at:
                            analysis.updated_at,
                    })
                );

            // =================================================
            // SUCCESS
            // =================================================

            return res.json({
                success: true,

                count:
                    normalizedAnalyses.length,

                analyses:
                    normalizedAnalyses,
            });
        } catch (error) {
            console.error(
                "❌ GET ANALYSES ERROR:",
                error
            );

            return res.status(500).json({
                success: false,

                message:
                    "Failed to fetch analyses.",

                error:
                    process.env.NODE_ENV ===
                    "development"
                        ? error.message
                        : undefined,
            });
        }
    };

// =====================================================
// GET SINGLE ANALYSIS
// =====================================================

exports.getAnalysis =
    async (req, res) => {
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

            const userId =
                toNullableInteger(
                    req.user.id
                );

            const analysisId =
                toNullableInteger(
                    req.params.id
                );

            if (!userId) {
                return res.status(401).json({
                    success: false,
                    message:
                        "Invalid authenticated user.",
                });
            }

            if (!analysisId) {
                return res.status(400).json({
                    success: false,
                    message:
                        "Analysis ID is required.",
                });
            }

            // =================================================
            // FETCH ANALYSIS
            // =================================================

            const [rows] =
                await db.query(
                    `
                    SELECT
                        a.id,
                        a.user_id,
                        a.name,
                        a.description,
                        a.status,
                        a.current_stage,
                        a.selected_goal,
                        a.detected_task,
                        a.target_column,
                        a.metadata,
                        a.created_at,
                        a.updated_at
                    FROM analyses a
                    WHERE a.id = ?
                    AND a.user_id = ?
                    LIMIT 1
                    `,
                    [
                        analysisId,
                        userId,
                    ]
                );

            if (
                !rows ||
                rows.length === 0
            ) {
                return res.status(404).json({
                    success: false,
                    message:
                        "Analysis not found.",
                });
            }

            const analysis =
                rows[0];

            // =================================================
            // DATASET SUMMARY
            // =================================================

            const [datasets] =
                await db.query(
                    `
                    SELECT
                        id,
                        name,
                        original_filename,
                        file_type,
                        mime_type,
                        file_size,
                        status,
                        processing_stage,
                        row_count,
                        column_count,
                        quality_score,
                        created_at,
                        updated_at
                    FROM datasets
                    WHERE analysis_id = ?
                    AND user_id = ?
                    ORDER BY created_at DESC
                    `,
                    [
                        analysisId,
                        userId,
                    ]
                );

            // =================================================
            // ACTIVITY SUMMARY
            // =================================================

            const [activityRows] =
                await db.query(
                    `
                    SELECT
                        id,
                        activity_type,
                        title,
                        description,
                        metadata,
                        created_at
                    FROM activities
                    WHERE analysis_id = ?
                    AND user_id = ?
                    ORDER BY created_at DESC
                    LIMIT 50
                    `,
                    [
                        analysisId,
                        userId,
                    ]
                );

            // =================================================
            // SUCCESS
            // =================================================

            return res.json({
                success: true,

                analysis: {
                    id:
                        analysis.id,

                    user_id:
                        analysis.user_id,

                    name:
                        analysis.name,

                    description:
                        analysis.description,

                    status:
                        analysis.status,

                    current_stage:
                        analysis.current_stage,

                    selected_goal:
                        analysis.selected_goal,

                    detected_task:
                        analysis.detected_task,

                    target_column:
                        analysis.target_column,

                    metadata:
                        parseMetadata(
                            analysis.metadata
                        ),

                    created_at:
                        analysis.created_at,

                    updated_at:
                        analysis.updated_at,
                },

                datasets,

                activities:
                    activityRows.map(
                        (activity) => ({
                            id:
                                activity.id,

                            activity_type:
                                activity.activity_type,

                            title:
                                activity.title,

                            description:
                                activity.description,

                            metadata:
                                parseMetadata(
                                    activity.metadata
                                ),

                            created_at:
                                activity.created_at,
                        })
                    ),
            });
        } catch (error) {
            console.error(
                "❌ GET ANALYSIS ERROR:",
                error
            );

            return res.status(500).json({
                success: false,

                message:
                    "Failed to fetch analysis.",

                error:
                    process.env.NODE_ENV ===
                    "development"
                        ? error.message
                        : undefined,
            });
        }
    };

// =====================================================
// UPDATE ANALYSIS STAGE
// =====================================================

exports.updateAnalysisStage =
    async (req, res) => {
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

            const userId =
                toNullableInteger(
                    req.user.id
                );

            const analysisId =
                toNullableInteger(
                    req.params.id
                );

            if (!userId) {
                return res.status(401).json({
                    success: false,
                    message:
                        "Invalid authenticated user.",
                });
            }

            if (!analysisId) {
                return res.status(400).json({
                    success: false,
                    message:
                        "Analysis ID is required.",
                });
            }

            const {
                current_stage,
                status,
                selected_goal,
                detected_task,
                target_column,
            } = req.body || {};

            const updates = [];
            const params = [];

            // -------------------------------------------------
            // Allowed fields only
            // -------------------------------------------------

            if (
                current_stage !==
                undefined
            ) {
                const stage =
                    normalizeString(
                        current_stage
                    );

                if (stage) {
                    updates.push(
                        "current_stage = ?"
                    );

                    params.push(stage);
                }
            }

            if (
                status !==
                undefined
            ) {
                const normalizedStatus =
                    normalizeString(
                        status
                    );

                if (
                    normalizedStatus
                ) {
                    updates.push(
                        "status = ?"
                    );

                    params.push(
                        normalizedStatus
                    );
                }
            }

            if (
                selected_goal !==
                undefined
            ) {
                updates.push(
                    "selected_goal = ?"
                );

                params.push(
                    normalizeString(
                        selected_goal
                    )
                );
            }

            if (
                detected_task !==
                undefined
            ) {
                updates.push(
                    "detected_task = ?"
                );

                params.push(
                    normalizeString(
                        detected_task
                    )
                );
            }

            if (
                target_column !==
                undefined
            ) {
                updates.push(
                    "target_column = ?"
                );

                params.push(
                    normalizeString(
                        target_column
                    )
                );
            }

            if (
                updates.length === 0
            ) {
                return res.status(400).json({
                    success: false,
                    message:
                        "No analysis fields were provided for update.",
                });
            }

            // -------------------------------------------------
            // Update
            // -------------------------------------------------

            params.push(
                analysisId,
                userId
            );

            const [result] =
                await db.query(
                    `
                    UPDATE analyses
                    SET
                        ${updates.join(",\n                        ")},
                        updated_at = CURRENT_TIMESTAMP
                    WHERE id = ?
                    AND user_id = ?
                    `,
                    params
                );

            if (
                result.affectedRows === 0
            ) {
                return res.status(404).json({
                    success: false,
                    message:
                        "Analysis not found.",
                });
            }

            // =================================================
            // ACTIVITY
            // =================================================

            try {
                await logActivity({
                    userId,
                    analysisId,
                    activityType:
                        "analysis_updated",
                    title:
                        "Analysis updated",
                    description:
                        "Analysis configuration or stage was updated.",
                    metadata: {
                        current_stage:
                            current_stage ??
                            null,

                        status:
                            status ??
                            null,

                        selected_goal:
                            selected_goal ??
                            null,

                        detected_task:
                            detected_task ??
                            null,

                        target_column:
                            target_column ??
                            null,
                    },
                });
            } catch (
                activityError
            ) {
                console.error(
                    "⚠️ Analysis update activity logging failed:",
                    activityError
                );
            }

            // =================================================
            // RETURN UPDATED ANALYSIS
            // =================================================

            const [rows] =
                await db.query(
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

            return res.json({
                success: true,

                message:
                    "Analysis updated successfully.",

                analysis:
                    rows[0] || null,
            });
        } catch (error) {
            console.error(
                "❌ UPDATE ANALYSIS ERROR:",
                error
            );

            return res.status(500).json({
                success: false,

                message:
                    "Failed to update analysis.",

                error:
                    process.env.NODE_ENV ===
                    "development"
                        ? error.message
                        : undefined,
            });
        }
    };

// =====================================================
// DELETE ANALYSIS
// =====================================================

exports.deleteAnalysis =
    async (req, res) => {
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

            const userId =
                toNullableInteger(
                    req.user.id
                );

            const analysisId =
                toNullableInteger(
                    req.params.id
                );

            if (!userId) {
                return res.status(401).json({
                    success: false,
                    message:
                        "Invalid authenticated user.",
                });
            }

            if (!analysisId) {
                return res.status(400).json({
                    success: false,
                    message:
                        "Analysis ID is required.",
                });
            }

            // =================================================
            // CHECK ANALYSIS
            // =================================================

            const [rows] =
                await db.query(
                    `
                    SELECT
                        id,
                        name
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

            if (
                !rows ||
                rows.length === 0
            ) {
                return res.status(404).json({
                    success: false,
                    message:
                        "Analysis not found.",
                });
            }

            const analysisName =
                rows[0].name;

            // =================================================
            // DELETE
            // =================================================

            await db.query(
                `
                DELETE FROM analyses
                WHERE id = ?
                AND user_id = ?
                `,
                [
                    analysisId,
                    userId,
                ]
            );

            return res.json({
                success: true,

                message:
                    "Analysis deleted successfully.",

                analysis: {
                    id:
                        analysisId,

                    name:
                        analysisName,
                },
            });
        } catch (error) {
            console.error(
                "❌ DELETE ANALYSIS ERROR:",
                error
            );

            return res.status(500).json({
                success: false,

                message:
                    "Failed to delete analysis.",

                error:
                    process.env.NODE_ENV ===
                    "development"
                        ? error.message
                        : undefined,
            });
        }
    };

// =====================================================
// PARSE METADATA
// =====================================================

function parseMetadata(
    metadata
) {
    if (
        metadata === undefined ||
        metadata === null ||
        metadata === ""
    ) {
        return null;
    }

    if (
        typeof metadata === "object"
    ) {
        return metadata;
    }

    try {
        return JSON.parse(
            metadata
        );
    } catch {
        return metadata;
    }
}