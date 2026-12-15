const router = require("express").Router();

const verifyToken =
    require("../middleware/verifyToken");

const {
    getActivities,
    getActivity,
    getAnalysisActivities,
    getDatasetActivities,
} = require(
    "../controllers/activityController"
);


// ============================================================
// NEXORA AI - ACTIVITY ROUTES
// ============================================================
//
// Base URL:
//
//     /api/activities
//
// All activity routes require authentication.
//
// ============================================================


// ============================================================
// GET USER ACTIVITIES
// ============================================================
//
// GET /api/activities
//
// Optional:
//
// ?analysis_id=1
// ?dataset_id=5
// ?activity_type=dataset_uploaded
// ?limit=50
// ?offset=0
//
// ============================================================

router.get(
    "/",
    verifyToken,
    getActivities
);


// ============================================================
// GET ANALYSIS ACTIVITIES
// ============================================================
//
// GET /api/activities/analysis/:analysisId
//
// Example:
//
// /api/activities/analysis/1
//
// ============================================================

router.get(
    "/analysis/:analysisId",
    verifyToken,
    getAnalysisActivities
);


// ============================================================
// GET DATASET ACTIVITIES
// ============================================================
//
// GET /api/activities/dataset/:datasetId
//
// Example:
//
// /api/activities/dataset/5
//
// ============================================================

router.get(
    "/dataset/:datasetId",
    verifyToken,
    getDatasetActivities
);


// ============================================================
// GET SINGLE ACTIVITY
// ============================================================
//
// GET /api/activities/:id
//
// Example:
//
// /api/activities/25
//
// IMPORTANT:
// This route is intentionally placed AFTER the more specific
// /analysis/:analysisId and /dataset/:datasetId routes.
//
// ============================================================

router.get(
    "/:id",
    verifyToken,
    getActivity
);


// ============================================================
// EXPORT
// ============================================================

module.exports = router;