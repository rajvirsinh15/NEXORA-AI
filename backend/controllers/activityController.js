const {
    getActivityById,
    getUserActivities,
    getAnalysisActivities,
    getDatasetActivities,
    countUserActivities,
} = require("../services/activityService");


// ============================================================
// NEXORA AI - ACTIVITY CONTROLLER
// ============================================================
//
// Controller layer for the Activity API.
//
// Responsibilities:
//
// - Authenticate through verifyToken middleware
// - Read query parameters
// - Call activityService
// - Return consistent API responses
//
// IMPORTANT:
// This controller does NOT directly access MySQL.
// Database operations remain inside activityService.js.
//
// ============================================================


// ============================================================
// GET ALL USER ACTIVITIES
// ============================================================
//
// GET /api/activities
//
// Optional query parameters:
//
// ?analysis_id=1
// ?dataset_id=5
// ?activity_type=dataset_uploaded
// ?limit=50
// ?offset=0
//
// ============================================================

exports.getActivities = async (
    req,
    res
) => {
    try {

        // ----------------------------------------------------
        // AUTHENTICATION
        // ----------------------------------------------------

        if (
            !req.user ||
            !req.user.id
        ) {
            return res.status(401).json({
                success: false,
                message:
                    "Authentication required.",
            });
        }

        // ----------------------------------------------------
        // QUERY PARAMETERS
        // ----------------------------------------------------

        const {
            analysis_id,
            dataset_id,
            activity_type,
            limit,
            offset,
        } = req.query;

        // ----------------------------------------------------
        // FETCH ACTIVITIES
        // ----------------------------------------------------

        const activities =
            await getUserActivities({
                userId:
                    req.user.id,

                analysisId:
                    analysis_id,

                datasetId:
                    dataset_id,

                activityType:
                    activity_type,

                limit:
                    limit || 50,

                offset:
                    offset || 0,
            });

        // ----------------------------------------------------
        // COUNT
        // ----------------------------------------------------

        const total =
            await countUserActivities({
                userId:
                    req.user.id,

                analysisId:
                    analysis_id,

                datasetId:
                    dataset_id,

                activityType:
                    activity_type,
            });

        // ----------------------------------------------------
        // RESPONSE
        // ----------------------------------------------------

        return res.status(200).json({
            success: true,

            total,

            count:
                activities.length,

            activities,
        });

    } catch (error) {

        console.error(
            "❌ Get activities error:",
            error
        );

        return res.status(500).json({
            success: false,

            message:
                "Failed to fetch activities.",

            error:
                process.env.NODE_ENV ===
                "development"
                    ? error.message
                    : undefined,
        });
    }
};


// ============================================================
// GET SINGLE ACTIVITY
// ============================================================
//
// GET /api/activities/:id
//
// ============================================================

exports.getActivity = async (
    req,
    res
) => {
    try {

        // ----------------------------------------------------
        // AUTHENTICATION
        // ----------------------------------------------------

        if (
            !req.user ||
            !req.user.id
        ) {
            return res.status(401).json({
                success: false,
                message:
                    "Authentication required.",
            });
        }

        // ----------------------------------------------------
        // ACTIVITY ID
        // ----------------------------------------------------

        const {
            id,
        } = req.params;

        // ----------------------------------------------------
        // FETCH
        // ----------------------------------------------------

        const activity =
            await getActivityById({
                activityId:
                    id,

                userId:
                    req.user.id,
            });

        // ----------------------------------------------------
        // NOT FOUND
        // ----------------------------------------------------

        if (!activity) {
            return res.status(404).json({
                success: false,

                message:
                    "Activity not found.",
            });
        }

        // ----------------------------------------------------
        // RESPONSE
        // ----------------------------------------------------

        return res.status(200).json({
            success: true,

            activity,
        });

    } catch (error) {

        console.error(
            "❌ Get activity error:",
            error
        );

        return res.status(500).json({
            success: false,

            message:
                "Failed to fetch activity.",

            error:
                process.env.NODE_ENV ===
                "development"
                    ? error.message
                    : undefined,
        });
    }
};


// ============================================================
// GET ANALYSIS ACTIVITIES
// ============================================================
//
// GET /api/activities/analysis/:analysisId
//
// ============================================================

exports.getAnalysisActivities =
    async (
        req,
        res
    ) => {
        try {

            // ------------------------------------------------
            // AUTHENTICATION
            // ------------------------------------------------

            if (
                !req.user ||
                !req.user.id
            ) {
                return res.status(401).json({
                    success: false,
                    message:
                        "Authentication required.",
                });
            }

            // ------------------------------------------------
            // ANALYSIS ID
            // ------------------------------------------------

            const {
                analysisId,
            } = req.params;

            // ------------------------------------------------
            // QUERY
            // ------------------------------------------------

            const {
                limit,
                offset,
            } = req.query;

            // ------------------------------------------------
            // FETCH
            // ------------------------------------------------

            const activities =
                await getAnalysisActivities({
                    userId:
                        req.user.id,

                    analysisId,

                    limit:
                        limit || 100,

                    offset:
                        offset || 0,
                });

            // ------------------------------------------------
            // RESPONSE
            // ------------------------------------------------

            return res.status(200).json({
                success: true,

                analysis_id:
                    Number(
                        analysisId
                    ),

                count:
                    activities.length,

                activities,
            });

        } catch (error) {

            console.error(
                "❌ Get analysis activities error:",
                error
            );

            return res.status(500).json({
                success: false,

                message:
                    "Failed to fetch analysis activities.",

                error:
                    process.env.NODE_ENV ===
                    "development"
                        ? error.message
                        : undefined,
            });
        }
    };


// ============================================================
// GET DATASET ACTIVITIES
// ============================================================
//
// GET /api/activities/dataset/:datasetId
//
// ============================================================

exports.getDatasetActivities =
    async (
        req,
        res
    ) => {
        try {

            // ------------------------------------------------
            // AUTHENTICATION
            // ------------------------------------------------

            if (
                !req.user ||
                !req.user.id
            ) {
                return res.status(401).json({
                    success: false,
                    message:
                        "Authentication required.",
                });
            }

            // ------------------------------------------------
            // DATASET ID
            // ------------------------------------------------

            const {
                datasetId,
            } = req.params;

            // ------------------------------------------------
            // QUERY
            // ------------------------------------------------

            const {
                limit,
                offset,
            } = req.query;

            // ------------------------------------------------
            // FETCH
            // ------------------------------------------------

            const activities =
                await getDatasetActivities({
                    userId:
                        req.user.id,

                    datasetId,

                    limit:
                        limit || 100,

                    offset:
                        offset || 0,
                });

            // ------------------------------------------------
            // RESPONSE
            // ------------------------------------------------

            return res.status(200).json({
                success: true,

                dataset_id:
                    Number(
                        datasetId
                    ),

                count:
                    activities.length,

                activities,
            });

        } catch (error) {

            console.error(
                "❌ Get dataset activities error:",
                error
            );

            return res.status(500).json({
                success: false,

                message:
                    "Failed to fetch dataset activities.",

                error:
                    process.env.NODE_ENV ===
                    "development"
                        ? error.message
                        : undefined,
            });
        }
    };