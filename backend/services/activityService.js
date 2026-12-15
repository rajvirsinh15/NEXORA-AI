const db = require("../config/db");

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

    const parsed = Number.parseInt(
        String(value),
        10
    );

    return Number.isInteger(parsed)
        ? parsed
        : null;
}

function normalizeMetadata(metadata) {
    if (
        metadata === undefined ||
        metadata === null
    ) {
        return null;
    }

    if (
        typeof metadata === "string"
    ) {
        return metadata;
    }

    try {
        return JSON.stringify(metadata);
    } catch (error) {
        return JSON.stringify({
            value: String(metadata),
        });
    }
}

function parseMetadata(metadata) {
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
        return JSON.parse(metadata);
    } catch (error) {
        return metadata;
    }
}

function normalizeActivityRow(row) {
    if (!row) {
        return null;
    }

    return {
        id: row.id,
        user_id: row.user_id,
        analysis_id: row.analysis_id,
        dataset_id: row.dataset_id,
        activity_type: row.activity_type,
        title: row.title,
        description: row.description,
        metadata: parseMetadata(
            row.metadata
        ),
        created_at: row.created_at,
    };
}

// =====================================================
// CREATE ACTIVITY
// =====================================================

async function logActivity({
    userId,
    analysisId = null,
    datasetId = null,
    activityType,
    title,
    description = null,
    metadata = null,
}) {
    if (!userId) {
        throw new Error(
            "userId is required to create an activity."
        );
    }

    if (!activityType) {
        throw new Error(
            "activityType is required."
        );
    }

    if (!title) {
        throw new Error(
            "title is required."
        );
    }

    const normalizedUserId =
        toNullableInteger(userId);

    const normalizedAnalysisId =
        toNullableInteger(analysisId);

    const normalizedDatasetId =
        toNullableInteger(datasetId);

    if (!normalizedUserId) {
        throw new Error(
            "Invalid userId."
        );
    }

    const normalizedMetadata =
        normalizeMetadata(metadata);

    const [result] = await db.query(
        `
        INSERT INTO activities
        (
            user_id,
            analysis_id,
            dataset_id,
            activity_type,
            title,
            description,
            metadata
        )
        VALUES (?, ?, ?, ?, ?, ?, ?)
        `,
        [
            normalizedUserId,
            normalizedAnalysisId,
            normalizedDatasetId,
            activityType,
            title,
            description,
            normalizedMetadata,
        ]
    );

    return getActivityById(
        result.insertId,
        normalizedUserId
    );
}

// =====================================================
// GET SINGLE ACTIVITY
// =====================================================

async function getActivityById(
    activityId,
    userId
) {
    const normalizedActivityId =
        toNullableInteger(activityId);

    const normalizedUserId =
        toNullableInteger(userId);

    if (
        !normalizedActivityId ||
        !normalizedUserId
    ) {
        return null;
    }

    const [rows] = await db.query(
        `
        SELECT
            id,
            user_id,
            analysis_id,
            dataset_id,
            activity_type,
            title,
            description,
            metadata,
            created_at
        FROM activities
        WHERE id = ?
        AND user_id = ?
        LIMIT 1
        `,
        [
            normalizedActivityId,
            normalizedUserId,
        ]
    );

    if (
        !rows ||
        rows.length === 0
    ) {
        return null;
    }

    return normalizeActivityRow(
        rows[0]
    );
}

// =====================================================
// GET USER ACTIVITIES
// =====================================================

async function getUserActivities({
    userId,
    analysisId = null,
    datasetId = null,
    activityType = null,
    limit = 20,
    offset = 0,
}) {
    const normalizedUserId =
        toNullableInteger(userId);

    if (!normalizedUserId) {
        throw new Error(
            "Invalid userId."
        );
    }

    // -------------------------------------------------
    // Validate pagination
    // -------------------------------------------------

    let safeLimit =
        toNullableInteger(limit);

    let safeOffset =
        toNullableInteger(offset);

    if (
        safeLimit === null ||
        safeLimit < 1
    ) {
        safeLimit = 20;
    }

    if (
        safeLimit > 100
    ) {
        safeLimit = 100;
    }

    if (
        safeOffset === null ||
        safeOffset < 0
    ) {
        safeOffset = 0;
    }

    // -------------------------------------------------
    // Build WHERE conditions
    // -------------------------------------------------

    const conditions = [
        "user_id = ?",
    ];

    const params = [
        normalizedUserId,
    ];

    const normalizedAnalysisId =
        toNullableInteger(analysisId);

    const normalizedDatasetId =
        toNullableInteger(datasetId);

    if (
        normalizedAnalysisId !== null
    ) {
        conditions.push(
            "analysis_id = ?"
        );

        params.push(
            normalizedAnalysisId
        );
    }

    if (
        normalizedDatasetId !== null
    ) {
        conditions.push(
            "dataset_id = ?"
        );

        params.push(
            normalizedDatasetId
        );
    }

    if (
        activityType !== undefined &&
        activityType !== null &&
        String(activityType).trim() !== ""
    ) {
        conditions.push(
            "activity_type = ?"
        );

        params.push(
            String(activityType).trim()
        );
    }

    const whereClause =
        conditions.join("\nAND ");

    // -------------------------------------------------
    // IMPORTANT:
    // LIMIT/OFFSET are validated integers and are
    // intentionally interpolated instead of passed
    // as prepared-statement parameters.
    // -------------------------------------------------

    const sql = `
        SELECT
            id,
            user_id,
            analysis_id,
            dataset_id,
            activity_type,
            title,
            description,
            metadata,
            created_at
        FROM activities
        WHERE ${whereClause}
        ORDER BY created_at DESC
        LIMIT ${safeLimit}
        OFFSET ${safeOffset}
    `;

    const [rows] = await db.query(
        sql,
        params
    );

    return rows.map(
        normalizeActivityRow
    );
}

// =====================================================
// GET ACTIVITY COUNT
// =====================================================

async function countUserActivities({
    userId,
    analysisId = null,
    datasetId = null,
    activityType = null,
}) {
    const normalizedUserId =
        toNullableInteger(userId);

    if (!normalizedUserId) {
        throw new Error(
            "Invalid userId."
        );
    }

    const conditions = [
        "user_id = ?",
    ];

    const params = [
        normalizedUserId,
    ];

    const normalizedAnalysisId =
        toNullableInteger(analysisId);

    const normalizedDatasetId =
        toNullableInteger(datasetId);

    if (
        normalizedAnalysisId !== null
    ) {
        conditions.push(
            "analysis_id = ?"
        );

        params.push(
            normalizedAnalysisId
        );
    }

    if (
        normalizedDatasetId !== null
    ) {
        conditions.push(
            "dataset_id = ?"
        );

        params.push(
            normalizedDatasetId
        );
    }

    if (
        activityType !== undefined &&
        activityType !== null &&
        String(activityType).trim() !== ""
    ) {
        conditions.push(
            "activity_type = ?"
        );

        params.push(
            String(activityType).trim()
        );
    }

    const whereClause =
        conditions.join("\nAND ");

    const [rows] = await db.query(
        `
        SELECT COUNT(*) AS total
        FROM activities
        WHERE ${whereClause}
        `,
        params
    );

    return Number(
        rows[0]?.total || 0
    );
}

// =====================================================
// GET ANALYSIS ACTIVITIES
// =====================================================

async function getAnalysisActivities(
    analysisId,
    userId
) {
    const normalizedAnalysisId =
        toNullableInteger(analysisId);

    const normalizedUserId =
        toNullableInteger(userId);

    if (
        !normalizedAnalysisId ||
        !normalizedUserId
    ) {
        return [];
    }

    const [rows] = await db.query(
        `
        SELECT
            id,
            user_id,
            analysis_id,
            dataset_id,
            activity_type,
            title,
            description,
            metadata,
            created_at
        FROM activities
        WHERE analysis_id = ?
        AND user_id = ?
        ORDER BY created_at DESC
        `,
        [
            normalizedAnalysisId,
            normalizedUserId,
        ]
    );

    return rows.map(
        normalizeActivityRow
    );
}

// =====================================================
// GET DATASET ACTIVITIES
// =====================================================

async function getDatasetActivities(
    datasetId,
    userId
) {
    const normalizedDatasetId =
        toNullableInteger(datasetId);

    const normalizedUserId =
        toNullableInteger(userId);

    if (
        !normalizedDatasetId ||
        !normalizedUserId
    ) {
        return [];
    }

    const [rows] = await db.query(
        `
        SELECT
            id,
            user_id,
            analysis_id,
            dataset_id,
            activity_type,
            title,
            description,
            metadata,
            created_at
        FROM activities
        WHERE dataset_id = ?
        AND user_id = ?
        ORDER BY created_at DESC
        `,
        [
            normalizedDatasetId,
            normalizedUserId,
        ]
    );

    return rows.map(
        normalizeActivityRow
    );
}

// =====================================================
// DELETE ACTIVITY
// =====================================================

async function deleteActivity(
    activityId,
    userId
) {
    const normalizedActivityId =
        toNullableInteger(activityId);

    const normalizedUserId =
        toNullableInteger(userId);

    if (
        !normalizedActivityId ||
        !normalizedUserId
    ) {
        return false;
    }

    const [result] = await db.query(
        `
        DELETE FROM activities
        WHERE id = ?
        AND user_id = ?
        `,
        [
            normalizedActivityId,
            normalizedUserId,
        ]
    );

    return (
        result.affectedRows > 0
    );
}

// =====================================================
// EXPORTS
// =====================================================

module.exports = {
    logActivity,
    getActivityById,
    getUserActivities,
    countUserActivities,
    getAnalysisActivities,
    getDatasetActivities,
    deleteActivity,
    normalizeActivityRow,
};